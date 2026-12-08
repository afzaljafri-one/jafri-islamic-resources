// ==============================================================================
// Phase 5B / Complete Religious MCP Orchestration Service
// Coordinates all 8 World Traditions with non-blocking async enrichment,
// free-platform rights gating, and complete attribution/provenance preservation.
// ==============================================================================

import {
  IMcpTraditionAdapter,
  McpAdapterResult,
  McpAdapterStatus,
  McpApprovedTradition,
  McpSearchOptions,
} from '../../types/mcp';
import { ControlledLicenceIdentifier } from '../../types/coverage';
import { SearchFilterOptions, UniversalSearchResult } from '../../types/search';
import { HinduismVisvarupaAdapter } from './adapters/hinduismVisvarupaAdapter';
import { BuddhismDharmaSourcesAdapter } from './adapters/buddhismDharmaSourcesAdapter';
import { ChristianityPdBibleAdapter } from './adapters/christianityPdBibleAdapter';
import { JudaismSefariaAdapter } from './adapters/judaismSefariaAdapter';
import { IslamTafsirMcpAdapter } from './adapters/islamTafsirMcpAdapter';
import { SikhismBaniDbAdapter } from './adapters/sikhismBaniDbAdapter';
import { JainismWikisourceAdapter } from './adapters/jainismWikisourceAdapter';
import { ZoroastrianismAvestaAdapter } from './adapters/zoroastrianismAvestaAdapter';
import { applyMcpRightsGate } from './mcpRightsGate';
import { RELIGIOUS_SOURCE_REGISTRY, ReligiousSourceEntry } from './religiousSourceRegistry';

function mapLicenceIdentifier(lic: string): ControlledLicenceIdentifier {
  const norm = lic.trim().toLowerCase();
  if (norm === 'public domain' || norm === 'unlicense') return 'Public Domain';
  if (norm === 'cc0' || norm === 'cc0 1.0') return 'CC0 1.0';
  if (norm === 'cc by 3.0' || norm === 'cc-by-3.0') return 'CC BY 3.0';
  if (norm === 'cc by 4.0' || norm === 'cc-by-4.0' || norm === 'cc by' || norm === 'cc-by') return 'CC BY 4.0';
  if (norm.includes('by-sa')) return 'CC BY-SA 4.0';
  if (norm.includes('by-nc')) return 'CC BY-NC 4.0';
  if (norm === 'nposl-3.0' || norm === 'qfgpl-1.0' || norm === 'mit') return 'Custom Terms';
  return 'Unknown';
}

function getLanguageCode(tradition: McpApprovedTradition): string {
  switch (tradition) {
    case 'hinduism':
      return 'sa';
    case 'buddhism':
      return 'pi';
    case 'judaism':
      return 'he';
    case 'islam':
      return 'ar';
    case 'sikhism':
      return 'pa';
    case 'jainism':
      return 'pra';
    case 'zoroastrianism':
      return 'ae';
    default:
      return 'en';
  }
}

export function toUniversalSearchResult(item: McpAdapterResult): UniversalSearchResult {
  const gated = applyMcpRightsGate(item);
  const tradition = gated.provenance.tradition as McpApprovedTradition;
  const licenceId = mapLicenceIdentifier(gated.provenance.licence);
  const rightsStatus = gated.isWithheld ? 'PERMISSION_REQUIRED' : 'VERIFIED';
  const policyFlags = [
    gated.provenance.nonCommercialOnly ? 'Non-Commercial' : null,
    gated.provenance.noDerivatives ? 'No-Derivatives (Verbatim)' : null,
    gated.provenance.shareAlike ? 'Share-Alike' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    id: gated.id,
    religion: gated.provenance.tradition,
    collectionId: `mcp_${gated.rawSourceId || tradition}`,
    collectionTitle: gated.provenance.edition,
    displayCoordinates: gated.provenance.canonicalRef,
    displayTitle: gated.title,
    originalText: gated.originalText,
    transliterationText: gated.transliterationText,
    translationText: gated.translationText,
    languageCode: getLanguageCode(tradition),
    sourceAttribution: gated.provenance.attributionText,
    matchType: 'word_match',
    isOfflineAvailable: false,
    score: gated.isWithheld ? 40 : 82,
    availabilityStatus: gated.isWithheld ? 'PARTIAL' : 'API_DEPENDENT',
    sourceReferenceUrl: gated.provenance.canonicalUrl,
    exactLicenceIdentifier: licenceId,
    rightsStatus,
    provenanceNotes: [
      gated.provenance.edition,
      `Licence: ${gated.provenance.licence}`,
      policyFlags || null,
      `Status: ${gated.provenance.provenanceStatus}`,
    ]
      .filter(Boolean)
      .join(' · '),
    primaryTranslationRights: {
      componentName: 'External MCP / Open API Translation',
      rightsStatus,
      exactLicenceIdentifier: licenceId,
      rightsHolderOrPublisher: gated.provenance.translator,
      translatorOrSource: gated.provenance.translator,
      isAvailable: !gated.isWithheld,
      withheldNotice: gated.withheldReason,
    },
  };
}

export class McpOrchestratorService {
  private readonly adapters: IMcpTraditionAdapter[];

  constructor(adapters?: IMcpTraditionAdapter[]) {
    this.adapters = adapters ?? [
      new HinduismVisvarupaAdapter(),
      new BuddhismDharmaSourcesAdapter(),
      new IslamTafsirMcpAdapter(),
      new ChristianityPdBibleAdapter(),
      new JudaismSefariaAdapter(),
      new SikhismBaniDbAdapter(),
      new JainismWikisourceAdapter(),
      new ZoroastrianismAvestaAdapter(),
    ];
  }

  public getAdapterStatuses(): McpAdapterStatus[] {
    return this.adapters.map((a) => a.getStatus());
  }

  public getSourceRegistry(): ReligiousSourceEntry[] {
    return RELIGIOUS_SOURCE_REGISTRY;
  }

  public async search(
    query: string,
    filter: SearchFilterOptions = {},
    options: McpSearchOptions = {}
  ): Promise<UniversalSearchResult[]> {
    const trimmed = (query || '').trim();
    if (!trimmed) return [];
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];

    const targetAdapters = this.adapters.filter((adapter) => {
      if (filter.offlineOnly) return false;
      if (typeof window !== 'undefined' && adapter.getStatus().remoteExecutionBlockedFromBrowser) {
        return false;
      }
      if (filter.religion && filter.religion !== 'all' && filter.religion !== adapter.tradition) {
        return false;
      }
      return true;
    });

    if (targetAdapters.length === 0) return [];

    const settled = await Promise.allSettled(
      targetAdapters.map((adapter) => adapter.search(trimmed, options))
    );

    const out: UniversalSearchResult[] = [];
    for (const entry of settled) {
      if (entry.status !== 'fulfilled') continue;
      for (const item of entry.value.results) {
        out.push(toUniversalSearchResult(item));
      }
    }
    return out;
  }
}

export const mcpOrchestratorService = new McpOrchestratorService();
