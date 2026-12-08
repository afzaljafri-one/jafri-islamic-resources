import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { applyMcpRightsGate } from '../mcpRightsGate';
import {
  buildDharmaSourcesSearchArgs,
  BuddhismDharmaSourcesAdapter,
  parseDharmaFetchRecord,
  validateAndNormalizeDharmaResult,
} from '../adapters/buddhismDharmaSourcesAdapter';
import { extractQuranRef, IslamTafsirMcpAdapter } from '../adapters/islamTafsirMcpAdapter';
import {
  HinduismVisvarupaAdapter,
  parseVisvarupaVerseMarkdown,
} from '../adapters/hinduismVisvarupaAdapter';
import {
  filterAndNormalizeSefariaVersions,
  JudaismSefariaAdapter,
} from '../adapters/judaismSefariaAdapter';
import { JainismWikisourceAdapter } from '../adapters/jainismWikisourceAdapter';
import { ZoroastrianismAvestaAdapter } from '../adapters/zoroastrianismAvestaAdapter';
import { McpOrchestratorService } from '../mcpOrchestratorService';
import { createTimeoutAbortSignal } from '../mcpClient';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`PASS | ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL | ${name}:`, err instanceof Error ? err.message : err);
  }
}

async function main() {
  await test('Rights gate permits NC, ND, SA, NPOSL-3.0, QFGPL-1.0 under free platform policy', () => {
    for (const lic of [
      'Public Domain',
      'CC0 1.0',
      'CC BY 4.0',
      'CC BY-NC 4.0',
      'CC BY-NC-SA 4.0',
      'CC BY-NC-ND 3.0',
      'NPOSL-3.0',
      'QFGPL-1.0',
    ]) {
      const res = applyMcpRightsGate({
        id: `id_${lic}`,
        title: 'Test Passage',
        originalText: 'Orig',
        translationText: 'Translated text',
        provenance: {
          tradition: 'buddhism',
          canonicalRef: 'Ref 1',
          originalLanguage: 'Pāli',
          translationTitle: 'Title',
          translator: 'Translator',
          edition: 'Edition',
          licence: lic,
          commercialPermitted: !/nc|nposl|qfgpl/i.test(lic),
          attributionText: 'Attribution',
          canonicalUrl: 'https://example.org',
          provenanceStatus: 'VERIFIED_OPEN',
        },
        isWithheld: false,
      });
      assert.equal(res.isWithheld, false, `Expected ${lic} to be permitted`);
    }
  });

  await test('Rights gate withholds All Rights Reserved, Unknown, and missing attribution', () => {
    for (const lic of ['All Rights Reserved', 'Proprietary', 'Unknown', '']) {
      const res = applyMcpRightsGate({
        id: `bad_${lic}`,
        title: 'Restricted',
        originalText: '',
        translationText: 'Secret text',
        provenance: {
          tradition: 'hinduism',
          canonicalRef: 'bg:2.47',
          originalLanguage: 'Sanskrit',
          translationTitle: 'Title',
          translator: 'Translator',
          edition: 'Edition',
          licence: lic,
          commercialPermitted: false,
          attributionText: 'Attr',
          canonicalUrl: 'https://example.org',
          provenanceStatus: 'VERIFIED_OPEN',
        },
        isWithheld: false,
      });
      assert.equal(res.isWithheld, true, `Expected "${lic}" to be withheld`);
      assert.equal(res.provenance.provenanceStatus, 'WITHHELD');
    }
  });

  await test('Buddhism adapter enforces textStatus=withheld & non-truncation for ND content', () => {
    const args = buildDharmaSourcesSearchArgs('mindfulness', 5);
    assert.deepEqual(args.sources, ['sc', 'cbeta', '84000', 'lh', 'bdrc']);

    const withheldRec = parseDharmaFetchRecord({
      id: 'lh:some-text',
      title: 'Restricted Lotsawa Text',
      url: 'https://www.lotsawahouse.org/some-text',
      metadata: {
        source: 'lh',
        textStatus: 'withheld',
        textStatusReason: 'Reproduced with permission; link only.',
        citation: {
          reference: 'lh:some-text',
          workTitle: 'Restricted Lotsawa Text',
          translator: 'Translator',
          edition: 'Lotsawa House',
          url: 'https://www.lotsawahouse.org/some-text',
          source: 'lh',
        },
      },
    });
    assert.equal(withheldRec.isWithheld, true);
    assert.equal(withheldRec.provenance.provenanceStatus, 'WITHHELD');
    assert.equal(withheldRec.provenance.canonicalUrl, 'https://www.lotsawahouse.org/some-text');

    const longNdText = 'A'.repeat(2200);
    const completeNd = parseDharmaFetchRecord({
      id: '84000:toh21:1.1',
      title: 'Heart Sutra (84000)',
      url: 'https://84000.co/toh21',
      text: longNdText,
      metadata: {
        source: '84000',
        textStatus: 'included',
        citation: {
          reference: 'Toh 21',
          workTitle: 'Heart Sutra',
          translator: '84000 Translators',
          edition: '84000',
          license: { id: 'CC-BY-NC-ND-3.0' },
          url: 'https://84000.co/toh21',
          source: '84000',
        },
      },
    });
    assert.equal(completeNd.isWithheld, false);
    assert.equal(completeNd.translationText.length, 2200, 'ND text must not be truncated');
    assert.equal(completeNd.provenance.noDerivatives, true);

    const pagedNd = parseDharmaFetchRecord({
      id: '84000:toh21:1.1',
      title: 'Paged ND Sutra',
      url: 'https://84000.co/toh21',
      text: 'Partial page 1',
      metadata: {
        source: '84000',
        textStatus: 'included',
        nextId: '84000:toh21:1.2',
        citation: {
          reference: 'Toh 21',
          workTitle: 'Paged ND Sutra',
          translator: '84000 Translators',
          edition: '84000',
          license: { id: 'CC-BY-NC-ND-3.0' },
          url: 'https://84000.co/toh21',
          source: '84000',
        },
      },
    });
    assert.equal(pagedNd.isWithheld, true, 'Paged ND passage must link-only rather than truncate');

    const cbeta = validateAndNormalizeDharmaResult({
      sourceId: 'cbeta',
      canonicalRef: 'cbeta:T08n0251',
      title: 'Heart Sutra',
      translationText: 'Avalokiteshvara...',
      translator: 'CBETA',
      edition: 'Taisho',
      licence: 'CC-BY-NC-SA-4.0',
      canonicalUrl: 'https://www.cbeta.org',
    });
    assert.equal(cbeta.isWithheld, false);
    assert.equal(cbeta.provenance.shareAlike, true);

    const adapter = new BuddhismDharmaSourcesAdapter();
    assert.equal(adapter.getStatus().remoteExecutionBlockedFromBrowser, false);
  });

  await test('Sefaria search-wrapper resolves actual edition licence & withholds unverified/copyrighted hits', async () => {
    const items = filterAndNormalizeSefariaVersions('Genesis 1:1', [
      { versionTitle: 'Copyrighted Edition', license: 'Copyright', text: 'In the beginning' },
      { versionTitle: 'Sefaria NC Edition', license: 'CC-BY-NC', text: 'When God began to create' },
    ]);
    assert.equal(items.length, 1);
    assert.equal(items[0].isWithheld, false);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.includes('search-wrapper')) {
        return new Response(
          JSON.stringify({
            hits: {
              hits: [
                { _id: 'Metsudah Siddur 1 (Metsudah Publications)', highlight: { exact: ['Restricted'] } },
                { _id: 'Genesis 1:1 (JPS 1917)', highlight: { exact: ['Creation'] } },
              ],
            },
          }),
          { status: 200 }
        );
      }
      if (u.includes('Metsudah')) {
        return new Response(
          JSON.stringify({
            ref: 'Metsudah Siddur 1',
            versions: [{ versionTitle: 'Metsudah', license: 'Copyright', text: 'Secret' }],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          ref: 'Genesis 1:1',
          versions: [{ versionTitle: 'JPS 1917', license: 'Public Domain', text: 'In the beginning God created...' }],
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    try {
      const sefAdapter = new JudaismSefariaAdapter();
      const res = await sefAdapter.search('creation', { limit: 2 });
      assert.equal(res.status, 'ok');
      assert.equal(res.results.length, 2);
      assert.equal(res.results[0].isWithheld, true, 'Copyrighted search hit must be withheld');
      assert.equal(res.results[1].isWithheld, false, 'PD search hit must be allowed');
      assert.equal(res.results[1].provenance.licence, 'Public Domain');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await test('Hinduism adapter invokes VedicScriptures fallback when Viśvarūpa fails', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.includes('visvarupa.vercel.app')) {
        return new Response('Timeout', { status: 504 });
      }
      return new Response(
        JSON.stringify({
          chapter: 2,
          verse: 47,
          slok: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन',
          transliteration: 'karmaṇy-evādhikāras te',
          siva: { author: 'Swami Sivananda', et: 'Thy right is to work only, but never with its fruits.' },
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    try {
      const hinduAdapter = new HinduismVisvarupaAdapter();
      const res = await hinduAdapter.search('Gita 2:47');
      assert.equal(res.status, 'ok');
      assert.equal(res.results[0].provenance.licence, 'Public Domain');
      assert.ok(res.results[0].originalText.includes('कर्मण्येवाधिकारस्ते'));
      assert.ok(res.results[0].translationText.includes('Thy right is to work only'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await test('Jainism & Zoroastrianism adapters retrieve full passage extracts (not snippets)', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.includes('list=search')) {
        const title = u.includes('Jaina')
          ? 'Sacred Books of the East/Volume 22/Acharanga Sutra'
          : 'Sacred Books of the East/Volume 31/Yasna';
        return new Response(JSON.stringify({ query: { search: [{ pageid: 101, title }] } }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          query: {
            pages: {
              '101': {
                pageid: 101,
                title: 'Passage',
                extract: 'Full extracted sacred passage text beyond a short search snippet.',
              },
            },
          },
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    try {
      const jain = await new JainismWikisourceAdapter().search('ahimsa');
      assert.equal(jain.status, 'ok');
      assert.ok(jain.results[0].translationText.includes('Full extracted sacred passage text'));

      const zoro = await new ZoroastrianismAvestaAdapter().search('asha');
      assert.equal(zoro.status, 'ok');
      assert.ok(zoro.results[0].translationText.includes('Full extracted sacred passage text'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await test('Islam adapter parses Quran refs and exposes all 17 Tafsir MCP tools', () => {
    assert.deepEqual(extractQuranRef('Quran 2:255'), { surah: 2, ayah: 255 });
    assert.equal(extractQuranRef('999:1'), null);
    const status = new IslamTafsirMcpAdapter().getStatus();
    assert.equal(status.remoteExecutionBlockedFromBrowser, false);
    assert.equal(status.tools?.length, 17);
  });

  await test('Hinduism Viśvarūpa parser rejects Copyright/All Rights Reserved', () => {
    const bad = parseVisvarupaVerseMarkdown(
      'bg:2.47',
      '### Bhagavad Gita 2.47\n> कर्मण्येवाधिकारस्ते\n**English** (Translator, Public domain, All Rights Reserved): Test'
    );
    assert.ok(bad);
    assert.equal(bad.isWithheld, true);
  });

  await test('McpOrchestratorService registers all 8 traditions and respects offlineOnly', async () => {
    const orch = new McpOrchestratorService();
    assert.equal(orch.getAdapterStatuses().length, 8);
    assert.deepEqual(await orch.search('truth', { offlineOnly: true }), []);
  });

  await test('createTimeoutAbortSignal propagates external abort and cleans up', () => {
    const ext = new AbortController();
    const combined = createTimeoutAbortSignal(5000, ext.signal);
    ext.abort(new Error('Cancelled'));
    assert.equal(combined.signal.aborted, true);
    combined.cleanup();
  });

  await test('Hardened Node gateway rejects unknown Origin (403), oversized body (413), and rate limit (429)', async () => {
    const gw = spawn('node', ['services/mcp-gateway/server.mjs'], {
      env: { ...process.env, PORT: '8798', RATE_MAX_REQUESTS: '3' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await new Promise((r) => setTimeout(r, 700));

    try {
      const badOrigin = await fetch('http://127.0.0.1:8798/health', {
        headers: { Origin: 'https://evil.example.com' },
      });
      assert.equal(badOrigin.status, 403);
      assert.equal(badOrigin.headers.get('access-control-allow-origin'), null);

      const bigBody = await fetch('http://127.0.0.1:8798/dharma/mcp', {
        method: 'POST',
        headers: { Origin: 'https://afzaljafri-one.github.io', 'Content-Type': 'application/json' },
        body: 'x'.repeat(70 * 1024),
      });
      assert.equal(bigBody.status, 413);

      // Next requests hit rate limit (limit=3)
      await fetch('http://127.0.0.1:8798/health', { headers: { Origin: 'https://afzaljafri-one.github.io' } });
      await fetch('http://127.0.0.1:8798/health', { headers: { Origin: 'https://afzaljafri-one.github.io' } });
      const rl = await fetch('http://127.0.0.1:8798/health', { headers: { Origin: 'https://afzaljafri-one.github.io' } });
      assert.equal(rl.status, 429);
    } finally {
      gw.kill('SIGTERM');
    }
  });

  console.log(`\nUNIT_SUMMARY: ${passed}/${passed + failed} passed`);
  if (failed > 0) process.exitCode = 1;
}

main();
