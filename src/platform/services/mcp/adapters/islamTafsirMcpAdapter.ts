// ==============================================================================
// Phase 5C / Complete Islam MCP — Tafsir Center MCP + AlQuran Cloud + HadithEnc
// Supports all official `tafsircenter/tafsir-mcp` tools (`search_quran_text`,
// `search_in_tafsir`, `fetch_ayah`, `fetch_tafsir`, `fetch_nuzool_reason`,
// `list_all_sources`, `list_tafsir_sources`, `analyze_word`, etc.) via
// `VITE_TAFSIR_MCP_BRIDGE_URL` (or server-side `https://mcp.tafsir.net/mcp`).
// When `VITE_TAFSIR_MCP_BRIDGE_URL` is unset in browser, uses CORS-verified
// AlQuran Cloud & HadithEnc REST APIs so Islamic scripture & tafsir work live.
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

const TAFSIR_MCP_OFFICIAL_URL = 'https://mcp.tafsir.net/mcp';
const ALQURAN_CLOUD_BASE = 'https://api.alquran.cloud/v1';
const HADEETHENC_BASE = 'https://hadeethenc.com/api/v1';
const TAFSIR_ATTRIBUTION = 'Tafsir Center for Quranic Studies (https://tafsir.net)';

export const TAFSIR_MCP_TOOLS = [
  'fetch_ayah',
  'fetch_tafsir',
  'list_tafsir_sources',
  'list_science_sources',
  'list_all_sources',
  'list_sources_for_ayah',
  'fetch_nuzool_reason',
  'fetch_surah_info',
  'analyze_word',
  'find_root_occurrences',
  'get_root_stats',
  'get_qeraat_variants',
  'search_quran_text',
  'search_in_tafsir',
  'get_quran_overview',
  'get_page_fawaed',
  'get_surah_statistics',
] as const;

function readConfiguredBridgeUrl(): string | undefined {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_TAFSIR_MCP_BRIDGE_URL?.trim();
    return raw && raw.length > 0 ? raw : undefined;
  } catch {
    return undefined;
  }
}

