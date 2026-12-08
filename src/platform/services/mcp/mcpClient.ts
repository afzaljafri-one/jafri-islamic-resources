// ==============================================================================
// Phase 5B — Lightweight Streamable HTTP / SSE MCP Client
// Uses native fetch + ReadableStream SSE framing; never blocks or throws to UI.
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
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

interface JsonRpcMessage {
  id?: string | number | null;
  result?: unknown;
  error?: { code?: number; message?: string };
}

export interface CombinedAbortSignal {
  signal: AbortSignal;
  cleanup: () => void;
}

/**
 * Combines a hard timeout with an optional caller AbortSignal and cleans up both.
 */
export function createTimeoutAbortSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal
): CombinedAbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? new Error('Request aborted'));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort(externalSignal.reason ?? new Error('Request aborted'));
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

function parseSseEventPayload(rawEvent: string): JsonRpcMessage | null {
  const dataLines: string[] = [];
  for (const line of rawEvent.split(/\r?\n/)) {
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }
  if (dataLines.length === 0) return null;
  const joined = dataLines.join('\n').trim();
  if (!joined || joined === '[DONE]') return null;
  try {
    return JSON.parse(joined) as JsonRpcMessage;
  } catch {
    return null;
  }
}

function isMatchingResponse(msg: JsonRpcMessage, expectedId?: number): boolean {
  if (expectedId === undefined) {
    return msg.result !== undefined || msg.error !== undefined;
  }
  return msg.id === expectedId && (msg.result !== undefined || msg.error !== undefined);
}

export class McpHttpClient {
  private sessionId: string | null = null;
  private initialized = false;
  private requestId = 1;

  constructor(
    private readonly endpoint: string,
    private readonly timeoutMs: number = 5000
  ) {}

  private async readSseStream(
    resp: Response,
    expectedId?: number
  ): Promise<JsonRpcMessage | null> {
    if (!resp.body || typeof resp.body.getReader !== 'function') {
      const text = await resp.text();
      for (const block of text.split(/\r?\n\r?\n/)) {
        const msg = parseSseEventPayload(block);
        if (msg && isMatchingResponse(msg, expectedId)) {
          return msg;
        }
      }
      return null;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (value) {
          buffer += decoder.decode(value, { stream: !done });
          const parts = buffer.split(/\r?\n\r?\n/);
          buffer = parts.pop() ?? '';
          for (const block of parts) {
            const msg = parseSseEventPayload(block);
            if (msg && isMatchingResponse(msg, expectedId)) {
              await reader.cancel().catch(() => {});
              return msg;
            }
          }
        }
        if (done) {
          if (buffer.trim()) {
            const msg = parseSseEventPayload(buffer);
            if (msg && isMatchingResponse(msg, expectedId)) {
              return msg;
            }
          }
          return null;
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  private async postJsonRpc<T>(
    payload: Record<string, unknown>,
    expectedId?: number,
    externalSignal?: AbortSignal
  ): Promise<McpRpcResult<T>> {
    if (externalSignal?.aborted) {
      return { ok: false, error: 'Request aborted' };
    }

    const { signal, cleanup } = createTimeoutAbortSignal(this.timeoutMs, externalSignal);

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
        signal,
      });

      const sid = resp.headers.get('Mcp-Session-Id') || resp.headers.get('mcp-session-id');
      if (sid) {
        this.sessionId = sid;
      }

      if (!resp.ok) {
        const errText = await resp.text();
        return {
          ok: false,
          httpStatus: resp.status,
          error: `HTTP ${resp.status}: ${errText.slice(0, 200)}`,
        };
      }

      // Notifications (e.g. notifications/initialized) may return 202 Accepted with empty body
      if (expectedId === undefined || resp.status === 202 || resp.status === 204) {
        return { ok: true, httpStatus: resp.status };
      }

      const contentType = (resp.headers.get('Content-Type') || '').toLowerCase();
      let parsed: JsonRpcMessage | null = null;

      if (contentType.includes('text/event-stream')) {
        parsed = await this.readSseStream(resp, expectedId);
      } else {
        const raw = await resp.text();
        if (raw.trimStart().startsWith('data:') || raw.trimStart().startsWith('event:')) {
          for (const block of raw.split(/\r?\n\r?\n/)) {
            const msg = parseSseEventPayload(block);
            if (msg && isMatchingResponse(msg, expectedId)) {
              parsed = msg;
              break;
            }
          }
        } else {
          try {
            const obj = JSON.parse(raw) as JsonRpcMessage;
            if (obj.id === undefined || isMatchingResponse(obj, expectedId)) {
              parsed = obj;
            }
          } catch {
            parsed = null;
          }
        }
      }

      if (!parsed) {
        return {
          ok: false,
          httpStatus: resp.status,
          error: 'Empty or incomplete MCP response without matching request ID',
        };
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
      cleanup();
    }
  }

  public async ensureInitialized(signal?: AbortSignal): Promise<McpRpcResult<unknown>> {
    if (this.initialized) {
      return { ok: true };
    }
    const initId = this.requestId++;
    const initRes = await this.postJsonRpc(
      {
        jsonrpc: '2.0',
        id: initId,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'jafri-sacred-library', version: '1.0.0' },
        },
      },
      initId,
      signal
    );
    if (!initRes.ok) {
      return initRes;
    }
    this.initialized = true;
    await this.postJsonRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, undefined, signal);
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
    const callId = this.requestId++;
    return this.postJsonRpc<McpToolCallPayload>(
      {
        jsonrpc: '2.0',
        id: callId,
        method: 'tools/call',
        params: { name, arguments: args },
      },
      callId,
      signal
    );
  }
}
