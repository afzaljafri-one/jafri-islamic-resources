// ==============================================================================
// Phase 5B / Complete Religious MCP — Core Adapter Types & Provenance Contracts
// Jafri Sacred Library — Isolated External Knowledge Connectors
// ==============================================================================

import { ReligionId } from './religion';

export type McpApprovedTradition =
  | 'hinduism'
  | 'buddhism'
  | 'christianity'
  | 'judaism'
  | 'islam'
  | 'sikhism'
  | 'jainism'
  | 'zoroastrianism';

export type SearchTraditionId = ReligionId | 'zoroastrianism';

export type McpProvenanceStatus =
  | 'VERIFIED_OPEN'
  | 'PERMISSION_REQUIRED'
  | 'UNKNOWN'
  | 'WITHHELD';

export interface McpProvenanceEnvelope {
  tradition: SearchTraditionId;
  canonicalRef: string;
  originalLanguage: string;
  translationTitle: string;
  translator: string;
  edition: string;
  licence: string;
  commercialPermitted: boolean;
  nonCommercialOnly?: boolean;
  noDerivatives?: boolean;
  shareAlike?: boolean;
  attributionText: string;
  canonicalUrl: string;
  provenanceStatus: McpProvenanceStatus;
}

export interface McpAdapterResult {
  id: string;
  title: string;
  originalText: string;
  transliterationText?: string;
  translationText: string;
  provenance: McpProvenanceEnvelope;
  isWithheld: boolean;
  withheldReason?: string;
  rawSourceId?: string;
}

export interface McpAdapterStatus {
  tradition: McpApprovedTradition;
  providerName: string;
  transport: 'streamable_http' | 'rest_public_domain' | 'rest_open_api' | 'hybrid_mcp_rest';
  endpoint: string;
  remoteExecutionBlockedFromBrowser: boolean;
  blockedReason?: string;
  tools?: string[];
  collections?: string[];
}

export interface McpSearchOptions {
  limit?: number;
  translationId?: string;
  signal?: AbortSignal;
}

export interface McpAdapterResponse {
  results: McpAdapterResult[];
  status: 'ok' | 'empty' | 'blocked_or_unavailable' | 'error';
  errorMessage?: string;
}

export interface IMcpTraditionAdapter {
  readonly tradition: McpApprovedTradition;
  getStatus(): McpAdapterStatus;
  search(query: string, options?: McpSearchOptions): Promise<McpAdapterResponse>;
}
