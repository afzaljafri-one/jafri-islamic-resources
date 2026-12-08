// ==============================================================================
// Isolated Cloudflare Worker Gateway for Dharma Sources & Tafsir Center MCP
// Deploy independently (`wrangler deploy`) without touching app backend.
// ==============================================================================

const UPSTREAMS = {
  '/dharma/mcp': 'https://dharma-sources.gyatsodawa.com/mcp',
  '/tafsir/mcp': 'https://mcp.tafsir.net/mcp',
};

const ALLOWED_ORIGINS = new Set([
  'https://afzaljafri-one.github.io',
  'http://localhost:5173',
  'http://localhost:4173',
]);

function corsHeaders(origin) {
  const allow = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://afzaljafri-one.github.io';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = corsHeaders(request.headers.get('Origin'));

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, routes: Object.keys(UPSTREAMS) }), {
        status: 200,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (env?.MCP_GATEWAY_TOKEN) {
      if (request.headers.get('Authorization') !== `Bearer ${env.MCP_GATEWAY_TOKEN}`) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }
    }

    const upstream = UPSTREAMS[url.pathname];
    if (!upstream || request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const forwardHeaders = new Headers({
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    });
    const sid = request.headers.get('Mcp-Session-Id');
    if (sid) forwardHeaders.set('Mcp-Session-Id', sid);

    const upstreamResp = await fetch(upstream, {
      method: 'POST',
      headers: forwardHeaders,
      body: await request.text(),
    });

    const outHeaders = new Headers(headers);
    outHeaders.set('Content-Type', upstreamResp.headers.get('Content-Type') || 'application/json');
    const outSid = upstreamResp.headers.get('Mcp-Session-Id');
    if (outSid) outHeaders.set('Mcp-Session-Id', outSid);

    return new Response(upstreamResp.body, {
      status: upstreamResp.status,
      headers: outHeaders,
    });
  },
};
