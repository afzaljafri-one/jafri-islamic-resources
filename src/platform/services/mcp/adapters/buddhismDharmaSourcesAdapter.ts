// ==============================================================================
// Phase 5B / Complete Buddhist MCP — Dharma Sources MCP + SuttaCentral REST API
// Supports all 4 Dharma Sources MCP tools (`search`, `fetch`, `resolve_work`,
// `list_sources`) and all 5 collections (`sc`, `cbeta`, `84000`, `lh`, `bdrc`).
// Direct browser calls to dharma-sources.gyatsodawa.com/mcp are rejected with
// HTTP 403 (`Invalid Origin`), so when `VITE_DHARMA_MCP_BRIDGE_URL` is unset in
// a browser, SuttaCentral's CORS-enabled REST API v2 is used automatically.
// ==============================================================================

import {
  IMcpTraditionAdapter,
  McpAdapterResponse,
  McpAdapterResult,
  McpAdapterStatus,
  McpSearchOptions,
} from '../../../types/mcp';
import { createTimeoutAbortSignal, McpHttpClient } from '../mcpClient';
import { applyMcpRightsGate } from '../mcpRightsGate';

const DHARMA_SOURCES_MCP_URL = 'https://dharma-sources.gyatsodawa.com/mcp';
const SUTTACENTRAL_API_BASE = 'https://suttacentral.net/api';
export const PERMITTED_DHARMA_SOURCES = ['sc', 'cbeta', '84000', 'lh', 'bdrc'] as const;

export const DHARMA_SOURCE_LICENCE_MAP: Record<
  string,
  { name: string; licence: string; originalLanguage: string; homepage: string }
> = {
  sc: {
    name: 'SuttaCentral',
    licence: 'CC0 1.0',
    originalLanguage: 'Pāli / Chinese Āgamas',
    homepage: 'https://suttacentral.net',
  },
  cbeta: {
    name: 'CBETA Chinese Buddhist Canon',
    licence: 'CC BY-NC-SA 4.0',
    originalLanguage: 'Classical Chinese',
    homepage: 'https://www.cbeta.org',
  },
  '84000': {
    name: '84000: Translating the Words of the Buddha',
    licence: 'CC BY-NC-ND 3.0',
    originalLanguage: 'Tibetan / Sanskrit',
    homepage: 'https://84000.co',
  },
  lh: {
    name: 'Lotsawa House',
    licence: 'CC BY-NC 4.0',
    originalLanguage: 'Tibetan',
    homepage: 'https://www.lotsawahouse.org',
  },
  bdrc: {
    name: 'Buddhist Digital Resource Center (BDRC)',
    licence: 'CC0 1.0',
    originalLanguage: 'Tibetan / Sanskrit',
    homepage: 'https://www.bdrc.io',
  },
};

function readConfiguredDharmaBridgeUrl(): string | undefined {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_DHARMA_MCP_BRIDGE_URL?.trim();
    return raw && raw.length > 0 ? raw : undefined;
  } catch {
    return undefined;
  }
}

export function buildDharmaSourcesSearchArgs(
  query: string,
  limit: number = 5,
  sources: readonly string[] = PERMITTED_DHARMA_SOURCES
) {
  return {
    query,
    language: 'en',
    limit,
    sources: [...sources],
  };
}

export function normalizeDharmaLicence(rawLicence: string | undefined, sourceId: string): string {
  const lic = (rawLicence || '').trim();
  if (lic) {
    if (/^cc0$/i.test(lic)) return 'CC0 1.0';
    return lic;
  }
  return DHARMA_SOURCE_LICENCE_MAP[sourceId]?.licence || 'Unknown';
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
  originalLanguage?: string;
}): McpAdapterResult {
  const sourceMeta = DHARMA_SOURCE_LICENCE_MAP[params.sourceId];
  const resolvedLicence = normalizeDharmaLicence(params.licence, params.sourceId);
  const isApprovedSource = Boolean(sourceMeta);

  return applyMcpRightsGate({
    id: `mcp_buddhism_${params.sourceId}_${params.canonicalRef.replace(/[^a-z0-9_]/gi, '_')}`,
    title: params.title,
    originalText: params.originalText || '',
    translationText: params.translationText,
    provenance: {
      tradition: 'buddhism',
      canonicalRef: params.canonicalRef,
      originalLanguage: params.originalLanguage || sourceMeta?.originalLanguage || 'Pāli',
      translationTitle: params.title,
      translator: params.translator || (sourceMeta?.name ?? 'Buddhist Archive'),
      edition: params.edition || (sourceMeta?.name ?? 'Dharma Sources'),
      licence: resolvedLicence,
      commercialPermitted: !/\bnc\b|non-commercial/i.test(resolvedLicence),
      attributionText: `${params.translator || sourceMeta?.name} · ${params.edition || sourceMeta?.name} (${resolvedLicence})`,
      canonicalUrl: params.canonicalUrl,
      provenanceStatus: isApprovedSource ? 'VERIFIED_OPEN' : 'WITHHELD',
    },
    isWithheld: !isApprovedSource,
    rawSourceId: params.sourceId,
  });
}