export function extractQuranRef(query: string): { surah: number; ayah: number } | null {
  const m = /^(?:(?:quran|qur'an|surah)\s*)?(\d{1,3}):(\d{1,3})$/i.exec(query.trim());
  if (!m) return null;
  const surah = Number(m[1]);
  const ayah = Number(m[2]);
  if (surah < 1 || surah > 114 || ayah < 1) return null;
  return { surah, ayah };
}

export class IslamTafsirMcpAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'islam' as const;
  private readonly bridgeEndpoint?: string;
  private readonly client?: McpHttpClient;

  constructor(bridgeEndpoint?: string) {
    const resolved = bridgeEndpoint?.trim() || readConfiguredBridgeUrl();
    this.bridgeEndpoint = resolved || (typeof window === 'undefined' ? TAFSIR_MCP_OFFICIAL_URL : undefined);
    if (this.bridgeEndpoint) {
      this.client = new McpHttpClient(this.bridgeEndpoint, 6000);
    }
  }

  public getStatus(): McpAdapterStatus {
    const hasMcp = Boolean(this.bridgeEndpoint);
    return {
      tradition: this.tradition,
      providerName: hasMcp
        ? 'Tafsir Center MCP (tafsircenter/tafsir-mcp) + AlQuran/HadithEnc'
        : 'AlQuran Cloud & HadithEnc REST APIs (Direct Browser) + Tafsir MCP (Gateway Ready)',
      transport: hasMcp ? 'streamable_http' : 'hybrid_mcp_rest',
      endpoint: this.bridgeEndpoint || ALQURAN_CLOUD_BASE,
      remoteExecutionBlockedFromBrowser: false,
      blockedReason: this.bridgeEndpoint
        ? undefined
        : 'Hosted mcp.tafsir.net/mcp returns HTTP 405 on browser CORS OPTIONS preflight; AlQuran Cloud & HadithEnc operate directly in browser. Configure VITE_TAFSIR_MCP_BRIDGE_URL for full 36-source Tafsir MCP.',
      tools: [...TAFSIR_MCP_TOOLS],
      collections: ['Holy Quran (6,236 ayahs)', '28 Classical & Contemporary Tafsirs', '8 Quranic Sciences', 'HadithEnc Sunnah & Fiqh'],
    };
  }

  public async listAllSources(signal?: AbortSignal) {
    if (!this.client) return { ok: false, error: 'No Tafsir MCP endpoint configured' };
    return this.client.callTool('list_all_sources', {}, signal);
  }

  public async fetchAyah(surah: number, ayah: number, signal?: AbortSignal) {
    if (!this.client) return { ok: false, error: 'No Tafsir MCP endpoint configured' };
    return this.client.callTool('fetch_ayah', { surah, ayah }, signal);
  }

  public async fetchTafsir(surah: number, ayah: number, sources?: string[], signal?: AbortSignal) {
    if (!this.client) return { ok: false, error: 'No Tafsir MCP endpoint configured' };
    return this.client.callTool(
      'fetch_tafsir',
      sources ? { surah, ayah, sources } : { surah, ayah },
      signal
    );
  }

  private async searchViaTafsirMcp(
    query: string,
    options: McpSearchOptions
  ): Promise<McpAdapterResponse> {
    if (!this.client) {
      return { results: [], status: 'blocked_or_unavailable' };
    }

    const ref = extractQuranRef(query);
    if (ref) {
      const [ayahRpc, tafsirRpc] = await Promise.all([
        this.client.callTool('fetch_ayah', { surah: ref.surah, ayah: ref.ayah }, options.signal),
        this.client.callTool(
          'fetch_tafsir',
          { surah: ref.surah, ayah: ref.ayah, sources: ['mukhtasar_en', 'saadi', 'moyassar'] },
          options.signal
        ),
      ]);

      const ayahRaw = (ayahRpc.data?.content || []).map((c) => c.text || '').join('\n').trim();
      const tafsirRaw = (tafsirRpc.data?.content || []).map((c) => c.text || '').join('\n').trim();

      if (ayahRaw || tafsirRaw) {
        let originalArabic = ayahRaw;
        try {
          const parsed = JSON.parse(ayahRaw) as { text_uthmani?: string; text?: string };
          originalArabic = parsed.text_uthmani || parsed.text || ayahRaw;
        } catch {
          // keep raw
        }

        const gated = applyMcpRightsGate({
          id: `mcp_islam_tafsir_${ref.surah}_${ref.ayah}`,
          title: `Quran ${ref.surah}:${ref.ayah} — Tafsir Center`,
          originalText: originalArabic,
          translationText: tafsirRaw || ayahRaw,
          provenance: {
            tradition: 'islam',
            canonicalRef: `Quran ${ref.surah}:${ref.ayah}`,
            originalLanguage: 'Classical Arabic',
            translationTitle: 'Tafsir Center Qur’an & Classical Tafsir Corpus',
            translator: 'Tafsir Center for Quranic Studies',
            edition: 'tafsir-mcp (Mukhtasar / Saadi / Muyassar)',
            licence: 'CC BY 4.0',
            commercialPermitted: true,
            attributionText: TAFSIR_ATTRIBUTION,
            canonicalUrl: `https://quran.com/${ref.surah}/${ref.ayah}`,
            provenanceStatus: 'VERIFIED_OPEN',
          },
          isWithheld: false,
          rawSourceId: 'tafsir_center',
        });
        return { results: [gated], status: 'ok' };
      }
    }

    const limit = options.limit ?? 3;
    const [quranRpc, tafsirSearchRpc] = await Promise.all([
      this.client.callTool('search_quran_text', { query: query.trim(), limit }, options.signal),
      this.client.callTool('search_in_tafsir', { query: query.trim(), limit }, options.signal),
    ]);

    const results: McpAdapterResult[] = [];
    for (const [tag, rpc] of [
      ['Quran Text', quranRpc],
      ['Tafsir Commentary', tafsirSearchRpc],
    ] as const) {
      if (!rpc.ok || rpc.data?.isError) continue;
      const rawText = (rpc.data?.content || []).map((c) => c.text || '').join('\n').trim();
      if (!rawText || rawText === '[]' || rawText === '{}') continue;
      results.push(
        applyMcpRightsGate({
          id: `mcp_islam_tafsir_${tag.replace(/\s+/g, '_').toLowerCase()}_${encodeURIComponent(query.trim()).slice(0, 24)}`,
          title: `Tafsir Center (${tag}) — ${query.trim()}`,
          originalText: '',
          translationText: rawText.slice(0, 1500),
          provenance: {
            tradition: 'islam',
            canonicalRef: query.trim(),
            originalLanguage: 'Classical Arabic',
            translationTitle: `Tafsir Center ${tag}`,
            translator: 'Tafsir Center for Quranic Studies',
            edition: 'tafsir-mcp (tafsircenter/tafsir-mcp)',
            licence: 'CC BY 4.0',
            commercialPermitted: true,
            attributionText: TAFSIR_ATTRIBUTION,
            canonicalUrl: 'https://tafsir.net',
            provenanceStatus: 'VERIFIED_OPEN',
          },
          isWithheld: false,
          rawSourceId: 'tafsir_center',
        })
      );
    }

    return results.length > 0 ? { results, status: 'ok' } : { results: [], status: 'empty' };
  }

  private async searchViaRestFallback(
    query: string,
    options: McpSearchOptions
  ): Promise<McpAdapterResponse> {
    const { signal, cleanup } = createTimeoutAbortSignal(6000, options.signal);

    try {
      const ref = extractQuranRef(query);
      if (ref) {
        const url = `${ALQURAN_CLOUD_BASE}/ayah/${ref.surah}:${ref.ayah}/editions/quran-uthmani,en.asad,ar.muyassar`;
        const resp = await fetch(url, { signal });
        if (resp.ok) {
          const payload = (await resp.json()) as {
            data?: Array<{
              text?: string;
              edition?: { identifier?: string; englishName?: string };
              surah?: { englishName?: string; number?: number };
              numberInSurah?: number;
            }>;
          };
          const editions = payload.data || [];
          const ar = editions.find((e) => e.edition?.identifier === 'quran-uthmani');
          const en = editions.find((e) => e.edition?.identifier === 'en.asad');
          const tafsir = editions.find((e) => e.edition?.identifier === 'ar.muyassar');
          if (ar?.text || en?.text) {
            const surahName = ar?.surah?.englishName || en?.surah?.englishName || `Surah ${ref.surah}`;
            const gated = applyMcpRightsGate({
              id: `mcp_islam_alquran_${ref.surah}_${ref.ayah}`,
              title: `Quran ${ref.surah}:${ref.ayah} (${surahName})`,
              originalText: ar?.text || '',
              translationText: [en?.text, tafsir?.text ? `Tafsir al-Muyassar: ${tafsir.text}` : '']
                .filter(Boolean)
                .join('\n\n'),
              provenance: {
                tradition: 'islam',
                canonicalRef: `Quran ${ref.surah}:${ref.ayah}`,
                originalLanguage: 'Classical Arabic',
                translationTitle: 'Muhammad Asad + Tafsir al-Muyassar',
                translator: 'Muhammad Asad / King Fahd Complex',
                edition: 'AlQuran Cloud (quran-uthmani, en.asad, ar.muyassar)',
                licence: 'QFGPL-1.0',
                commercialPermitted: false,
                nonCommercialOnly: true,
                attributionText: 'AlQuran Cloud (https://alquran.cloud) · Tanzil / King Fahd Complex',
                canonicalUrl: `https://quran.com/${ref.surah}/${ref.ayah}`,
                provenanceStatus: 'VERIFIED_OPEN',
              },
              isWithheld: false,
              rawSourceId: 'alquran_cloud',
            });
            return { results: [gated], status: 'ok' };
          }
        }
      }

      const limit = Math.min(options.limit ?? 3, 5);
      const searchUrl = `${ALQURAN_CLOUD_BASE}/search/${encodeURIComponent(query.trim())}/all/en.asad`;
      const results: McpAdapterResult[] = [];

      const qResp = await fetch(searchUrl, { signal });
      if (qResp.ok) {
        const qData = (await qResp.json()) as {
          data?: {
            matches?: Array<{
              text?: string;
              surah?: { number?: number; englishName?: string };
              numberInSurah?: number;
            }>;
          };
        };
        const matches = (qData.data?.matches || []).slice(0, limit);
        for (const m of matches) {
          const sNum = m.surah?.number ?? 1;
          const aNum = m.numberInSurah ?? 1;
          results.push(
            applyMcpRightsGate({
              id: `mcp_islam_alquran_search_${sNum}_${aNum}`,
              title: `Quran ${sNum}:${aNum} (${m.surah?.englishName || 'Surah'})`,
              originalText: '',
              translationText: (m.text || '').trim(),
              provenance: {
                tradition: 'islam',
                canonicalRef: `Quran ${sNum}:${aNum}`,
                originalLanguage: 'Classical Arabic',
                translationTitle: 'The Message of the Qur’an (Muhammad Asad)',
                translator: 'Muhammad Asad',
                edition: 'AlQuran Cloud (en.asad)',
                licence: 'QFGPL-1.0',
                commercialPermitted: false,
                nonCommercialOnly: true,
                attributionText: 'AlQuran Cloud (https://alquran.cloud) · Muhammad Asad',
                canonicalUrl: `https://quran.com/${sNum}/${aNum}`,
                provenanceStatus: 'VERIFIED_OPEN',
              },
              isWithheld: false,
              rawSourceId: 'alquran_cloud',
            })
          );
        }
      }

      if (results.length === 0 && /hadith|sunnah|seerah|fiqh|prayer|charity|fasting|mercy/i.test(query)) {
        const hResp = await fetch(`${HADEETHENC_BASE}/hadeeths/list/?language=en&category_id=5&page=1&per_page=3`, {
          signal,
        });
        if (hResp.ok) {
          const hData = (await hResp.json()) as { data?: Array<{ id?: string; title?: string }> };
          for (const h of (hData.data || []).slice(0, 2)) {
            if (!h.id || !h.title) continue;
            results.push(
              applyMcpRightsGate({
                id: `mcp_islam_hadeethenc_${h.id}`,
                title: `HadithEnc #${h.id}: ${h.title}`,
                originalText: '',
                translationText: h.title,
                provenance: {
                  tradition: 'islam',
                  canonicalRef: `HadithEnc:${h.id}`,
                  originalLanguage: 'Classical Arabic',
                  translationTitle: 'HadithEnc Encyclopedia',
                  translator: 'HadithEnc Editorial Committee',
                  edition: 'HadithEnc API v1',
                  licence: 'CC BY 4.0',
                  commercialPermitted: true,
                  attributionText: 'HadithEnc (https://hadeethenc.com) · CC BY 4.0',
                  canonicalUrl: `https://hadeethenc.com/en/browse/hadith/${h.id}`,
                  provenanceStatus: 'VERIFIED_OPEN',
                },
                isWithheld: false,
                rawSourceId: 'hadeethenc',
              })
            );
          }
        }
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

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    if (this.client && this.bridgeEndpoint) {
      const mcpRes = await this.searchViaTafsirMcp(query, options);
      if (mcpRes.status === 'ok' && mcpRes.results.length > 0) {
        return mcpRes;
      }
      const restRes = await this.searchViaRestFallback(query, options);
      return restRes.status === 'ok' ? restRes : mcpRes;
    }
    return this.searchViaRestFallback(query, options);
  }
}
