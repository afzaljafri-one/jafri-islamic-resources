// ==============================================================================
// Complete Religious MCP — Zoroastrianism Avesta Wikisource Adapter
// Connects to https://en.wikisource.org/w/api.php?origin=* (CORS verified).
// Performs actual passage retrieval via `action=parse&prop=text` (not snippets)
// for Sacred Books of the East Zend-Avesta (Darmesteter & Mills, Public Domain).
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
import { extractWikisourcePassageFromHtml } from './jainismWikisourceAdapter';

const WIKISOURCE_API = 'https://en.wikisource.org/w/api.php';

export class ZoroastrianismAvestaAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'zoroastrianism' as const;

  public getStatus(): McpAdapterStatus {
    return {
      tradition: this.tradition,
      providerName: 'Wikisource — The Zend-Avesta (Sacred Books of the East)',
      transport: 'rest_public_domain',
      endpoint: WIKISOURCE_API,
      remoteExecutionBlockedFromBrowser: false,
      tools: ['action=query&list=search&origin=*', 'action=parse&prop=text&origin=*'],
      collections: ['Yasna & Gathas', 'Vendidad', 'Visperad', 'Sirozas & Yashts'],
    };
  }

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    const trimmed = query.trim();
    if (!trimmed) return { results: [], status: 'empty' };

    const { signal, cleanup } = createTimeoutAbortSignal(7000, options.signal);
    const limit = Math.min(options.limit ?? 2, 2);

    try {
      const srsearch = `Zend-Avesta ${trimmed}`;
      const searchUrl = `${WIKISOURCE_API}?action=query&list=search&srsearch=${encodeURIComponent(srsearch)}&srlimit=5&format=json&origin=*`;
      const resp = await fetch(searchUrl, { signal });
      if (!resp.ok) {
        return { results: [], status: 'error', errorMessage: `HTTP ${resp.status}` };
      }

      const data = (await resp.json()) as {
        query?: { search?: Array<{ pageid: number; title: string }> };
      };
      const allHits = data.query?.search || [];
      const preferred = allHits.filter((h) =>
        /sacred books of the east|zend-avesta|yasna|vendidad|visperad|gatha|yasht/i.test(h.title)
      );
      const hits = (preferred.length > 0 ? preferred : allHits).slice(0, limit);

      if (hits.length === 0) {
        return { results: [], status: 'empty' };
      }

      const settled = await Promise.allSettled(
        hits.map(async (h): Promise<McpAdapterResult | null> => {
          const parseUrl = `${WIKISOURCE_API}?action=parse&pageid=${h.pageid}&prop=text&format=json&origin=*`;
          const pResp = await fetch(parseUrl, { signal });
          if (!pResp.ok) return null;
          const pData = (await pResp.json()) as {
            parse?: { text?: { '*'?: string } };
            query?: { pages?: Record<string, { extract?: string }> };
          };
          const rawHtml = pData.parse?.text?.['*'] || '';
          const passage = rawHtml
            ? extractWikisourcePassageFromHtml(rawHtml)
            : (pData.query?.pages?.[String(h.pageid)]?.extract || '').trim();
          if (!passage) return null;

          return applyMcpRightsGate({
            id: `mcp_zoroastrianism_avesta_${h.pageid}`,
            title: h.title,
            originalText: '',
            translationText: passage,
            provenance: {
              tradition: 'zoroastrianism',
              canonicalRef: h.title,
              originalLanguage: 'Avestan / Middle Persian (English translation)',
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
          });
        })
      );

      const results: McpAdapterResult[] = [];
      for (const s of settled) {
        if (s.status === 'fulfilled' && s.value) results.push(s.value);
      }
      return results.length > 0 ? { results, status: 'ok' } : { results: [], status: 'empty' };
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
