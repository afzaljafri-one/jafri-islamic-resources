// ==============================================================================
// Complete Religious MCP — Sikhism BaniDB REST API v2 Adapter
// Connects to https://api.banidb.com/v2 (CORS verified for GitHub Pages).
// Licence: NPOSL-3.0 (Non-Commercial Open Source/Data License — permitted under
// the Jafri Sacred Library 100% FREE non-commercial platform policy).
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

const BANIDB_API_BASE = 'https://api.banidb.com/v2';

interface BaniDbVerse {
  verseId?: number;
  shabadId?: number;
  pageNo?: number;
  verse?: { gurmukhi?: string; unicode?: string };
  translation?: { en?: { bdb?: string; ms?: string; ssk?: string } };
  transliteration?: { en?: string; english?: string };
  writer?: { english?: string };
  raag?: { english?: string };
}

function extractAngNumber(query: string): number | null {
  const m = /^(?:ang|sggs|guru\s+granth\s+sahib(?:\s+ang)?)\s*[:#]?\s*(\d{1,4})$/i.exec(query.trim());
  if (!m) return null;
  const ang = Number(m[1]);
  return ang >= 1 && ang <= 1430 ? ang : null;
}

function normalizeBaniDbVerse(v: BaniDbVerse, index: number): McpAdapterResult | null {
  const originalText = (v.verse?.unicode || v.verse?.gurmukhi || '').trim();
  const enText = (v.translation?.en?.bdb || v.translation?.en?.ssk || v.translation?.en?.ms || '').trim();
  if (!originalText && !enText) return null;

  const ang = v.pageNo ?? 1;
  const shabad = v.shabadId ?? 1;
  const verseId = v.verseId ?? index + 1;
  const writer = v.writer?.english || 'Sri Guru Granth Sahib Ji';
  const raag = v.raag?.english ? ` · Raag ${v.raag.english}` : '';

  return applyMcpRightsGate({
    id: `mcp_sikhism_banidb_${ang}_${shabad}_${verseId}`,
    title: `SGGS Ang ${ang} (${writer}${raag})`,
    originalText,
    transliterationText: (v.transliteration?.en || v.transliteration?.english || '').trim() || undefined,
    translationText: enText || originalText,
    provenance: {
      tradition: 'sikhism',
      canonicalRef: `SGGS Ang ${ang}, Shabad ${shabad}`,
      originalLanguage: 'Gurmukhi (Punjabi / Sant Bhasha)',
      translationTitle: 'Sri Guru Granth Sahib Ji — BaniDB',
      translator: 'Dr. Sant Singh Khalsa / BaniDB Contributors',
      edition: 'BaniDB v2 (Khalis Foundation)',
      licence: 'NPOSL-3.0',
      commercialPermitted: false,
      nonCommercialOnly: true,
      attributionText: 'BaniDB / Khalis Foundation (https://www.banidb.com) · NPOSL-3.0',
      canonicalUrl: `https://www.sikhitothemax.org/ang?ang=${ang}&source=G`,
      provenanceStatus: 'VERIFIED_OPEN',
    },
    isWithheld: false,
    rawSourceId: 'banidb',
  });
}

export class SikhismBaniDbAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'sikhism' as const;

  public getStatus(): McpAdapterStatus {
    return {
      tradition: this.tradition,
      providerName: 'BaniDB REST API v2 (Khalis Foundation)',
      transport: 'rest_open_api',
      endpoint: BANIDB_API_BASE,
      remoteExecutionBlockedFromBrowser: false,
      tools: ['/v2/angs/{ang}', '/v2/search/{query}?searchtype=3&source=all'],
      collections: ['Sri Guru Granth Sahib Ji', 'Dasam Granth', 'Bhai Gurdas Vaaran', 'Bhai Nand Lal Bani'],
    };
  }

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    const trimmed = query.trim();
    if (!trimmed) return { results: [], status: 'empty' };

    const { signal, cleanup } = createTimeoutAbortSignal(6000, options.signal);
    const limit = Math.min(options.limit ?? 3, 5);

    try {
      const ang = extractAngNumber(trimmed);
      const url = ang
        ? `${BANIDB_API_BASE}/angs/${ang}`
        : `${BANIDB_API_BASE}/search/${encodeURIComponent(trimmed)}?searchtype=3&source=all`;

      const resp = await fetch(url, { signal });
      if (!resp.ok) {
        return { results: [], status: 'error', errorMessage: `HTTP ${resp.status}` };
      }

      const data = (await resp.json()) as { page?: BaniDbVerse[]; verses?: BaniDbVerse[] };
      const rows = (data.page || data.verses || []).slice(0, limit);
      const results = rows
        .map((v, i) => normalizeBaniDbVerse(v, i))
        .filter((r): r is McpAdapterResult => Boolean(r));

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
