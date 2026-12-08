#!/usr/bin/env node
// ==============================================================================
// Isolated Religious MCP Gateway (Node.js HTTP + STDIO-to-HTTP Bridge)
// Hardened: strict Origin allowlist (HTTP 403), per-IP rate limiting (HTTP 429),
// 64 KB max body (HTTP 413), 12s upstream timeout + cancellation, safe errors.
// Does NOT require a permanent browser-side token or modify the app backend.
// ==============================================================================

import http from 'node:http';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY_BYTES = 64 * 1024;
const UPSTREAM_TIMEOUT_MS = 12_000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = Number(process.env.RATE_MAX_REQUESTS || 60);

const ALLOWED_ORIGINS = new Set(
  (
    process.env.ALLOWED_ORIGINS ||
    'https://afzaljafri-one.github.io,http://localhost:5173,http://localhost:4173,http://127.0.0.1:4173'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

const TAFSIR_MODE = (process.env.TAFSIR_MCP_MODE || 'http').toLowerCase(); // 'http' | 'stdio'
const DHARMA_UPSTREAM = 'https://dharma-sources.gyatsodawa.com/mcp';
const TAFSIR_UPSTREAM = 'https://mcp.tafsir.net/mcp';

// In-memory sliding-window per-IP rate limiter
const ipBuckets = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const prev = (ipBuckets.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    ipBuckets.set(ip, prev);
    return true;
  }
  prev.push(now);
  ipBuckets.set(ip, prev);
  if (ipBuckets.size > 5000) {
    ipBuckets.clear();
  }
  return false;
}

// Persistent STDIO bridge state for tafsir-mcp when TAFSIR_MCP_MODE=stdio
let tafsirProc = null;
let tafsirBuffer = '';
const pendingStdioRequests = new Map();

function ensureTafsirStdioProcess() {
  if (tafsirProc && !tafsirProc.killed) return tafsirProc;
  tafsirProc = spawn('uvx', ['tafsir-mcp'], { stdio: ['pipe', 'pipe', 'pipe'] });
  tafsirProc.stdout.on('data', (chunk) => {
    tafsirBuffer += chunk.toString('utf8');
    const lines = tafsirBuffer.split(/\r?\n/);
    tafsirBuffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const msg = JSON.parse(trimmed);
        if (msg.id !== undefined && pendingStdioRequests.has(msg.id)) {
          const { resolve, timer } = pendingStdioRequests.get(msg.id);
          clearTimeout(timer);
          pendingStdioRequests.delete(msg.id);
          resolve(msg);
        }
      } catch {
        // Ignore non-JSON stdout lines
      }
    }
  });
  tafsirProc.on('exit', () => {
    tafsirProc = null;
    for (const [, pending] of pendingStdioRequests) {
      clearTimeout(pending.timer);
      pending.reject(new Error('STDIO process exited'));
    }
    pendingStdioRequests.clear();
  });
  return tafsirProc;
}

async function callTafsirStdio(bodyStr) {
  const payload = JSON.parse(bodyStr);
  const proc = ensureTafsirStdioProcess();
  if (payload.id === undefined) {
    proc.stdin.write(`${JSON.stringify(payload)}\n`);
    return { status: 202, body: '' };
  }
  const responseMsg = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingStdioRequests.delete(payload.id);
      reject(new Error('Upstream STDIO timeout'));
    }, UPSTREAM_TIMEOUT_MS);
    pendingStdioRequests.set(payload.id, { resolve, reject, timer });
    proc.stdin.write(`${JSON.stringify(payload)}\n`);
  });
  return { status: 200, body: JSON.stringify(responseMsg) };
}

function buildCorsHeaders(origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id',
    Vary: 'Origin',
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

class PayloadTooLargeError extends Error {}

function readBodyBounded(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const declaredLen = Number(req.headers['content-length'] || 0);
    if (declaredLen > maxBytes) {
      reject(new PayloadTooLargeError('Request body too large'));
      return;
    }
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new PayloadTooLargeError('Request body too large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function relayHttpMcp(upstreamUrl, req, res, corsHeaders) {
  const body = await readBodyBounded(req, MAX_BODY_BYTES);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Upstream timeout')), UPSTREAM_TIMEOUT_MS);
  const onClientClose = () => controller.abort(new Error('Client disconnected'));
  req.on('close', onClientClose);

  try {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (req.headers['mcp-session-id']) {
      headers['Mcp-Session-Id'] = String(req.headers['mcp-session-id']);
    }

    const upstreamResp = await fetch(upstreamUrl, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });

    const respHeaders = {
      ...corsHeaders,
      'Content-Type': upstreamResp.headers.get('content-type') || 'application/json',
    };
    const sid = upstreamResp.headers.get('mcp-session-id');
    if (sid) respHeaders['Mcp-Session-Id'] = sid;

    const text = await upstreamResp.text();
    res.writeHead(upstreamResp.status, respHeaders);
    res.end(text);
  } finally {
    clearTimeout(timer);
    req.off('close', onClientClose);
  }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin ? String(req.headers.origin).trim() : undefined;
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    res.writeHead(403, { 'Content-Type': 'application/json', Vary: 'Origin' });
    res.end(JSON.stringify({ error: 'Origin not allowed' }));
    return;
  }

  const corsHeaders = buildCorsHeaders(origin);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }

  const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
  if (isRateLimited(clientIp)) {
    res.writeHead(429, { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': '60' });
    res.end(JSON.stringify({ error: 'Rate limit exceeded' }));
    return;
  }

  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && urlPath === '/health') {
    res.writeHead(200, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        ok: true,
        service: 'jafri-religious-mcp-gateway',
        tafsirMode: TAFSIR_MODE,
        routes: ['/dharma/mcp', '/tafsir/mcp'],
      })
    );
    return;
  }

  try {
    if (req.method === 'POST' && urlPath === '/dharma/mcp') {
      await relayHttpMcp(DHARMA_UPSTREAM, req, res, corsHeaders);
      return;
    }

    if (req.method === 'POST' && urlPath === '/tafsir/mcp') {
      if (TAFSIR_MODE === 'stdio') {
        const body = await readBodyBounded(req, MAX_BODY_BYTES);
        const result = await callTafsirStdio(body);
        res.writeHead(result.status, { ...corsHeaders, 'Content-Type': 'application/json' });
        res.end(result.body);
      } else {
        await relayHttpMcp(TAFSIR_UPSTREAM, req, res, corsHeaders);
      }
      return;
    }

    res.writeHead(404, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      res.writeHead(413, { ...corsHeaders, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Request payload too large' }));
      return;
    }
    const isTimeout = err instanceof Error && /timeout|abort/i.test(err.message);
    res.writeHead(isTimeout ? 504 : 502, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: isTimeout ? 'Upstream request timed out' : 'Upstream gateway error' }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Jafri Religious MCP Gateway listening on http://${HOST}:${PORT} (tafsirMode=${TAFSIR_MODE})`);
});
