// ==============================================================================
// Phase 5B — Hinduism Viśvarūpa MCP Adapter
// Remote Streamable HTTP MCP: https://visvarupa.vercel.app/api/mcp (CORS verified)
// Graph data licence: CC BY 4.0; PD translations (Swarupananda 1909, etc.)
// ==============================================================================

import {
  IMcpTraditionAdapter,
  McpAdapterResponse,
  McpAdapterResult,
  McpAdapterStatus,
  McpSearchOptions,
} from '../../../types/mcp';
import { McpHttpClient } from '../mcpClient';
import { applyMcpRightsGate } from '../mcpRightsGate';

const VISVARUPA_MCP_URL = 'https://visvarupa.vercel.app/api/mcp';
const VEDICSCRIPTURES_API_BASE = 'https://vedicscriptures.github.io/slok';

function extractLocusFromQuery(query: string): string | null {
  const trimmed = query.trim();
  if (/^(bg|ys|ag|dm|ks|mbh|vr|up):[0-9.]+$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  const gitaMatch = /^(?:bhagavad\s*)?gita\s+(\d+)[:.](\d+)$/i.exec(trimmed);
  if (gitaMatch) {
    return `bg:${gitaMatch[1]}.${gitaMatch[2]}`;
  }
  return null;
}

export async function fetchVedicScripturesGitaFallback(
  ch: string,
  verse: string,
  externalSignal?: AbortSignal
): Promise<McpAdapterResult | null> {
  const url = `${VEDICSCRIPTURES_API_BASE}/${encodeURIComponent(ch)}/${encodeURIComponent(verse)}/`;
  const resp = await fetch(url, { signal: externalSignal });
  if (!resp.ok) return null;

  const data = (await resp.json()) as {
    chapter?: number;
    verse?: number;
    slok?: string;
    transliteration?: string;
    siva?: { author?: string; et?: string };
    gambir?: { author?: string; et?: string };
    adi?: { author?: string; et?: string };
  };

  const enText = (data.siva?.et || data.gambir?.et || data.adi?.et || '').trim();
  const slok = (data.slok || '').trim();
  if (!slok && !enText) return null;

  const translator = data.siva?.et
    ? data.siva.author || 'Swami Sivananda'
    : data.gambir?.et
      ? data.gambir.author || 'Swami Gambirananda'
      : data.adi?.author || 'Swami Adidevananda';

  return applyMcpRightsGate({
    id: `mcp_hinduism_vedicscriptures_bg_${ch}_${verse}`,
    title: `Bhagavad Gita ${ch}:${verse}`,
    originalText: slok,
    transliterationText: (data.transliteration || '').trim() || undefined,
    translationText: enText || slok,
    provenance: {
      tradition: 'hinduism',
      canonicalRef: `bg:${ch}.${verse}`,
      originalLanguage: 'Sanskrit',
      translationTitle: `Bhagavad Gita ${ch}:${verse} (${translator})`,
      translator,
      edition: 'VedicScriptures Bhagavad Gita API',
      licence: 'Public Domain',
      commercialPermitted: true,
      attributionText: `VedicScriptures (https://vedicscriptures.github.io) · ${translator} (Public Domain)`,
      canonicalUrl: url,
      provenanceStatus: 'VERIFIED_OPEN',
    },
    isWithheld: false,
    rawSourceId: 'vedicscriptures',
  });
}

export function parseVisvarupaVerseMarkdown(locus: string, md: string): McpAdapterResult | null {
  if (!md || /does not exist/i.test(md) || /no chapter/i.test(md)) {
    return null;
  }

  const lines = md.split(/\r?\n/);
  const titleLine = lines.find((l) => l.startsWith('### ')) || `### ${locus}`;
  const title = titleLine.replace(/^###\s+/, '').replace(/\s*·\s*\[.*?\]\(.*?\)/, '').trim();
  const urlMatch = /\[[^\]]+\]\((https:\/\/visvarupa\.vercel\.app[^)]+)\)/.exec(titleLine);
  const canonicalUrl = urlMatch ? urlMatch[1] : `https://visvarupa.vercel.app/explore`;

  const quotes = lines.filter((l) => l.startsWith('> ')).map((l) => l.slice(2).trim());
  const originalText = quotes[0] || '';
  const transliterationText = quotes[1] ? quotes[1].replace(/^\*|\*$/g, '') : undefined;

  const enLine = lines.find((l) => l.startsWith('**English**')) || '';
  const enMatch = /\*\*English\*\*\s*\((.+)\):\s*(.+)$/.exec(enLine);
  const translatorMeta = enMatch ? enMatch[1].trim() : '';
  const translationText = enMatch ? enMatch[2].trim() : '';

  let verifiedLicence: string = 'Unknown';
  let isVerifiedOpen = false;
  const hasHardRestrictiveTerms =
    /\bcopyright\b|all rights reserved|proprietary/i.test(translatorMeta);
  if (translatorMeta && !hasHardRestrictiveTerms) {
    if (/\bpublic\s+domain\b/i.test(translatorMeta)) {
      verifiedLicence = 'Public Domain';
      isVerifiedOpen = true;
    } else if (/\bcc0\b/i.test(translatorMeta)) {
      verifiedLicence = 'CC0';
      isVerifiedOpen = true;
    } else if (/\bcc\s*by-nc-nd(?:-|\s+)4\.0\b/i.test(translatorMeta)) {
      verifiedLicence = 'CC BY-NC-ND 4.0';
      isVerifiedOpen = true;
    } else if (/\bcc\s*by-nc-sa(?:-|\s+)4\.0\b/i.test(translatorMeta)) {
      verifiedLicence = 'CC BY-NC-SA 4.0';
      isVerifiedOpen = true;
    } else if (/\bcc\s*by-nc(?:-|\s+)4\.0\b/i.test(translatorMeta)) {
      verifiedLicence = 'CC BY-NC 4.0';
      isVerifiedOpen = true;
    } else if (/\bcc\s*by(?:-|\s+)4\.0\b/i.test(translatorMeta)) {
      verifiedLicence = 'CC BY 4.0';
      isVerifiedOpen = true;
    }
  }
  const commercialPermitted = isVerifiedOpen && !/\bnc\b|non-commercial/i.test(verifiedLicence);

  return applyMcpRightsGate({
    id: `mcp_hinduism_visvarupa_${locus.replace(/[^a-z0-9_]/gi, '_')}`,
    title: title || `Viśvarūpa (${locus})`,
    originalText,
    transliterationText,
    translationText: translationText || title,
    provenance: {
      tradition: 'hinduism',
      canonicalRef: locus,
      originalLanguage: 'Sanskrit',
      translationTitle: translatorMeta ? `${title} (${translatorMeta})` : title,
      translator: translatorMeta || 'Unspecified',
      edition: 'Viśvarūpa Knowledge Graph',
      licence: verifiedLicence,
      commercialPermitted,
      attributionText: translatorMeta
        ? `Viśvarūpa (CC BY 4.0) • ${translatorMeta}`
        : 'Viśvarūpa Knowledge Graph',
      canonicalUrl,
      provenanceStatus: isVerifiedOpen ? 'VERIFIED_OPEN' : 'WITHHELD',
    },
    isWithheld: !isVerifiedOpen,
    rawSourceId: 'visvarupa',
  });
}

