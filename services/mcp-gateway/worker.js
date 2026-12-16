// ==============================================================================
// Isolated Cloudflare Worker Gateway for Dharma Sources & Tafsir Center MCP
// + Shareable Read-Only /api/v1/* REST Endpoints
// Hardened: strict Origin allowlist on MCP (HTTP 403), per-IP rate limiting (HTTP 429),
// 64 KB max body (HTTP 413), 12s upstream timeout, safe error responses.
// Deploy independently (`wrangler deploy`) without modifying app backend.
// ==============================================================================

import { handleRestApi } from './restApi.js';
import { renderDocsHtml } from './docsPage.js';

const UPSTREAMS = {
  '/dharma/mcp': 'https://dharma-sources.gyatsodawa.com/mcp',
  '/tafsir/mcp': 'https://mcp.tafsir.net/mcp',
};

const MAX_BODY_BYTES = 64 * 1024;
const UPSTREAM_TIMEOUT_MS = 12_000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 60;

const DEFAULT_ALLOWED_ORIGINS = [
  'https://religion.techie.ltd',
  'https://religion-techie-ltd.pages.dev',
  'https://afzaljafri-one.github.io',
  'https://zodiacbee.com',
  'https://www.zodiacbee.com',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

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

function getAllowedOrigins(env) {
  const raw = env?.ALLOWED_ORIGINS;
  if (!raw || typeof raw !== 'string') return new Set(DEFAULT_ALLOWED_ORIGINS);
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

function buildCorsHeaders(origin, allowedSet) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id',
    Vary: 'Origin',
  };
  if (origin && allowedSet.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isPublicRestApi = url.pathname.startsWith('/api/v1');
    const isDocsPage = url.pathname === '/docs' || url.pathname === '/';
    const allowedSet = getAllowedOrigins(env);
    const origin = request.headers.get('Origin')?.trim();
    const allowedOrigin = origin && allowedSet.has(origin) ? origin : null;

    if (!isDocsPage && origin && !allowedOrigin) {
      return new Response(JSON.stringify({ error: 'Origin not allowed' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', Vary: 'Origin' },
      });
    }

    const headers = buildCorsHeaders(origin, allowedSet);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (env?.MCP_RATE_LIMITER && typeof env.MCP_RATE_LIMITER.limit === 'function') {
      const { success } = await env.MCP_RATE_LIMITER.limit({ key: ip });
      if (!success) {
        return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
          status: 429,
          headers: { ...headers, 'Content-Type': 'application/json', 'Retry-After': '60' },
        });
      }
    } else if (isRateLimited(ip)) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
        status: 429,
        headers: { ...headers, 'Content-Type': 'application/json', 'Retry-After': '60' },
      });
    }

    if (request.method === 'GET' && isDocsPage) {
      return new Response(renderDocsHtml(url.origin), {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response(
        JSON.stringify({
          ok: true,
          routes: Object.keys(UPSTREAMS),
          restApi: '/api/v1/openapi.json',
          docs: '/docs',
        }),
        {
          status: 200,
          headers: { ...headers, 'Content-Type': 'application/json' },
        }
      );
    }

    if (isPublicRestApi) {
      return handleRestApi(request, url, env, allowedOrigin);
    }

    const upstream = UPSTREAMS[url.pathname];
    if (!upstream || request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const declaredLen = Number(request.headers.get('Content-Length') || 0);
    if (declaredLen > MAX_BODY_BYTES) {
      return new Response(JSON.stringify({ error: 'Request payload too large' }), {
        status: 413,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const bodyText = await request.text();
    if (new TextEncoder().encode(bodyText).byteLength > MAX_BODY_BYTES) {
      return new Response(JSON.stringify({ error: 'Request payload too large' }), {
        status: 413,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

    try {
      const forwardHeaders = new Headers({
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      });
      const sid = request.headers.get('Mcp-Session-Id');
      if (sid) forwardHeaders.set('Mcp-Session-Id', sid);

      const upstreamResp = await fetch(upstream, {
        method: 'POST',
        headers: forwardHeaders,
        body: bodyText,
        signal: controller.signal,
      });

      const outHeaders = new Headers(headers);
      outHeaders.set('Content-Type', upstreamResp.headers.get('Content-Type') || 'application/json');
      const outSid = upstreamResp.headers.get('Mcp-Session-Id');
      if (outSid) outHeaders.set('Mcp-Session-Id', outSid);

      return new Response(upstreamResp.body, {
        status: upstreamResp.status,
        headers: outHeaders,
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return new Response(
        JSON.stringify({ error: isAbort ? 'Upstream request timed out' : 'Upstream gateway error' }),
        {
          status: isAbort ? 504 : 502,
          headers: { ...headers, 'Content-Type': 'application/json' },
        }
      );
    } finally {
      clearTimeout(timer);
    }
  },
};
