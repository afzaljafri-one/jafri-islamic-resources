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
  const enMatch = /\*\*English\*\*\s*\(([^)]+)\):\s*(.+)$/.exec(enLine);
  const translatorMeta = enMatch ? enMatch[1].trim() : 'Swami Swarupananda (Public domain, 1909)';
  const translationText = enMatch ? enMatch[2].trim() : '';

  const hasPdSignal = /public domain/i.test(translatorMeta) || /public domain/i.test(md);
  const licence = hasPdSignal ? 'Public Domain' : 'CC BY 4.0';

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
      translationTitle: `${title} (${translatorMeta})`,
      translator: translatorMeta,
      edition: 'Viśvarūpa Knowledge Graph',
      licence,
      commercialPermitted: true,
      attributionText: `Viśvarūpa (CC BY 4.0) • ${translatorMeta}`,
      canonicalUrl,
      provenanceStatus: 'VERIFIED_OPEN',
    },
    isWithheld: false,
    rawSourceId: 'visvarupa',
  });
}

export function parseVisvarupaSearchMarkdown(md: string): McpAdapterResult[] {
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
          licence: 'CC BY 4.0',
          commercialPermitted: true,
          attributionText: 'Viśvarūpa (https://visvarupa.vercel.app) · graph data CC BY 4.0',
          canonicalUrl: url,
          provenanceStatus: 'VERIFIED_OPEN',
        },
        isWithheld: false,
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
      if (!rpc.ok) {
        return { results: [], status: 'error', errorMessage: rpc.error };
      }
      const text = (rpc.data?.content || []).map((c) => c.text || '').join('\n');
      if (rpc.data?.isError) {
        return { results: [], status: 'empty' };
      }
      const parsed = parseVisvarupaVerseMarkdown(locus, text);
      return parsed
        ? { results: [parsed], status: 'ok' }
        : { results: [], status: 'empty' };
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