export function parseVisvarupaSearchMarkdown(md: string): McpAdapterResult[] {
  const hasExplicitGraphCcBy = /graph\s+data\s+CC\s+BY\s+4\.0/i.test(md);
  const results: McpAdapterResult[] = [];
  const itemRegex = /^\d+\.\s+\[\*\*([^\]]+)\*\*\]\((https:\/\/[^)]+)\)\s+—\s+(.+?)\s+·\s+id\s+`([^`]+)`/gm;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(md)) !== null) {
    const [, label, url, summary, id] = match;
    results.push(
      applyMcpRightsGate({
        id: `mcp_hinduism_visvarupa_${id.replace(/[^a-z0-9_]/gi, '_')}`,
        title: `${label} — Viśvarūpa Knowledge Graph`,
        originalText: '',
        translationText: summary.trim(),
        provenance: {
          tradition: 'hinduism',
          canonicalRef: id,
          originalLanguage: 'Sanskrit',
          translationTitle: `${label} (Viśvarūpa Cross-Text Hub)`,
          translator: 'Viśvarūpa Graph Contributors',
          edition: 'Viśvarūpa Knowledge Graph',
          licence: hasExplicitGraphCcBy ? 'CC BY 4.0' : 'Unknown',
          commercialPermitted: hasExplicitGraphCcBy,
          attributionText: 'Viśvarūpa (https://visvarupa.vercel.app) · graph data CC BY 4.0',
          canonicalUrl: url,
          provenanceStatus: hasExplicitGraphCcBy ? 'VERIFIED_OPEN' : 'WITHHELD',
        },
        isWithheld: !hasExplicitGraphCcBy,
        rawSourceId: 'visvarupa',
      })
    );
  }
  return results;
}

export class HinduismVisvarupaAdapter implements IMcpTraditionAdapter {
  public readonly tradition = 'hinduism' as const;
  private readonly client = new McpHttpClient(VISVARUPA_MCP_URL, 5000);

  public getStatus(): McpAdapterStatus {
    return {
      tradition: this.tradition,
      providerName: 'Viśvarūpa MCP',
      transport: 'streamable_http',
      endpoint: VISVARUPA_MCP_URL,
      remoteExecutionBlockedFromBrowser: false,
    };
  }

  public async search(query: string, options: McpSearchOptions = {}): Promise<McpAdapterResponse> {
    const locus = extractLocusFromQuery(query);
    if (locus) {
      const rpc = await this.client.callTool('get_verse', { locus }, options.signal);
      if (rpc.ok && !rpc.data?.isError) {
        const text = (rpc.data?.content || []).map((c) => c.text || '').join('\n');
        const parsed = parseVisvarupaVerseMarkdown(locus, text);
        if (parsed) {
          return { results: [parsed], status: 'ok' };
        }
      }

      const bgMatch = /^bg:(\d+)\.(\d+)$/.exec(locus);
      if (bgMatch) {
        try {
          const fallback = await fetchVedicScripturesGitaFallback(bgMatch[1], bgMatch[2], options.signal);
          if (fallback) {
            return { results: [fallback], status: 'ok' };
          }
        } catch {
          // Fall through to original error/empty status
        }
      }

      if (!rpc.ok) {
        return { results: [], status: 'error', errorMessage: rpc.error };
      }
      return { results: [], status: 'empty' };
    }

    const rpc = await this.client.callTool(
      'search_canon',
      { query, limit: options.limit ?? 3 },
      options.signal
    );
    if (!rpc.ok) {
      return { results: [], status: 'error', errorMessage: rpc.error };
    }
    if (rpc.data?.isError) {
      return { results: [], status: 'empty' };
    }
    const text = (rpc.data?.content || []).map((c) => c.text || '').join('\n');
    const items = parseVisvarupaSearchMarkdown(text);
    return items.length > 0 ? { results: items, status: 'ok' } : { results: [], status: 'empty' };
  }
}
