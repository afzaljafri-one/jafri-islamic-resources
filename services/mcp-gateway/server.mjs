#!/usr/bin/env node
// ==============================================================================
// Isolated Religious MCP Gateway (Node.js HTTP + STDIO-to-HTTP Bridge)
// Does NOT modify the existing Jafri Sacred Library backend.
// Routes:
//   POST /dharma/mcp  -> Relays to https://dharma-sources.gyatsodawa.com/mcp
//                        without browser Origin header (resolves HTTP 403).
//   POST /tafsir/mcp  -> Relays to https://mcp.tafsir.net/mcp OR bridges to
//                        local persistent `uvx tafsir-mcp` STDIO subprocess
//                        when TAFSIR_MCP_MODE=stdio.
//   GET  /health      -> Returns gateway health status.
// ==============================================================================

import http from 'node:http';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.PORT || 8787);
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || 'https://afzaljafri-one.github.io,http://localhost:5173,http://localhost:4173,http://127.0.0.1:4173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);
const GATEWAY_TOKEN = (process.env.MCP_GATEWAY_TOKEN || '').trim();
const TAFSIR_MODE = (process.env.TAFSIR_MCP_MODE || 'http').toLowerCase(); // 'http' | 'stdio'
const DHARMA_UPSTREAM = 'https://dharma-sources.gyatsodawa.com/mcp';
const TAFSIR_UPSTREAM = 'https://mcp.tafsir.net/mcp';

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
      pending.reject(new Error('tafsir-mcp STDIO process exited'));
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
      reject(new Error('Tafsir STDIO request timed out'));
    }, 15000);
    pendingStdioRequests.set(payload.id, { resolve, reject, timer });
    proc.stdin.write(`${JSON.stringify(payload)}\n`);
  });
  return { status: 200, body: JSON.stringify(responseMsg) };
}

function getCorsHeaders(origin) {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://afzaljafri-one.github.io';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id',
    Vary: 'Origin',
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function relayHttpMcp(upstreamUrl, req, res, corsHeaders) {
  const body = await readBody(req);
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
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin ? String(req.headers.origin) : undefined;
  const corsHeaders = getCorsHeaders(origin);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders);
    res.end();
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

  if (GATEWAY_TOKEN) {
    const auth = String(req.headers.authorization || '');
    if (auth !== `Bearer ${GATEWAY_TOKEN}`) {
      res.writeHead(401, { ...corsHeaders, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized gateway token' }));
      return;
    }
  }

  try {
    if (req.method === 'POST' && urlPath === '/dharma/mcp') {
      await relayHttpMcp(DHARMA_UPSTREAM, req, res, corsHeaders);
      return;
    }

    if (req.method === 'POST' && urlPath === '/tafsir/mcp') {
      if (TAFSIR_MODE === 'stdio') {
        const body = await readBody(req);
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
    res.writeHead(502, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Upstream gateway error' }));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Jafri Religious MCP Gateway listening on http://127.0.0.1:${PORT} (tafsirMode=${TAFSIR_MODE})`);
});
