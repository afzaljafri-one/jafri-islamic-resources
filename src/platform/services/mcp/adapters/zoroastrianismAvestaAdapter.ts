// ==============================================================================
// Complete Religious MCP — Zoroastrianism Avesta Wikisource Adapter
// Connects to https://en.wikisource.org/w/api.php?origin=* (CORS verified).
// Covers Sacred Books of the East Zend-Avesta (Yasna, Gathas, Vendidad,
// Visperad, Yashts — James Darmesteter & L. H. Mills, Public Domain).
// ==============================================================================

import {
  IMcpTraditionAdapter,
  McpAdapterResponse,
  McpAdapterResult,
  McpAdapterStatus,
  McpSearchOptions,
} from '../../../types/mcp';
import { createTimeoutAbortSignal } from '../mcpClient';
import { applyMcpRightsGate } from '../mcpRightsGate';

const WIKISOURCE_API = 'https://en.wikisource.org/w/api.php';

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

export class ZoroastrianismAvestaAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'zoroastrianism' as const;

  public getStatus(): McpAdapterStatus {
    return {
      tradition: this.tradition,
      providerName: 'Wikisource — The Zend-Avesta (Sacred Books of the East)',
      transport: 'rest_public_domain',
      endpoint: WIKISOURCE_API,
      remoteExecutionBlockedFromBrowser: false,
      tools: ['action=query&list=search&origin=*'],
      collections: ['Yasna & Gathas', 'Vendidad', 'Visperad', 'Sirozas & Yashts'],
    };
  }

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    const trimmed = query.trim();
    if (!trimmed) return { results: [], status: 'empty' };

    const { signal, cleanup } = createTimeoutAbortSignal(6000, options.signal);
    const limit = Math.min(options.limit ?? 3, 5);

    try {
      const srsearch = `Zend-Avesta ${trimmed}`;
      const url = `${WIKISOURCE_API}?action=query&list=search&srsearch=${encodeURIComponent(srsearch)}&srlimit=${limit}&format=json&origin=*`;
      const resp = await fetch(url, { signal });
      if (!resp.ok) {
        return { results: [], status: 'error', errorMessage: `HTTP ${resp.status}` };
      }

      const data = (await resp.json()) as {
        query?: { search?: Array<{ pageid: number; title: string; snippet: string }> };
      };
      const hits = (data.query?.search || []).filter((h) => /avesta|yasna|vendidad|visperad|gatha|yasht/i.test(h.title));
      if (hits.length === 0) {
        return { results: [], status: 'empty' };
      }

      const results: McpAdapterResult[] = hits.slice(0, limit).map((h) =>
        applyMcpRightsGate({
          id: `mcp_zoroastrianism_avesta_${h.pageid}`,
          title: h.title,
          originalText: '',
          translationText: stripHtml(h.snippet) || h.title,
          provenance: {
            tradition: 'zoroastrianism',
            canonicalRef: h.title,
            originalLanguage: 'Avestan / Middle Persian (Pahlavi)',
            translationTitle: 'The Zend-Avesta (Sacred Books of the East, Vols. 4, 23, 31)',
            translator: 'James Darmesteter & L. H. Mills (1880–1887)',
            edition: 'Sacred Books of the East · Wikisource',
            licence: 'Public Domain',
            commercialPermitted: true,
            attributionText: 'Wikisource · The Zend-Avesta (Darmesteter & Mills, Public Domain)',
            canonicalUrl: `https://en.wikisource.org/wiki/${encodeURIComponent(h.title.replace(/\s+/g, '_'))}`,
            provenanceStatus: 'VERIFIED_OPEN',
          },
          isWithheld: false,
          rawSourceId: 'wikisource_avesta',
        })
      );

      return { results, status: 'ok' };
    } catch (err) {
      return {
        results: [],
        status: 'error',
        errorMessage: err instanceof Error ? err.message : 'Network error',
      };
    } finally {
      cleanup();
    }
  }
}
