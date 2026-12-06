// ==============================================================================
// Phase 5B — Buddhism Dharma Sources MCP Adapter
// Strictly restricted to SuttaCentral (`sources: ['sc']`) for commercial mode.
// NOTE: Direct browser calls from https://afzaljafri-one.github.io returned
// HTTP 403 in Phase 5B connectivity verification; fails gracefully when blocked.
// ==============================================================================

import {
  IMcpTraditionAdapter,
  McpAdapterResponse,
  McpAdapterResult,
  McpAdapterStatus,
  McpSearchOptions,
} from '../../../types/mcp';
import { McpHttpClient } from '../mcpClient';
import { applyMcpRightsGate } from '../mcpRightsGate';

const DHARMA_SOURCES_MCP_URL = 'https://dharma-sources.gyatsodawa.com/mcp';
const ALLOWED_COMMERCIAL_SOURCES = ['sc'] as const;

export function buildDharmaSourcesSearchArgs(query: string, limit: number = 3) {
  return {
    query,
    language: 'en',
    limit,
    sources: [...ALLOWED_COMMERCIAL_SOURCES],
  };
}

export function validateAndNormalizeDharmaResult(params: {
  sourceId: string;
  canonicalRef: string;
  title: string;
  originalText?: string;
  translationText: string;
  translator: string;
  edition: string;
  licence: string;
  canonicalUrl: string;
}): McpAdapterResult {
  const isApprovedSource = params.sourceId === 'sc';
  return applyMcpRightsGate({
    id: `mcp_buddhism_sc_${params.canonicalRef.replace(/[^a-z0-9_]/gi, '_')}`,
    title: params.title,
    originalText: params.originalText || '',
    translationText: params.translationText,
    provenance: {
      tradition: 'buddhism',
      canonicalRef: params.canonicalRef,
      originalLanguage: 'Pāli',
      translationTitle: params.title,
      translator: params.translator,
      edition: params.edition,
      licence: params.licence,
      commercialPermitted: isApprovedSource,
      attributionText: `${params.translator} · SuttaCentral (${params.licence})`,
      canonicalUrl: params.canonicalUrl,
      provenanceStatus: isApprovedSource ? 'VERIFIED_OPEN' : 'WITHHELD',
    },
    isWithheld: false,
    rawSourceId: params.sourceId,
  });
}

export class BuddhismDharmaSourcesAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'buddhism' as const;
  private readonly client = new McpHttpClient(DHARMA_SOURCES_MCP_URL, 5000);

  public getStatus(): McpAdapterStatus {
    return {
      tradition: this.tradition,
      providerName: 'Dharma Sources MCP (SuttaCentral only)',
      transport: 'streamable_http',
      endpoint: DHARMA_SOURCES_MCP_URL,
      remoteExecutionBlockedFromBrowser: true,
      blockedReason:
        'Upstream endpoint returned HTTP 403 for Origin https://afzaljafri-one.github.io during Phase 5B connectivity check.',
    };
  }

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    const rpc = await this.client.callTool(
      'search',
      buildDharmaSourcesSearchArgs(query, options.limit ?? 3),
      options.signal
    );

    if (!rpc.ok) {
      const blocked = rpc.httpStatus === 403 || (rpc.error || '').includes('403');
      return {
        results: [],
        status: blocked ? 'blocked_or_unavailable' : 'error',
        errorMessage: rpc.error,
      };
    }

    if (rpc.data?.isError) {
      return { results: [], status: 'empty' };
    }

    const rawText = (rpc.data?.content || []).map((c) => c.text || '').join('\n').trim();
    if (!rawText || /^No results\.?$/i.test(rawText)) {
      return { results: [], status: 'empty' };
    }

    // Parse SuttaCentral records only; reject non-sc IDs (cbeta:, 84000:, lh:)
    const results: McpAdapterResult[] = [];
    const lines = rawText.split(/\r?\n/);
    for (const line of lines) {
      const idMatch = /\b(sc:[^\s)]+)/.exec(line);
      if (!idMatch) continue;
      const scId = idMatch[1];
      results.push(
        validateAndNormalizeDharmaResult({
          sourceId: 'sc',
          canonicalRef: scId,
          title: line.replace(scId, '').trim() || scId,
          translationText: line,
          translator: 'SuttaCentral Bilara Translator',
          edition: 'SuttaCentral Bilara',
          licence: 'CC0',
          canonicalUrl: `https://suttacentral.net/${scId.replace(/^sc:/, '').split('/')[0]}`,
        })
      );
    }

    return results.length > 0 ? { results, status: 'ok' } : { results: [], status: 'empty' };
  }
}
