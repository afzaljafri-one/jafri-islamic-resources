// ==============================================================================
// Phase 5B / Free Platform Policy — Source-Level Rights Gate for External MCP Results
// Policy: Platform is 100% FREE. Non-commercial (NC), Share-Alike (SA),
// No-Derivatives (ND, verbatim display), NPOSL-3.0, and QFGPL-1.0 are PERMITTED
// with mandatory attribution and provenance preservation.
// Strictly withholds missing, unknown, proprietary, or all-rights-reserved text.
// ==============================================================================

import { McpAdapterResult, McpProvenanceEnvelope } from '../../types/mcp';

const APPROVED_FREE_PLATFORM_LICENCES = new Set([
  'public domain',
  'cc0',
  'cc0 1.0',
  'unlicense',
  'mit',
  'cc by 3.0',
  'cc-by-3.0',
  'cc by 4.0',
  'cc-by-4.0',
  'cc-by',
  'cc by',
  'cc by-sa 3.0',
  'cc-by-sa-3.0',
  'cc by-sa 4.0',
  'cc-by-sa-4.0',
  'cc-by-sa',
  'cc by-sa',
  'cc by-nc 3.0',
  'cc-by-nc-3.0',
  'cc by-nc 4.0',
  'cc-by-nc-4.0',
  'cc-by-nc',
  'cc by-nc',
  'cc by-nc-sa 3.0',
  'cc-by-nc-sa-3.0',
  'cc by-nc-sa 4.0',
  'cc-by-nc-sa-4.0',
  'cc-by-nc-sa',
  'cc by-nc-sa',
  'cc by-nc-nd 3.0',
  'cc-by-nc-nd-3.0',
  'cc by-nc-nd 4.0',
  'cc-by-nc-nd-4.0',
  'cc-by-nc-nd',
  'cc by-nc-nd',
  'cc by-nd 4.0',
  'cc-by-nd-4.0',
  'nposl-3.0',
  'qfgpl-1.0',
]);

const HARD_RESTRICTED_PATTERNS: RegExp[] = [
  /all rights reserved/i,
  /proprietary/i,
  /permission_required/i,
  /^unknown$/i,
  /^unspecified$/i,
  /^copyright$/i,
];

export interface RightsGateDecision {
  allowed: boolean;
  reason?: string;
}

export function isNonCommercialLicence(lic: string): boolean {
  return /\bnc\b|non-commercial|nposl|qfgpl/i.test(lic);
}

export function isNoDerivativesLicence(lic: string): boolean {
  return /\bnd\b|no-derivatives/i.test(lic);
}

export function isShareAlikeLicence(lic: string): boolean {
  return /\bsa\b|share-alike/i.test(lic);
}

export function evaluateMcpProvenance(provenance: McpProvenanceEnvelope): RightsGateDecision {
  if (!provenance.canonicalRef || !provenance.canonicalRef.trim()) {
    return { allowed: false, reason: 'Missing canonical reference' };
  }
  if (!provenance.attributionText || !provenance.attributionText.trim()) {
    return { allowed: false, reason: 'Missing required attribution metadata' };
  }

  const lic = (provenance.licence || '').trim();
  if (!lic) {
    return { allowed: false, reason: 'Missing explicit data licence' };
  }

  for (const pattern of HARD_RESTRICTED_PATTERNS) {
    if (pattern.test(lic)) {
      return { allowed: false, reason: `Restricted or unverified licence: ${lic}` };
    }
  }

  if (!APPROVED_FREE_PLATFORM_LICENCES.has(lic.toLowerCase())) {
    return { allowed: false, reason: `Licence not in verified free-platform allowlist: ${lic}` };
  }

  if (provenance.provenanceStatus !== 'VERIFIED_OPEN') {
    return { allowed: false, reason: `Provenance status is ${provenance.provenanceStatus}` };
  }

  return { allowed: true };
}

export function applyMcpRightsGate(item: McpAdapterResult): McpAdapterResult {
  const decision = evaluateMcpProvenance(item.provenance);
  const lic = (item.provenance.licence || '').trim();
  if (decision.allowed) {
    return {
      ...item,
      isWithheld: false,
      withheldReason: undefined,
      provenance: {
        ...item.provenance,
        nonCommercialOnly: item.provenance.nonCommercialOnly ?? isNonCommercialLicence(lic),
        noDerivatives: item.provenance.noDerivatives ?? isNoDerivativesLicence(lic),
        shareAlike: item.provenance.shareAlike ?? isShareAlikeLicence(lic),
        commercialPermitted: !isNonCommercialLicence(lic),
      },
    };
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
