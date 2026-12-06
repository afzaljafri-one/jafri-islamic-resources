// ==============================================================================
// Phase 5B — Lightweight Streamable HTTP / SSE MCP Client
// Uses native fetch + AbortController; never blocks or throws to UI callers.
// ==============================================================================

export interface McpRpcResult<T = unknown> {
  ok: boolean;
  data?: T;
  httpStatus?: number;
  error?: string;
}

export interface McpTextContent {
  type: string;
  text?: string;
}

export interface McpToolCallPayload {
  content?: McpTextContent[];
  isError?: boolean;
}

export class McpHttpClient {
  private sessionId: string | null = null;
  private initialized = false;
  private requestId = 1;

  constructor(
    private readonly endpoint: string,
    private readonly timeoutMs: number = 5000
  ) {}

  private async postJsonRpc<T>(
    payload: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<McpRpcResult<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        return { ok: false, error: 'Request aborted' };
      }
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      };
      if (this.sessionId) {
        headers['Mcp-Session-Id'] = this.sessionId;
      }

      const resp = await fetch(this.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const sid = resp.headers.get('Mcp-Session-Id') || resp.headers.get('mcp-session-id');
      if (sid) {
        this.sessionId = sid;
      }

      const raw = await resp.text();
      if (!resp.ok) {
        return {
          ok: false,
          httpStatus: resp.status,
          error: `HTTP ${resp.status}: ${raw.slice(0, 200)}`,
        };
      }

      const contentType = resp.headers.get('Content-Type') || '';
      const parsed = this.parseRpcBody(raw, contentType);
      if (!parsed) {
        return { ok: false, httpStatus: resp.status, error: 'Empty or unparseable MCP response' };
      }
      if (parsed.error) {
        return {
          ok: false,
          httpStatus: resp.status,
          error: parsed.error.message || 'MCP JSON-RPC error',
        };
      }
      return { ok: true, httpStatus: resp.status, data: parsed.result as T };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network or CORS error';
      return { ok: false, error: msg };
    } finally {
      clearTimeout(timer);
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  private parseRpcBody(
    raw: string,
    contentType: string
  ): { result?: unknown; error?: { message?: string } } | null {
    if (contentType.includes('text/event-stream') || raw.trimStart().startsWith('data:')) {
      const lines = raw.split(/\r?\n/);
      let lastParsed: { result?: unknown; error?: { message?: string } } | null = null;
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            lastParsed = JSON.parse(line.slice(6));
          } catch {
            // ignore non-JSON keepalive frames
          }
        }
      }
      return lastParsed;
    }

    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  public async ensureInitialized(signal?: AbortSignal): Promise<McpRpcResult<unknown>> {
    if (this.initialized) {
      return { ok: true };
    }
    const initRes = await this.postJsonRpc(
      {
        jsonrpc: '2.0',
        id: this.requestId++,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'jafri-sacred-library', version: '1.0.0' },
        },
      },
      signal
    );
    if (!initRes.ok) {
      return initRes;
    }
    this.initialized = true;
    // Best-effort initialized notification
    await this.postJsonRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, signal);
    return initRes;
  }

  public async callTool(
    name: string,
    args: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<McpRpcResult<McpToolCallPayload>> {
    const init = await this.ensureInitialized(signal);
    if (!init.ok) {
      return { ok: false, httpStatus: init.httpStatus, error: init.error };
    }
    return this.postJsonRpc<McpToolCallPayload>(
      {
        jsonrpc: '2.0',
        id: this.requestId++,
        method: 'tools/call',
        params: { name, arguments: args },
      },
      signal
    );
  }
}
