// ==============================================================================
// Phase 5B — MCP Orchestration Service
// Coordinates Hinduism (Viśvarūpa), Buddhism (Dharma Sources sc-only), and
// Christianity (PD Bible: KJV, WEB, ASV, BBE). Non-blocking & rights-gated.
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
import { applyMcpRightsGate } from './mcpRightsGate';

function mapLicenceIdentifier(lic: string): ControlledLicenceIdentifier {
  const norm = lic.trim().toLowerCase();
  if (norm === 'public domain') return 'Public Domain';
  if (norm === 'cc0' || norm === 'cc0 1.0') return 'CC0 1.0';
  if (norm === 'cc by 3.0' || norm === 'cc-by-3.0') return 'CC BY 3.0';
  if (norm === 'cc by 4.0' || norm === 'cc-by-4.0') return 'CC BY 4.0';
  if (norm === 'cc by-sa 4.0' || norm === 'cc-by-sa') return 'CC BY-SA 4.0';
  if (norm === 'unlicense') return 'Public Domain';
  return 'Unknown';
}

function getLanguageCode(tradition: McpApprovedTradition): string {
  if (tradition === 'hinduism') return 'sa';
  if (tradition === 'buddhism') return 'pi';
  if (tradition === 'judaism') return 'he';
  if (tradition === 'islam') return 'ar';
  return 'en';
}

export function toUniversalSearchResult(item: McpAdapterResult): UniversalSearchResult {
  const gated = applyMcpRightsGate(item);
  const tradition = gated.provenance.tradition as McpApprovedTradition;
  const licenceId = mapLicenceIdentifier(gated.provenance.licence);
  const rightsStatus = gated.isWithheld ? 'PERMISSION_REQUIRED' : 'VERIFIED';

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
    provenanceNotes: `${gated.provenance.edition} · Licence: ${gated.provenance.licence} · Status: ${gated.provenance.provenanceStatus}`,
    primaryTranslationRights: {
      componentName: 'External MCP Translation',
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
      new ChristianityPdBibleAdapter(),
      new JudaismSefariaAdapter(),
      new IslamTafsirMcpAdapter(),
    ];
  }

  public getAdapterStatuses(): McpAdapterStatus[] {
    return this.adapters.map((a) => a.getStatus());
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
