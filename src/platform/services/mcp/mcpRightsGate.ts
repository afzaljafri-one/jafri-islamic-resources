// ==============================================================================
// Phase 5B — Source-Level Rights Gate for External MCP Results
// Never infers data rights from software licence; withholds NC/ND/UNKNOWN.
// ==============================================================================

import { McpAdapterResult, McpProvenanceEnvelope } from '../../types/mcp';

const APPROVED_COMMERCIAL_LICENCES = new Set([
  'public domain',
  'cc0',
  'cc0 1.0',
  'cc by 3.0',
  'cc-by-3.0',
  'cc by 4.0',
  'cc-by-4.0',
  'cc-by',
  'cc by',
  'cc by-sa 4.0',
  'cc-by-sa',
  'unlicense',
]);

const RESTRICTED_LICENCE_PATTERNS: RegExp[] = [
  /\bnc\b/i,
  /non-commercial/i,
  /\bnd\b/i,
  /no-derivatives/i,
  /qfgpl/i,
  /nposl/i,
  /agpl/i,
  /all rights reserved/i,
  /proprietary/i,
  /permission_required/i,
  /^unknown$/i,
];

export interface RightsGateDecision {
  allowed: boolean;
  reason?: string;
}

export function evaluateMcpProvenance(provenance: McpProvenanceEnvelope): RightsGateDecision {
  if (!provenance.canonicalRef || !provenance.canonicalRef.trim()) {
    return { allowed: false, reason: 'Missing canonical reference' };
  }
  if (!provenance.attributionText || !provenance.attributionText.trim()) {
    return { allowed: false, reason: 'Missing required attribution metadata' };
  }
  if (!provenance.commercialPermitted) {
    return { allowed: false, reason: `Commercial use not permitted (${provenance.licence || 'unspecified'})` };
  }

  const lic = (provenance.licence || '').trim();
  if (!lic) {
    return { allowed: false, reason: 'Missing explicit data licence' };
  }

  for (const pattern of RESTRICTED_LICENCE_PATTERNS) {
    if (pattern.test(lic)) {
      return { allowed: false, reason: `Restricted or unapproved licence: ${lic}` };
    }
  }

  if (!APPROVED_COMMERCIAL_LICENCES.has(lic.toLowerCase())) {
    return { allowed: false, reason: `Licence not in commercial allowlist: ${lic}` };
  }

  if (provenance.provenanceStatus !== 'VERIFIED_OPEN') {
    return { allowed: false, reason: `Provenance status is ${provenance.provenanceStatus}` };
  }

  return { allowed: true };
}

export function applyMcpRightsGate(item: McpAdapterResult): McpAdapterResult {
  const decision = evaluateMcpProvenance(item.provenance);
  if (decision.allowed) {
    return { ...item, isWithheld: false, withheldReason: undefined };
  }

  return {
    ...item,
    translationText: `[External passage withheld: ${decision.reason}]`,
    isWithheld: true,
    withheldReason: decision.reason,
    provenance: {
      ...item.provenance,
      commercialPermitted: false,
      provenanceStatus: 'WITHHELD',
    },
  };
}
