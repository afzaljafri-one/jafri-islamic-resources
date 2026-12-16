// ==============================================================================
// Isolated Cloudflare Worker Gateway for Dharma Sources & Tafsir Center MCP
// + Shareable Read-Only /api/v1/* REST Endpoints
// Hardened: strict Origin allowlist on MCP (HTTP 403), per-IP rate limiting (HTTP 429),
// 64 KB max body (HTTP 413), 12s upstream timeout, safe error responses.
// Deploy independently (`wrangler deploy`) without modifying app backend.
// ==============================================================================

import { handleRestApi } from './restApi.js';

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

function renderDocsHtml(origin) {
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>religion-api.techie.ltd — Sacred Library API Docs</title>
  <style>
    body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#070a14;color:#f1f5f9;margin:0;padding:32px 20px}
    .wrap{max-width:960px;margin:0 auto}
    h1{color:#f3d778;margin-bottom:6px;font-size:26px}
    .sub{color:#94a3b8;font-size:14px;margin-bottom:24px}
    .card{background:#0f162a;border:1px solid rgba(212,175,55,0.3);border-radius:16px;padding:20px;margin-bottom:18px}
    code{background:#070a14;padding:3px 7px;border-radius:6px;color:#f3d778;font-size:13px}
    .ep{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid rgba(148,163,184,0.15);font-size:13px}
    .ep:last-child{border-bottom:0}
    input,button{padding:9px 14px;border-radius:10px;border:1px solid rgba(212,175,55,0.4);background:#070a14;color:#f1f5f9;font-size:13px}
    button{background:linear-gradient(135deg,#f3d778,#d4af37);color:#090d1a;font-weight:700;cursor:pointer;border:0}
    pre{background:#070a14;border:1px solid rgba(148,163,184,0.2);border-radius:12px;padding:14px;overflow:auto;max-height:320px;font-size:12px;color:#cbd5e1;margin-top:12px}
  </style></head><body><div class="wrap">
    <h1>religion-api.techie.ltd — Developer Portal</h1>
    <p class="sub">Single-platform Sacred Texts &amp; Audio API across 7 World Traditions · Zero monetization</p>
    <div class="card">
      <strong>Authentication:</strong> Pass <code>X-API-Key: &lt;PLATFORM_API_KEY&gt;</code> header or <code>?api_key=&lt;PLATFORM_API_KEY&gt;</code>.<br/><br/>
      <strong>OpenAPI Spec:</strong> <a href="/api/v1/openapi.json" style="color:#f3d778">${origin}/api/v1/openapi.json</a>
    </div>
    <div class="card">
      <div class="ep"><span><code>GET /api/v1/traditions</code></span><span>All 7 religions &amp; metadata</span></div>
      <div class="ep"><span><code>GET /api/v1/read/islam/quran/{surah}/{ayah?}</code></span><span>Any Surah (1–114) or Ayah</span></div>
      <div class="ep"><span><code>GET /api/v1/hadith/{collection}/{index?}</code></span><span>Hadith collections &amp; items</span></div>
      <div class="ep"><span><code>GET /api/v1/read/hinduism/gita/{ch}/{slok}</code></span><span>Bhagavad Gita shlokas</span></div>
      <div class="ep"><span><code>GET /api/v1/read/hinduism/{collection}/{unitId?}</code></span><span>Pujas, Aartis, Chalisas, Stotras, Upanishads</span></div>
      <div class="ep"><span><code>GET /api/v1/read/sikhism/ang/{1..1430}</code></span><span>Sri Guru Granth Sahib Angs</span></div>
      <div class="ep"><span><code>GET /api/v1/read/buddhism/{suttaId}</code></span><span>SuttaCentral Pali Canon</span></div>
      <div class="ep"><span><code>GET /api/v1/read/jainism/{title}</code></span><span>Jain Agamas &amp; Wikisource</span></div>
      <div class="ep"><span><code>GET /api/v1/read/christianity/{book}/{ch}/{verse?}</code></span><span>Holy Bible (KJV)</span></div>
      <div class="ep"><span><code>GET /api/v1/read/judaism/{book}/{ch}</code></span><span>Torah &amp; Tanakh (Sefaria)</span></div>
      <div class="ep"><span><code>GET /api/v1/audio/{religion}/{recordingId?}</code></span><span>161 playable recordings &amp; streams</span></div>
      <div class="ep"><span><code>GET /api/v1/search?q={query}</code></span><span>Universal scripture &amp; audio search</span></div>
    </div>
    <div class="card">
      <strong style="display:block;margin-bottom:10px">Interactive Tester</strong>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <input id="ep" value="/api/v1/read/hinduism/gita/2/47" style="flex:1;min-width:240px"/>
        <input id="key" placeholder="PLATFORM_API_KEY" type="password" style="width:200px"/>
        <button onclick="run()">Send Request</button>
      </div>
      <pre id="out">Response will appear here...</pre>
    </div>
  </div>
  <script>
    async function run(){
      const ep = document.getElementById('ep').value;
      const key = document.getElementById('key').value.trim();
      const out = document.getElementById('out');
      out.textContent = 'Loading...';
      try {
        const res = await fetch(ep, { headers: key ? { 'X-API-Key': key } : {} });
        const txt = await res.text();
        out.textContent = 'HTTP ' + res.status + '\\n\\n' + txt;
      } catch(e){ out.textContent = e.message; }
    }
  </script></body></html>`;
}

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
