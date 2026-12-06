// ==============================================================================
// Phase 5C — Judaism Sefaria REST API v3 Adapter
// Uses https://www.sefaria.org/api/v3/texts/ (CORS verified).
// Strictly filters each edition by its own verified licence metadata:
// allows ONLY Public Domain, CC0, CC BY, CC BY-SA; never uses default NC.
// ==============================================================================

import {
  IMcpTraditionAdapter,
  McpAdapterResponse,
  McpAdapterResult,
  McpAdapterStatus,
  McpSearchOptions,
} from '../../../types/mcp';
import { applyMcpRightsGate } from '../mcpRightsGate';

const SEFARIA_V3_BASE = 'https://www.sefaria.org/api/v3/texts';

const APPROVED_SEFARIA_LICENCES = new Map<string, string>([
  ['public domain', 'Public Domain'],
  ['cc0', 'CC0 1.0'],
  ['cc0 1.0', 'CC0 1.0'],
  ['cc-by', 'CC BY 4.0'],
  ['cc by', 'CC BY 4.0'],
  ['cc-by-3.0', 'CC BY 3.0'],
  ['cc by 3.0', 'CC BY 3.0'],
  ['cc-by-4.0', 'CC BY 4.0'],
  ['cc by 4.0', 'CC BY 4.0'],
  ['cc-by-sa', 'CC BY-SA 4.0'],
  ['cc by-sa', 'CC BY-SA 4.0'],
  ['cc-by-sa-4.0', 'CC BY-SA 4.0'],
  ['cc by-sa 4.0', 'CC BY-SA 4.0'],
]);

export interface SefariaV3Version {
  versionTitle?: string;
  versionSource?: string;
  shortVersionTitle?: string;
  license?: string;
  actualLanguage?: string;
  language?: string;
  text?: string | string[];
}

export function normalizeSefariaLicence(rawLicence?: string): string | null {
  if (!rawLicence) return null;
  const trimmed = rawLicence.trim().toLowerCase();
  if (!trimmed || /\bnc\b/i.test(trimmed) || /\bnd\b/i.test(trimmed) || /copyright/i.test(trimmed)) {
    return null;
  }
  return APPROVED_SEFARIA_LICENCES.get(trimmed) || null;
}

function flattenSefariaText(text: string | string[] | undefined): string {
  const raw = Array.isArray(text) ? text.join(' ') : text || '';
  return raw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function looksLikeSefariaRef(query: string): boolean {
  return /^[a-zA-Z][a-zA-Z\s]+\s+\d+(?::\d+|[ab])?(?:-\d+)?$/.test(query.trim());
}

export function filterAndNormalizeSefariaVersions(
  ref: string,
  versions: SefariaV3Version[]
): McpAdapterResult[] {
  const canonicalRef = ref.trim();
  const canonicalUrl = `https://www.sefaria.org/${encodeURIComponent(canonicalRef.replace(/\s+/g, '.'))}`;
  const results: McpAdapterResult[] = [];

  for (const ver of versions) {
    const cleanText = flattenSefariaText(ver.text);
    if (!cleanText) continue;

    const editionTitle = (ver.versionTitle || '').trim() || 'Unspecified Sefaria Edition';
    const approvedLicence = normalizeSefariaLicence(ver.license);
    const translator = (ver.shortVersionTitle || ver.versionSource || editionTitle).trim();

    if (!approvedLicence) {
      // Explicitly withhold restricted / missing / ambiguous edition via rights gate
      results.push(
        applyMcpRightsGate({
          id: `mcp_judaism_sefaria_withheld_${canonicalRef.replace(/[^a-z0-9]/gi, '_')}_${results.length}`,
          title: `${canonicalRef} (${editionTitle})`,
          originalText: '',
          translationText: cleanText,
          provenance: {
            tradition: 'judaism',
            canonicalRef,
            originalLanguage: 'Biblical / Rabbinic Hebrew',
            translationTitle: editionTitle,
            translator,
            edition: editionTitle,
            licence: (ver.license || 'Unknown').trim(),
            commercialPermitted: false,
            attributionText: `Sefaria · ${editionTitle}`,
            canonicalUrl,
            provenanceStatus: 'WITHHELD',
          },
          isWithheld: true,
          rawSourceId: 'sefaria',
        })
      );
      continue;
    }

    results.push(
      applyMcpRightsGate({
        id: `mcp_judaism_sefaria_${canonicalRef.replace(/[^a-z0-9]/gi, '_')}_${results.length}`,
        title: `${canonicalRef} (${editionTitle})`,
        originalText: '',
        translationText: cleanText,
        provenance: {
          tradition: 'judaism',
          canonicalRef,
          originalLanguage: 'Biblical / Rabbinic Hebrew',
          translationTitle: editionTitle,
          translator,
          edition: editionTitle,
          licence: approvedLicence,
          commercialPermitted: true,
          attributionText: `${editionTitle} via Sefaria (${approvedLicence})`,
          canonicalUrl,
          provenanceStatus: 'VERIFIED_OPEN',
        },
        isWithheld: false,
        rawSourceId: 'sefaria',
      })
    );
  }

  // Prefer verified open editions first; if none exist, return a single withheld notice
  const openEditions = results.filter((r) => !r.isWithheld);
  if (openEditions.length > 0) {
    return openEditions.slice(0, 3);
  }
  const withheldEditions = results.filter((r) => r.isWithheld);
  return withheldEditions.length > 0 ? [withheldEditions[0]] : [];
}

export class JudaismSefariaAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'judaism' as const;

  public getStatus(): McpAdapterStatus {
    return {
      tradition: this.tradition,
      providerName: 'Sefaria REST API v3 (PD / CC0 / CC-BY / CC-BY-SA filtered)',
      transport: 'rest_public_domain',
      endpoint: SEFARIA_V3_BASE,
      remoteExecutionBlockedFromBrowser: false,
    };
  }

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    if (!looksLikeSefariaRef(query)) {
      return { results: [], status: 'empty' };
    }

    const refSlug = encodeURIComponent(query.trim().replace(/\s+/g, '.'));
    const url = `${SEFARIA_V3_BASE}/${refSlug}?version=${encodeURIComponent('english|all')}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const resp = await fetch(url, { signal: options.signal || controller.signal });
      if (resp.status === 404) {
        return { results: [], status: 'empty' };
      }
      if (!resp.ok) {
        return { results: [], status: 'error', errorMessage: `HTTP ${resp.status}` };
      }

      const data = (await resp.json()) as {
        ref?: string;
        versions?: SefariaV3Version[];
      };

      const versions = Array.isArray(data.versions) ? data.versions : [];
      if (versions.length === 0) {
        return { results: [], status: 'empty' };
      }

      const filtered = filterAndNormalizeSefariaVersions(data.ref || query.trim(), versions);
      return filtered.length > 0
        ? { results: filtered, status: 'ok' }
        : { results: [], status: 'empty' };
    } catch (err) {
      return {
        results: [],
        status: 'error',
        errorMessage: err instanceof Error ? err.message : 'Network error',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
