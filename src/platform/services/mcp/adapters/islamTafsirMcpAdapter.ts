// ==============================================================================
// Phase 5C — Islam Tafsir Center MCP Adapter Boundary
// Tafsir Center MCP (`tafsircenter/tafsir-mcp`) is STDIO-only (`MIT` + `CC BY 4.0`).
// Per Phase 5C rules: no bridge, server, or proxy is created or deployed here.
// Supports an externally managed HTTP bridge ONLY if explicitly configured;
// otherwise reports unavailable cleanly.
// ==============================================================================

import {
  IMcpTraditionAdapter,
  McpAdapterResponse,
  McpAdapterStatus,
  McpSearchOptions,
} from '../../../types/mcp';
import { McpHttpClient } from '../mcpClient';
import { applyMcpRightsGate } from '../mcpRightsGate';

const TAFSIR_ATTRIBUTION = 'Tafsir Center for Quranic Studies (https://tafsir.net)';

function readConfiguredBridgeUrl(): string | undefined {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_TAFSIR_MCP_BRIDGE_URL?.trim();
    return raw && raw.length > 0 ? raw : undefined;
  } catch {
    return undefined;
  }
}

export class IslamTafsirMcpAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'islam' as const;
  private readonly bridgeEndpoint?: string;
  private readonly client?: McpHttpClient;

  constructor(bridgeEndpoint?: string) {
    const resolved = bridgeEndpoint?.trim() || readConfiguredBridgeUrl();
    this.bridgeEndpoint = resolved || undefined;
    if (this.bridgeEndpoint) {
      this.client = new McpHttpClient(this.bridgeEndpoint, 5000);
    }
  }

  public getStatus(): McpAdapterStatus {
    return {
      tradition: this.tradition,
      providerName: 'Tafsir Center MCP (tafsircenter/tafsir-mcp)',
      transport: 'streamable_http',
      endpoint: this.bridgeEndpoint || 'stdio://tafsir-mcp (unconfigured)',
      remoteExecutionBlockedFromBrowser: !this.bridgeEndpoint,
      blockedReason: this.bridgeEndpoint
        ? undefined
        : 'Tafsir Center MCP is STDIO-only and no externally managed HTTP bridge is configured.',
    };
  }

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    if (!this.client || !this.bridgeEndpoint) {
      return {
        results: [],
        status: 'blocked_or_unavailable',
        errorMessage: 'Tafsir Center MCP is STDIO-only and no external HTTP bridge is configured.',
      };
    }

    const rpc = await this.client.callTool(
      'search_quran',
      { query: query.trim(), limit: options.limit ?? 3 },
      options.signal
    );

    if (!rpc.ok) {
      return { results: [], status: 'error', errorMessage: rpc.error };
    }
    if (rpc.data?.isError) {
      return { results: [], status: 'empty' };
    }

    const rawText = (rpc.data?.content || []).map((c) => c.text || '').join('\n').trim();
    if (!rawText) {
      return { results: [], status: 'empty' };
    }

    const gated = applyMcpRightsGate({
      id: `mcp_islam_tafsir_${encodeURIComponent(query.trim()).slice(0, 32)}`,
      title: `Tafsir Center — ${query.trim()}`,
      originalText: '',
      translationText: rawText,
      provenance: {
        tradition: 'islam',
        canonicalRef: query.trim(),
        originalLanguage: 'Classical Arabic',
        translationTitle: 'Tafsir Center Qur’an & Classical Tafsir Corpus',
        translator: 'Tafsir Center for Quranic Studies',
        edition: 'quran.db (Tafsir Center)',
        licence: 'CC BY 4.0',
        commercialPermitted: true,
        attributionText: TAFSIR_ATTRIBUTION,
        canonicalUrl: 'https://tafsir.net',
        provenanceStatus: 'VERIFIED_OPEN',
      },
      isWithheld: false,
      rawSourceId: 'tafsir_center',
    });

    return { results: [gated], status: 'ok' };
  }
}
