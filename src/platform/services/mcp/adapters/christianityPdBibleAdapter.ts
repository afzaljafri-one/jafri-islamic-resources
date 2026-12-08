// ==============================================================================
// Phase 5B — Christianity Public-Domain Bible Adapter
// Strictly restricted to: KJV, WEB, ASV, BBE (all Public Domain).
// ==============================================================================

import {
  IMcpTraditionAdapter,
  McpAdapterResponse,
  McpAdapterStatus,
  McpSearchOptions,
} from '../../../types/mcp';
import { createTimeoutAbortSignal } from '../mcpClient';
import { applyMcpRightsGate } from '../mcpRightsGate';

const BIBLE_API_ENDPOINT = 'https://bible-api.com';

export const APPROVED_PD_BIBLE_TRANSLATIONS = new Map<
  string,
  { name: string; translator: string; edition: string }
>([
  ['kjv', { name: 'King James Version', translator: 'Authorized Version (1611/1769)', edition: 'KJV Public Domain' }],
  ['web', { name: 'World English Bible', translator: 'Rainbow Missions (Public Domain)', edition: 'WEB Public Domain' }],
  ['asv', { name: 'American Standard Version (1901)', translator: 'American Revision Committee (1901)', edition: 'ASV Public Domain' }],
  ['bbe', { name: 'Bible in Basic English', translator: 'S. H. Hooke (1949/1965 Public Domain)', edition: 'BBE Public Domain' }],
]);

export function isApprovedPdTranslation(translationId: string): boolean {
  return APPROVED_PD_BIBLE_TRANSLATIONS.has(translationId.trim().toLowerCase());
}

function looksLikeBibleCitation(query: string): boolean {
  const trimmed = query.trim();
  if (/^(?:quran|qur'an|surah|gita|bhagavad|sutra|yasna)\b/i.test(trimmed)) {
    return false;
  }
  return /^[1-3]?\s*[a-zA-Z]+\s+\d+:\d+(?:-\d+)?$/.test(trimmed);
}

export class ChristianityPdBibleAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'christianity' as const;

  public getStatus(): McpAdapterStatus {
    return {
      tradition: this.tradition,
      providerName: 'Public-Domain Bible Adapter (KJV, WEB, ASV, BBE)',
      transport: 'rest_public_domain',
      endpoint: BIBLE_API_ENDPOINT,
      remoteExecutionBlockedFromBrowser: false,
    };
  }

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    const requestedTranslation = (options.translationId || 'web').trim().toLowerCase();

    if (!isApprovedPdTranslation(requestedTranslation)) {
      const withheld = applyMcpRightsGate({
        id: `mcp_christianity_withheld_${requestedTranslation}`,
        title: `Bible (${requestedTranslation.toUpperCase()})`,
        originalText: '',
        translationText: '',
        provenance: {
          tradition: 'christianity',
          canonicalRef: query.trim() || 'Bible',
          originalLanguage: 'Biblical Hebrew / Koine Greek',
          translationTitle: requestedTranslation.toUpperCase(),
          translator: 'Restricted / Unverified',
          edition: requestedTranslation.toUpperCase(),
          licence: 'PERMISSION_REQUIRED',
          commercialPermitted: false,
          attributionText: 'Restricted translation',
          canonicalUrl: BIBLE_API_ENDPOINT,
          provenanceStatus: 'WITHHELD',
        },
        isWithheld: true,
      });
      return { results: [withheld], status: 'ok' };
    }

    if (!looksLikeBibleCitation(query)) {
      return { results: [], status: 'empty' };
    }

    const meta = APPROVED_PD_BIBLE_TRANSLATIONS.get(requestedTranslation)!;
    const encodedRef = encodeURIComponent(query.trim());
    const url = `${BIBLE_API_ENDPOINT}/${encodedRef}?translation=${requestedTranslation}`;

    const { signal, cleanup } = createTimeoutAbortSignal(5000, options.signal);

    try {
      const resp = await fetch(url, { signal });
      if (resp.status === 404) {
        return { results: [], status: 'empty' };
      }
      if (!resp.ok) {
        return { results: [], status: 'error', errorMessage: `HTTP ${resp.status}` };
      }
      const data = (await resp.json()) as {
        reference?: string;
        text?: string;
        translation_id?: string;
        translation_name?: string;
        translation_note?: string;
      };

      const actualId = (data.translation_id || requestedTranslation).toLowerCase();
      if (!isApprovedPdTranslation(actualId) || !data.text) {
        return { results: [], status: 'empty' };
      }

      const gated = applyMcpRightsGate({
        id: `mcp_christianity_${actualId}_${(data.reference || query).replace(/[^a-z0-9]/gi, '_')}`,
        title: `${data.reference || query.trim()} (${meta.name})`,
        originalText: '',
        translationText: data.text.trim(),
        provenance: {
          tradition: 'christianity',
          canonicalRef: data.reference || query.trim(),
          originalLanguage: 'Biblical Hebrew / Koine Greek',
          translationTitle: data.translation_name || meta.name,
          translator: meta.translator,
          edition: meta.edition,
          licence: 'Public Domain',
          commercialPermitted: true,
          attributionText: `${meta.name} (${meta.edition}) · Public Domain`,
          canonicalUrl: url,
          provenanceStatus: 'VERIFIED_OPEN',
        },
        isWithheld: false,
        rawSourceId: actualId,
      });

      return { results: [gated], status: 'ok' };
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
