// ==============================================================================
// Phase 5B — Core MCP Adapter Types & Provenance Contracts
// Jafri Sacred Library — Isolated External Knowledge Connectors
// ==============================================================================

import { ReligionId } from './religion';

export type McpApprovedTradition =
  | 'hinduism'
  | 'buddhism'
  | 'christianity'
  | 'judaism'
  | 'islam';

export type McpProvenanceStatus =
  | 'VERIFIED_OPEN'
  | 'PERMISSION_REQUIRED'
  | 'UNKNOWN'
  | 'WITHHELD';

export interface McpProvenanceEnvelope {
  tradition: ReligionId;
  canonicalRef: string;
  originalLanguage: string;
  translationTitle: string;
  translator: string;
  edition: string;
  licence: string;
  commercialPermitted: boolean;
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
  transport: 'streamable_http' | 'rest_public_domain';
  endpoint: string;
  remoteExecutionBlockedFromBrowser: boolean;
  blockedReason?: string;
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
