// ==============================================================================
// Complete Religious MCP — Jainism Wikisource Adapter
// Connects to https://en.wikisource.org/w/api.php?origin=* (CORS verified).
// Performs actual passage retrieval via `action=parse&prop=text` (not snippets)
// for Sacred Books of the East Jaina Sutras (Hermann Jacobi, Public Domain).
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

export function extractWikisourcePassageFromHtml(html: string, maxChars: number = 1400): string {
  const withoutBlocks = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ');
  const pMatches = [...withoutBlocks.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((t) => t.length > 40);
  const combined =
    pMatches.length > 0
      ? pMatches.join(' ')
      : withoutBlocks.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return combined.slice(0, maxChars).trim();
}

export class JainismWikisourceAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'jainism' as const;

  public getStatus(): McpAdapterStatus {
    return {
      tradition: this.tradition,
      providerName: 'Wikisource — Jaina Sutras (Sacred Books of the East)',
      transport: 'rest_public_domain',
      endpoint: WIKISOURCE_API,
      remoteExecutionBlockedFromBrowser: false,
      tools: ['action=query&list=search&origin=*', 'action=parse&prop=text&origin=*'],
      collections: ['Acharanga Sutra', 'Kalpa Sutra', 'Uttaradhyayana Sutra', 'Sutrakritanga'],
    };
  }

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    const trimmed = query.trim();
    if (!trimmed) return { results: [], status: 'empty' };

    const { signal, cleanup } = createTimeoutAbortSignal(7000, options.signal);
    const limit = Math.min(options.limit ?? 2, 2);

    try {
      const srsearch = `Jaina Sutras ${trimmed}`;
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
        /sacred books of the east|jaina|acharanga|uttaradhyayana|sutrakritanga|kalpa/i.test(h.title)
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
            id: `mcp_jainism_wikisource_${h.pageid}`,
            title: h.title,
            originalText: '',
            translationText: passage,
            provenance: {
              tradition: 'jainism',
              canonicalRef: h.title,
              originalLanguage: 'Ardhamagadhi Prakrit / Sanskrit (English translation)',
              translationTitle: 'Jaina Sutras (Sacred Books of the East, Vols. 22 & 45)',
              translator: 'Hermann Jacobi (1884 / 1895)',
              edition: 'Sacred Books of the East · Wikisource',
              licence: 'Public Domain',
              commercialPermitted: true,
              attributionText: 'Wikisource · Jaina Sutras (Hermann Jacobi, Public Domain)',
              canonicalUrl: `https://en.wikisource.org/wiki/${encodeURIComponent(h.title.replace(/\s+/g, '_'))}`,
              provenanceStatus: 'VERIFIED_OPEN',
            },
            isWithheld: false,
            rawSourceId: 'wikisource_jainism',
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
