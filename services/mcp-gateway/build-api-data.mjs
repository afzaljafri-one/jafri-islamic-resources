import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT_DIR = path.join(ROOT, 'services/mcp-gateway');

function loadTsExports(relPath) {
  const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  vm.runInNewContext(transpiled, {
    module: mod,
    exports: mod.exports,
    require: () => ({}),
  });
  return mod.exports;
}

const catMod = loadTsExports('src/platform/data/sacredAudioMasterCatalogue.ts');
const playableAudio = (catMod.SACRED_AUDIO_MASTER_CATALOGUE || [])
  .filter((item) => item.isPlayable)
  .map((item) => ({
    id: item.id,
    tradition: item.tradition,
    collectionId: item.collectionId,
    title: item.requirementTitle,
    language: item.language,
    provider: item.playbackProvider,
    streamUrl:
      item.playbackProvider === 'LOCAL_HTML5' && item.physicalAsset?.filePath
        ? `https://afzaljafri-one.github.io/jafri-islamic-resources/${item.physicalAsset.filePath.replace(/^\/+/, '')}`
        : null,
    embedUrl: item.youtubeMetadata?.embedUrl || null,
    watchUrl: item.youtubeMetadata?.watchUrl || null,
    performer: item.rightsEvidence?.performerName || null,
    license: item.rightsEvidence?.exactLicense || 'See source attribution',
    commercialAllowed: Boolean(item.rightsEvidence?.commercialStreamingCleared),
  }));

fs.writeFileSync(
  path.join(OUT_DIR, 'audioCatalogue.json'),
  JSON.stringify(playableAudio, null, 2)
);

const hadithMod = loadTsExports('src/services/islamic/hadithData.ts');
fs.writeFileSync(
  path.join(OUT_DIR, 'hadithData.json'),
  JSON.stringify(
    {
      collections: hadithMod.HADITH_COLLECTIONS || [],
      hadiths: hadithMod.CURATED_HADITHS || [],
    },
    null,
    2
  )
);

const hinColMod = loadTsExports('src/services/providers/hinduism/hinduismCollections.ts');
const hinTextMod = loadTsExports('src/services/providers/hinduism/hinduismTextData.ts');
fs.writeFileSync(
  path.join(OUT_DIR, 'hinduismData.json'),
  JSON.stringify(
    {
      collections: hinColMod.HINDUISM_COLLECTIONS || [],
      units: hinTextMod.HINDUISM_TEXT_DATA || {},
    },
    null,
    2
  )
);

console.log(
  `Generated audioCatalogue.json (${playableAudio.length} playable), hadithData.json (${(hadithMod.CURATED_HADITHS || []).length} hadiths), hinduismData.json (${(hinColMod.HINDUISM_COLLECTIONS || []).length} collections)`
);