export interface DharmaFetchStructuredRecord {
  id?: string;
  title?: string;
  url?: string;
  text?: string;
  metadata?: {
    source?: string;
    textStatus?: 'included' | 'withheld';
    textStatusReason?: string;
    nextId?: string;
    segments?: Array<{ ref?: string; text?: string; root?: string }>;
    citation?: {
      reference?: string;
      workTitle?: string;
      language?: string;
      translator?: string;
      edition?: string;
      url?: string;
      source?: string;
      license?: { id?: string; name?: string; url?: string };
    };
  };
}

export interface DharmaSearchStructuredItem {
  id: string;
  title: string;
  url: string;
  kind?: string;
  source: string;
  language?: string;
  translator?: string;
  snippet?: string;
}

export function parseDharmaFetchRecord(
  record: DharmaFetchStructuredRecord,
  fallbackSourceId: string = 'sc'
): McpAdapterResult {
  const meta = record.metadata;
  const citation = meta?.citation;
  const sourceId = (meta?.source || citation?.source || record.id?.split(':')[0] || fallbackSourceId).toLowerCase();
  const sourceMeta = DHARMA_SOURCE_LICENCE_MAP[sourceId];
  const canonicalUrl = citation?.url || record.url || sourceMeta?.homepage || 'https://dharma-sources.gyatsodawa.com';
  const canonicalRef = citation?.reference || record.id || sourceId;
  const rawLicence = citation?.license?.id || citation?.license?.name;
  const resolvedLicence = rawLicence ? normalizeDharmaLicence(rawLicence, sourceId) : 'Unknown';
  const translator = citation?.translator || sourceMeta?.name || 'Unspecified';
  const edition = citation?.edition || sourceMeta?.name || sourceId.toUpperCase();

  if (meta?.textStatus === 'withheld') {
    return applyMcpRightsGate({
      id: `mcp_buddhism_${sourceId}_${canonicalRef.replace(/[^a-z0-9_]/gi, '_')}`,
      title: record.title || citation?.workTitle || canonicalRef,
      originalText: '',
      translationText: '',
      provenance: {
        tradition: 'buddhism',
        canonicalRef,
        originalLanguage: sourceMeta?.originalLanguage || 'Pāli',
        translationTitle: record.title || canonicalRef,
        translator,
        edition,
        licence: 'PERMISSION_REQUIRED',
        commercialPermitted: false,
        attributionText: `${translator} · ${edition}`,
        canonicalUrl,
        provenanceStatus: 'WITHHELD',
      },
      isWithheld: true,
      withheldReason: meta.textStatusReason || 'Text withheld by upstream source',
      rawSourceId: sourceId,
    });
  }

  const segments = Array.isArray(meta?.segments) ? meta.segments : [];
  const originalText = segments.map((s) => s.root || '').filter(Boolean).join(' ').trim();
  const segmentText = segments.map((s) => s.text || '').filter(Boolean).join(' ').trim();
  const fullText = (segmentText || record.text || '').trim();

  // Never truncate or modify ND (No-Derivatives) content.
  // If paged (`nextId` present) on an ND work where complete verbatim display is not in one record, link-only.
  const isNd = /\bnd\b|no-derivatives/i.test(resolvedLicence);
  if (isNd && meta?.nextId) {
    return applyMcpRightsGate({
      id: `mcp_buddhism_${sourceId}_${canonicalRef.replace(/[^a-z0-9_]/gi, '_')}`,
      title: `${record.title || canonicalRef} (Canonical Source Link — ND Complete Work)`,
      originalText,
      translationText: '',
      provenance: {
        tradition: 'buddhism',
        canonicalRef,
        originalLanguage: sourceMeta?.originalLanguage || 'Tibetan / Sanskrit',
        translationTitle: record.title || canonicalRef,
        translator,
        edition,
        licence: 'PERMISSION_REQUIRED',
        commercialPermitted: false,
        noDerivatives: true,
        attributionText: `${translator} · ${edition} (${resolvedLicence})`,
        canonicalUrl,
        provenanceStatus: 'WITHHELD',
      },
      isWithheld: true,
      withheldReason: 'No-Derivatives passage is paged; read complete verbatim text at canonical source URL',
      rawSourceId: sourceId,
    });
  }

  return validateAndNormalizeDharmaResult({
    sourceId,
    canonicalRef,
    title: record.title || citation?.workTitle || canonicalRef,
    originalText,
    translationText: fullText,
    translator,
    edition,
    licence: resolvedLicence,
    canonicalUrl,
    originalLanguage: sourceMeta?.originalLanguage,
  });
}

