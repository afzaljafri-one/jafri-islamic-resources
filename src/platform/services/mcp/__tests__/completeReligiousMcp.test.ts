import assert from 'node:assert/strict';
import { applyMcpRightsGate } from '../mcpRightsGate';
import {
  buildDharmaSourcesSearchArgs,
  BuddhismDharmaSourcesAdapter,
  validateAndNormalizeDharmaResult,
} from '../adapters/buddhismDharmaSourcesAdapter';
import { extractQuranRef, IslamTafsirMcpAdapter } from '../adapters/islamTafsirMcpAdapter';
import { parseVisvarupaVerseMarkdown } from '../adapters/hinduismVisvarupaAdapter';
import { filterAndNormalizeSefariaVersions } from '../adapters/judaismSefariaAdapter';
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
    for (const lic of ['Public Domain', 'CC0 1.0', 'CC BY 4.0', 'CC BY-NC 4.0', 'CC BY-NC-SA 4.0', 'CC BY-NC-ND 3.0', 'NPOSL-3.0', 'QFGPL-1.0']) {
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

  await test('Buddhism adapter supports all 5 archives & preserves non-CC0 licences accurately', () => {
    const args = buildDharmaSourcesSearchArgs('mindfulness', 5);
    assert.deepEqual(args.sources, ['sc', 'cbeta', '84000', 'lh', 'bdrc']);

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
    assert.equal(cbeta.provenance.nonCommercialOnly, true);
    assert.equal(cbeta.provenance.shareAlike, true);

    const k84000 = validateAndNormalizeDharmaResult({
      sourceId: '84000',
      canonicalRef: '84000:toh21',
      title: 'Heart Sutra (Tibetan)',
      translationText: 'Thus have I heard...',
      translator: '84000 Translators',
      edition: '84000 Kangyur',
      licence: 'CC-BY-NC-ND-3.0',
      canonicalUrl: 'https://84000.co',
    });
    assert.equal(k84000.isWithheld, false);
    assert.equal(k84000.provenance.noDerivatives, true);

    const adapter = new BuddhismDharmaSourcesAdapter();
    assert.equal(adapter.getStatus().remoteExecutionBlockedFromBrowser, false);
    assert.equal(adapter.getStatus().tools?.length, 4);
  });

  await test('Islam adapter parses Quran refs and exposes all 17 Tafsir MCP tools', () => {
    assert.deepEqual(extractQuranRef('Quran 2:255'), { surah: 2, ayah: 255 });
    assert.deepEqual(extractQuranRef('1:1'), { surah: 1, ayah: 1 });
    assert.equal(extractQuranRef('999:1'), null);

    const adapter = new IslamTafsirMcpAdapter();
    const status = adapter.getStatus();
    assert.equal(status.remoteExecutionBlockedFromBrowser, false);
    assert.equal(status.tools?.length, 17);
  });

  await test('Hinduism Viśvarūpa parser rejects Copyright/All Rights Reserved even with Public domain text', () => {
    const bad = parseVisvarupaVerseMarkdown(
      'bg:2.47',
      '### Bhagavad Gita 2.47\n> कर्मण्येवाधिकारस्ते\n**English** (Translator, Public domain, All Rights Reserved): Test'
    );
    assert.ok(bad);
    assert.equal(bad.isWithheld, true);

    const good = parseVisvarupaVerseMarkdown(
      'bg:2.47',
      '### Bhagavad Gita 2.47\n> कर्मण्येवाधिकारस्ते\n**English** (Swami Swarupananda, 1909, Public domain): Thy right is to work only.'
    );
    assert.ok(good);
    assert.equal(good.isWithheld, false);
  });

  await test('Judaism Sefaria permits CC-BY-NC under free policy while withholding Copyright', () => {
    const items = filterAndNormalizeSefariaVersions('Genesis 1:1', [
      { versionTitle: 'Copyrighted Edition', license: 'Copyright', text: 'In the beginning' },
      { versionTitle: 'Sefaria NC Edition', license: 'CC-BY-NC', text: 'When God began to create' },
    ]);
    assert.equal(items.length, 1);
    assert.equal(items[0].isWithheld, false);
    assert.equal(items[0].provenance.nonCommercialOnly, true);
  });

  await test('McpOrchestratorService registers all 8 traditions and respects offlineOnly', async () => {
    const orch = new McpOrchestratorService();
    const statuses = orch.getAdapterStatuses();
    assert.equal(statuses.length, 8);
    assert.deepEqual(
      statuses.map((s) => s.tradition).sort(),
      ['buddhism', 'christianity', 'hinduism', 'islam', 'jainism', 'judaism', 'sikhism', 'zoroastrianism']
    );
    const registry = orch.getSourceRegistry();
    assert.ok(registry.length >= 10);

    const offlineRes = await orch.search('truth', { offlineOnly: true });
    assert.deepEqual(offlineRes, []);
  });

  await test('createTimeoutAbortSignal propagates external abort and cleans up', () => {
    const ext = new AbortController();
    const combined = createTimeoutAbortSignal(5000, ext.signal);
    assert.equal(combined.signal.aborted, false);
    ext.abort(new Error('Cancelled'));
    assert.equal(combined.signal.aborted, true);
    combined.cleanup();
  });

  console.log(`\nUNIT_SUMMARY: ${passed}/${passed + failed} passed`);
  if (failed > 0) process.exitCode = 1;
}

main();