function extractSuttaUidFromCitation(query: string): string | null {
  const m = /^(mn|dn|sn|an|dhp|snp|ud|iti|kp|thag|thig)\s*([0-9]+(?:\.[0-9]+)?)$/i.exec(query.trim());
  if (!m) return null;
  return `${m[1].toLowerCase()}${m[2]}`;
}

export class BuddhismDharmaSourcesAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'buddhism' as const;
  private readonly bridgeEndpoint?: string;
  private readonly mcpClient: McpHttpClient;

  constructor(bridgeEndpoint?: string) {
    this.bridgeEndpoint = bridgeEndpoint?.trim() || readConfiguredDharmaBridgeUrl();
    const target = this.bridgeEndpoint || DHARMA_SOURCES_MCP_URL;
    this.mcpClient = new McpHttpClient(target, 6000);
  }

  private canUseMcpDirectly(): boolean {
    if (this.bridgeEndpoint) return true;
    return typeof window === 'undefined';
  }

  public getStatus(): McpAdapterStatus {
    const usesMcp = this.canUseMcpDirectly();
    return {
      tradition: this.tradition,
      providerName: usesMcp
        ? 'Dharma Sources MCP (SuttaCentral, CBETA, 84000, Lotsawa House, BDRC)'
        : 'SuttaCentral REST API v2 (Direct Browser) + Dharma Sources MCP (Gateway Ready)',
      transport: usesMcp ? 'streamable_http' : 'hybrid_mcp_rest',
      endpoint: this.bridgeEndpoint || (usesMcp ? DHARMA_SOURCES_MCP_URL : SUTTACENTRAL_API_BASE),
      remoteExecutionBlockedFromBrowser: false,
      blockedReason: this.bridgeEndpoint
        ? undefined
        : 'Direct browser calls to dharma-sources.gyatsodawa.com/mcp receive HTTP 403 (Invalid Origin); SuttaCentral REST API v2 operates directly in browser. Configure VITE_DHARMA_MCP_BRIDGE_URL for CBETA/84000/Lotsawa House/BDRC.',
      tools: ['search', 'fetch', 'resolve_work', 'list_sources'],
      collections: [...PERMITTED_DHARMA_SOURCES],
    };
  }

  public async listSources(signal?: AbortSignal) {
    return this.mcpClient.callTool('list_sources', {}, signal);
  }

  public async resolveWork(reference: string, signal?: AbortSignal) {
    return this.mcpClient.callTool('resolve_work', { reference }, signal);
  }

  public async fetchRecord(id: string, signal?: AbortSignal) {
    return this.mcpClient.callTool('fetch', { id }, signal);
  }

  private async searchViaDharmaMcp(
    query: string,
    options: McpSearchOptions
  ): Promise<McpAdapterResponse> {
    const uid = extractSuttaUidFromCitation(query);
    if (uid) {
      const resolved = await this.resolveWork(query.trim(), options.signal);
      if (resolved.ok && !resolved.data?.isError) {
        const structuredMatches = (resolved.data?.structuredContent as { matches?: DharmaFetchStructuredRecord[] } | undefined)?.matches;
        const firstMatch = Array.isArray(structuredMatches) ? structuredMatches[0] : undefined;
        const matchId = firstMatch?.id || /\b(sc:[^\s")]+)/.exec((resolved.data?.content || []).map((c) => c.text || '').join('\n'))?.[1];
        if (matchId) {
          const fetched = await this.fetchRecord(matchId, options.signal);
          if (fetched.ok && !fetched.data?.isError) {
            const scRec = fetched.data?.structuredContent as DharmaFetchStructuredRecord | undefined;
            if (scRec) {
              return { results: [parseDharmaFetchRecord(scRec, 'sc')], status: 'ok' };
            }
          }
        }
      }
    }

    const rpc = await this.mcpClient.callTool(
      'search',
      buildDharmaSourcesSearchArgs(query, options.limit ?? 5),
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

    const structured = rpc.data?.structuredContent as { results?: DharmaSearchStructuredItem[] } | undefined;
    const structuredItems = Array.isArray(structured?.results) ? structured.results : [];

    if (structuredItems.length > 0) {
      const topItems = structuredItems.slice(0, Math.min(options.limit ?? 3, 3));
      const fetchedList = await Promise.allSettled(
        topItems.map(async (item) => {
          const f = await this.fetchRecord(item.id, options.signal);
          if (f.ok && !f.data?.isError && f.data?.structuredContent) {
            return parseDharmaFetchRecord(f.data.structuredContent as DharmaFetchStructuredRecord, item.source);
          }
          // If fetch fails or lacks structured licence metadata, withhold rather than fabricating
          return applyMcpRightsGate({
            id: `mcp_buddhism_${item.source}_${item.id.replace(/[^a-z0-9_]/gi, '_')}`,
            title: item.title,
            originalText: '',
            translationText: '',
            provenance: {
              tradition: 'buddhism',
              canonicalRef: item.id,
              originalLanguage: DHARMA_SOURCE_LICENCE_MAP[item.source]?.originalLanguage || 'Pāli',
              translationTitle: item.title,
              translator: item.translator || 'Unspecified',
              edition: DHARMA_SOURCE_LICENCE_MAP[item.source]?.name || item.source,
              licence: 'Unknown',
              commercialPermitted: false,
              attributionText: `${item.translator || item.source} (${item.url})`,
              canonicalUrl: item.url,
              provenanceStatus: 'WITHHELD',
            },
            isWithheld: true,
            rawSourceId: item.source,
          });
        })
      );

      const results: McpAdapterResult[] = [];
      for (const entry of fetchedList) {
        if (entry.status === 'fulfilled') results.push(entry.value);
      }
      return results.length > 0 ? { results, status: 'ok' } : { results: [], status: 'empty' };
    }

    // Fallback if server only returned text content without structuredContent
    const rawText = (rpc.data?.content || []).map((c) => c.text || '').join('\n').trim();
    if (!rawText || /^No results\.?$/i.test(rawText)) {
      return { results: [], status: 'empty' };
    }

    const results: McpAdapterResult[] = [];
    for (const line of rawText.split(/\r?\n/)) {
      const idMatch = /\b(sc|cbeta|84000|lh|bdrc):([^\s)]+)/.exec(line);
      if (!idMatch) continue;
      const sourceId = idMatch[1];
      const fullId = `${sourceId}:${idMatch[2]}`;
      const f = await this.fetchRecord(fullId, options.signal);
      if (f.ok && !f.data?.isError && f.data?.structuredContent) {
        results.push(parseDharmaFetchRecord(f.data.structuredContent as DharmaFetchStructuredRecord, sourceId));
      }
      if (results.length >= (options.limit ?? 3)) break;
    }

    return results.length > 0 ? { results, status: 'ok' } : { results: [], status: 'empty' };
  }

  private async searchViaSuttaCentralRest(
    query: string,
    options: McpSearchOptions
  ): Promise<McpAdapterResponse> {
    const { signal, cleanup } = createTimeoutAbortSignal(6000, options.signal);

    try {
      const uid = extractSuttaUidFromCitation(query);
      if (uid) {
        const suttaUrl = `${SUTTACENTRAL_API_BASE}/suttas/${encodeURIComponent(uid)}/sujato?lang=en`;
        const resp = await fetch(suttaUrl, { signal });
        if (resp.ok) {
          const data = (await resp.json()) as {
            root_text?: { title?: string; lang?: string; author?: string };
            translation?: { title?: string; author?: string; lang?: string };
            suttaplex?: { acronym?: string; blurb?: string; original_title?: string; translated_title?: string };
            bilara_translated_text?: Record<string, string>;
            bilara_root_text?: Record<string, string>;
          };
          const title =
            data.translation?.title?.trim() ||
            data.suttaplex?.translated_title?.trim() ||
            uid.toUpperCase();
          const rootTitle = data.root_text?.title?.trim() || data.suttaplex?.original_title?.trim() || '';
          const blurb = data.suttaplex?.blurb?.trim() || '';

          let enText = blurb;
          let pliText = rootTitle;
          try {
            const bilaraResp = await fetch(
              `${SUTTACENTRAL_API_BASE}/bilarasuttas/${encodeURIComponent(uid)}/sujato`,
              { signal }
            );
            if (bilaraResp.ok) {
              const bilara = (await bilaraResp.json()) as {
                translation_text?: Record<string, string>;
                root_text?: Record<string, string>;
              };
              const tEntries = Object.values(bilara.translation_text || {}).filter(Boolean).slice(0, 6);
              const rEntries = Object.values(bilara.root_text || {}).filter(Boolean).slice(0, 6);
              if (tEntries.length > 0) enText = tEntries.join(' ');
              if (rEntries.length > 0) pliText = rEntries.join(' ');
            }
          } catch {
            // Keep blurb/title if bilara endpoint is unavailable
          }

          if (enText || title) {
            return {
              results: [
                validateAndNormalizeDharmaResult({
                  sourceId: 'sc',
                  canonicalRef: data.suttaplex?.acronym || uid.toUpperCase(),
                  title: `${data.suttaplex?.acronym || uid.toUpperCase()} — ${title}`,
                  originalText: pliText,
                  translationText: enText || title,
                  translator: data.translation?.author || 'Bhikkhu Sujato',
                  edition: 'SuttaCentral Bilara',
                  licence: 'CC0 1.0',
                  canonicalUrl: `https://suttacentral.net/${uid}/en/sujato`,
                  originalLanguage: 'Pāli',
                }),
              ],
              status: 'ok',
            };
          }
        }
      }

      const limit = Math.min(options.limit ?? 3, 5);
      const searchUrl = `${SUTTACENTRAL_API_BASE}/search/instant?query=${encodeURIComponent(query.trim())}&limit=${limit}`;
      const resp = await fetch(searchUrl, { signal });
      if (!resp.ok) {
        return { results: [], status: 'error', errorMessage: `HTTP ${resp.status}` };
      }

      const data = (await resp.json()) as {
        suttaplex?: Array<{
          uid?: string;
          acronym?: string;
          original_title?: string;
          translated_title?: string;
          blurb?: string;
          root_lang_name?: string;
          translations?: Array<{ lang?: string; author?: string; id?: string }>;
        }>;
      };

      const items = (data.suttaplex || []).slice(0, limit);
      if (items.length === 0) {
        return { results: [], status: 'empty' };
      }

      const results: McpAdapterResult[] = items.map((s) => {
        const uidVal = s.uid || 'sutta';
        const enTrans = (s.translations || []).find((t) => t.lang === 'en');
        const translator = enTrans?.author || 'SuttaCentral Contributors';
        const title = s.translated_title || s.original_title || s.acronym || uidVal;
        return validateAndNormalizeDharmaResult({
          sourceId: 'sc',
          canonicalRef: s.acronym || uidVal.toUpperCase(),
          title: `${s.acronym || uidVal.toUpperCase()} — ${title}`,
          originalText: s.original_title || '',
          translationText: s.blurb || title,
          translator,
          edition: 'SuttaCentral',
          licence: 'CC0 1.0',
          canonicalUrl: `https://suttacentral.net/${uidVal}`,
          originalLanguage: s.root_lang_name || 'Pāli',
        });
      });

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

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    if (this.canUseMcpDirectly()) {
      const mcpRes = await this.searchViaDharmaMcp(query, options);
      if (mcpRes.status === 'ok' && mcpRes.results.length > 0) {
        return mcpRes;
      }
      if (mcpRes.status !== 'blocked_or_unavailable') {
        // Fallback to SuttaCentral REST if MCP had no results or errored
        const restRes = await this.searchViaSuttaCentralRest(query, options);
        if (restRes.status === 'ok') return restRes;
        return mcpRes;
      }
    }
    return this.searchViaSuttaCentralRest(query, options);
  }
}
