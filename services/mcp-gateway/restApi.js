import audioCatalogue from './audioCatalogue.json' with { type: 'json' };
import hadithData from './hadithData.json' with { type: 'json' };
import hinduismData from './hinduismData.json' with { type: 'json' };

const UPSTREAM_TIMEOUT_MS = 10_000;

const TRADITIONS = [
  { id: 'islam', name: 'Islam', language: 'Classical Arabic', webPath: '/quran', audioPath: '/api/v1/audio/islam' },
  { id: 'hinduism', name: 'Hinduism', language: 'Sanskrit', webPath: '/hinduism/gita/1', audioPath: '/api/v1/audio/hinduism' },
  { id: 'buddhism', name: 'Buddhism', language: 'Pali / Sanskrit / Tibetan', webPath: '/buddhism', audioPath: '/api/v1/audio/buddhism' },
  { id: 'sikhism', name: 'Sikhism', language: 'Gurmukhi (Punjabi)', webPath: '/sikhism/ang/1', audioPath: '/api/v1/audio/sikhism' },
  { id: 'jainism', name: 'Jainism', language: 'Prakrit / Sanskrit', webPath: '/jainism', audioPath: '/api/v1/audio/jainism' },
  { id: 'christianity', name: 'Christianity', language: 'English / Greek / Hebrew', webPath: '/christianity/43/3', audioPath: '/api/v1/audio/christianity' },
  { id: 'judaism', name: 'Judaism', language: 'Hebrew / Aramaic', webPath: '/judaism/Genesis/1', audioPath: '/api/v1/audio/judaism' },
];

function jsonResponse(payload, status = 200, cacheSeconds = 3600, allowedOrigin = null) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': status === 200 ? `public, max-age=${cacheSeconds}, s-maxage=86400` : 'no-store',
    Vary: 'Origin',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, X-API-Key';
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

async function fetchJsonWithTimeout(targetUrl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const resp = await fetch(targetUrl, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`Upstream HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

function buildOpenApiSpec(origin) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Jafri Sacred Library — Shareable Public API',
      version: '1.0.0',
      description: 'Free multi-tradition scripture, Hadith, search, and sacred audio API with built-in rights and attribution metadata.',
    },
    servers: [{ url: origin }],
    paths: {
      '/api/v1/traditions': { get: { summary: 'List all 7 supported religious traditions' } },
      '/api/v1/read/{religion}/{collection}/{chapter}/{verse}': {
        get: { summary: 'Fetch scripture text, translation, and licence metadata' },
      },
      '/api/v1/hadith/{collection}': { get: { summary: 'Fetch curated Hadith collections and narrations' } },
      '/api/v1/audio/{religion}': { get: { summary: 'List verified playable sacred audio & video recitations' } },
      '/api/v1/search': { get: { summary: 'Search across scripture, hadith, and sacred audio (?q=...&religion=...)' } },
    },
  };
}

export async function handleRestApi(request, url, env = {}, allowedOrigin = null) {
  if (request.method === 'OPTIONS') {
    const optHeaders = {
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-API-Key',
      Vary: 'Origin',
    };
    if (allowedOrigin) optHeaders['Access-Control-Allow-Origin'] = allowedOrigin;
    return new Response(null, { status: 204, headers: optHeaders });
  }

  const parts = url.pathname.replace(/^\/api\/v1\/?/, '').split('/').filter(Boolean);
  const resource = (parts[0] || '').toLowerCase();

  // Self-service API Key Generation (POST /api/v1/keys) — zero owner involvement
  if (resource === 'keys' && request.method === 'POST') {
    let label = 'Developer App';
    try {
      const body = await request.json();
      if (body?.label && typeof body.label === 'string') {
        label = body.label.trim().slice(0, 60) || 'Developer App';
      }
    } catch {
      // allow empty body
    }

    const bytes = new Uint8Array(18);
    crypto.getRandomValues(bytes);
    const apiKey =
      'sl_live_' +
      Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    const record = { label, createdAt: new Date().toISOString() };

    if (env?.API_KEYS) {
      await env.API_KEYS.put(`key:${apiKey}`, JSON.stringify(record));
    }

    return jsonResponse(
      {
        data: { apiKey, ...record },
        meta: { usage: 'Pass via X-API-Key header or ?api_key= query parameter' },
      },
      201,
      0,
      allowedOrigin
    );
  }

  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed; /api/v1 is read-only GET (except POST /api/v1/keys)' }, 405, 0, allowedOrigin);
  }

  // Enforce API key if configured (openapi.json stays readable for /docs)
  if (env?.PLATFORM_API_KEY && resource !== 'openapi.json' && resource !== '') {
    const providedKey =
      request.headers.get('X-API-Key')?.trim() ||
      url.searchParams.get('api_key')?.trim() ||
      '';
    let isAuthorized = providedKey === env.PLATFORM_API_KEY;
    if (!isAuthorized && providedKey.startsWith('sl_live_') && env?.API_KEYS) {
      const kvVal = await env.API_KEYS.get(`key:${providedKey}`);
      isAuthorized = Boolean(kvVal);
    }
    if (!isAuthorized) {
      return jsonResponse(
        { error: 'Unauthorized: valid X-API-Key or ?api_key= required. Generate one at /docs' },
        401,
        0,
        allowedOrigin
      );
    }
  }

  // 1. OpenAPI Specification
  if (resource === 'openapi.json' || resource === '') {
    return jsonResponse(buildOpenApiSpec(url.origin), 200, 3600, allowedOrigin);
  }

  // 2. Traditions
  if (resource === 'traditions') {
    return jsonResponse(
      {
        data: TRADITIONS,
        meta: { total: TRADITIONS.length, license: 'Open Metadata', commercialAllowed: true },
      },
      200,
      3600,
      allowedOrigin
    );
  }

  // 3. Sacred Audio Catalogue (supports /api/v1/audio/:religion and /api/v1/audio/:religion/:recordingId)
  if (resource === 'audio') {
    const religion = parts[1]?.toLowerCase();
    const recordingId = parts[2];
    const providerFilter = url.searchParams.get('provider')?.toUpperCase();
    const commercialOnly = url.searchParams.get('commercial') === 'true';

    let items = audioCatalogue;
    if (religion && religion !== 'all') {
      items = items.filter((i) => i.tradition === religion);
    }
    if (recordingId) {
      const found = items.find((i) => i.id.toLowerCase() === recordingId.toLowerCase());
      if (!found) {
        return jsonResponse({ error: `Recording not found: ${recordingId}` }, 404, 0, allowedOrigin);
      }
      return jsonResponse(
        {
          data: found,
          meta: {
            religion: found.tradition,
            recordingId: found.id,
            license: found.license,
            commercialAllowed: found.commercialAllowed,
            attributionRequired: true,
          },
        },
        200,
        3600,
        allowedOrigin
      );
    }
    if (providerFilter) {
      items = items.filter((i) => i.provider === providerFilter);
    }
    if (commercialOnly) {
      items = items.filter((i) => i.commercialAllowed);
    }

    return jsonResponse(
      {
        data: items,
        meta: {
          total: items.length,
          filterReligion: religion || 'all',
          attributionRequired: true,
        },
      },
      200,
      3600,
      allowedOrigin
    );
  }

  // 4. Hadith Library (supports /api/v1/hadith/:collection and /api/v1/hadith/:collection/:index)
  if (resource === 'hadith') {
    const collection = parts[1]?.toLowerCase();
    const itemIndex = parts[2];
    const items =
      collection && collection !== 'all'
        ? hadithData.hadiths.filter((h) => h.collectionId.toLowerCase() === collection)
        : hadithData.hadiths;

    if (itemIndex) {
      const found =
        items.find((h) => String(h.id).toLowerCase() === itemIndex.toLowerCase()) ||
        items[Number(itemIndex) - 1];
      if (!found) {
        return jsonResponse({ error: `Hadith not found: ${itemIndex}` }, 404, 0, allowedOrigin);
      }
      return jsonResponse(
        {
          data: found,
          meta: {
            collection: found.collectionId,
            license: 'Public Classical Scholarship',
            commercialAllowed: true,
          },
        },
        200,
        3600,
        allowedOrigin
      );
    }

    return jsonResponse(
      {
        data: {
          collections: hadithData.collections,
          hadiths: items,
        },
        meta: {
          total: items.length,
          license: 'Public Classical Scholarship',
          commercialAllowed: true,
        },
      },
      200,
      3600,
      allowedOrigin
    );
  }

  // 5. Universal Search (?q=...)
  if (resource === 'search') {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const religion = (url.searchParams.get('religion') || 'all').toLowerCase();
    if (!q) {
      return jsonResponse({ error: 'Missing query parameter ?q=' }, 400, 0);
    }

    const audioMatches = audioCatalogue
      .filter(
        (a) =>
          (religion === 'all' || a.tradition === religion) &&
          (a.title.toLowerCase().includes(q) || a.language.toLowerCase().includes(q))
      )
      .slice(0, 15);

    const hadithMatches =
      religion === 'all' || religion === 'islam'
        ? hadithData.hadiths.filter(
            (h) =>
              h.englishText.toLowerCase().includes(q) ||
              h.narrator.toLowerCase().includes(q) ||
              h.referenceString.toLowerCase().includes(q)
          )
        : [];

    return jsonResponse({
      data: { audio: audioMatches, hadiths: hadithMatches },
      meta: { query: q, religion, total: audioMatches.length + hadithMatches.length },
    });
  }

  // 6. Live Scripture Read (/api/v1/read/:religion/:collection/:chapter/:verse)
  if (resource === 'read') {
    const religion = (parts[1] || '').toLowerCase();
    const p2 = parts[2];
    const p3 = parts[3];
    const p4 = parts[4];

    try {
      if (religion === 'islam') {
        const surah = p2 === 'quran' ? (p3 || '1') : (p2 || '1');
        const ayah = p2 === 'quran' ? p4 : p3;
        const ref = ayah ? `${surah}:${ayah}` : surah;
        const endpoint = ayah
          ? `https://api.alquran.cloud/v1/ayah/${ref}/editions/quran-uthmani,en.sahih`
          : `https://api.alquran.cloud/v1/surah/${surah}/editions/quran-uthmani,en.sahih`;
        const raw = await fetchJsonWithTimeout(endpoint);
        return jsonResponse({
          data: raw.data,
          meta: {
            religion: 'islam',
            ref,
            source: 'AlQuran Cloud',
            license: 'Open Quranic Educational',
            commercialAllowed: true,
            attributionUrl: 'https://alquran.cloud',
          },
        });
      }

      if (religion === 'hinduism') {
        if (!p2) {
          return jsonResponse({
            data: hinduismData.collections,
            meta: {
              religion: 'hinduism',
              totalCollections: hinduismData.collections.length,
              source: 'Jafri Sacred Library Curated Corpus',
              license: 'Public Domain',
              commercialAllowed: true,
            },
          });
        }
        if (p2 !== 'gita') {
          const colMeta = hinduismData.collections.find((c) => c.id === p2);
          const colUnits = hinduismData.units[p2] || [];
          if (!colMeta) {
            return jsonResponse({ error: `Unknown Hinduism collection: ${p2}` }, 404, 0);
          }
          if (p3) {
            const unit = colUnits.find((u) => u.id === p3);
            if (!unit) return jsonResponse({ error: `Unit not found: ${p3}` }, 404, 0);
            return jsonResponse({
              data: { collection: colMeta, unit },
              meta: {
                religion: 'hinduism',
                collection: p2,
                unitId: p3,
                source: colMeta.sourceEdition,
                license: colMeta.licensingStatus,
                commercialAllowed: true,
                attributionUrl: colMeta.sourceUrl,
              },
            });
          }
          return jsonResponse({
            data: { collection: colMeta, units: colUnits },
            meta: {
              religion: 'hinduism',
              collection: p2,
              totalUnits: colUnits.length,
              source: colMeta.sourceEdition,
              license: colMeta.licensingStatus,
              commercialAllowed: true,
              attributionUrl: colMeta.sourceUrl,
            },
          });
        }
        const ch = p3 || '2';
        const slok = p4 || '47';
        const raw = await fetchJsonWithTimeout(`https://vedicscriptures.github.io/slok/${ch}/${slok}`);
        return jsonResponse({
          data: {
            chapter: raw.chapter,
            verse: raw.verse,
            slok: raw.slok,
            transliteration: raw.transliteration,
          },
          meta: {
            religion: 'hinduism',
            source: 'VedicScriptures',
            license: 'Public Domain (Sanskrit base text)',
            commercialAllowed: true,
            attributionUrl: 'https://vedicscriptures.github.io',
          },
        });
      }

      if (religion === 'judaism') {
        const book = p2 || 'Genesis';
        const ch = p3 || '1';
        const raw = await fetchJsonWithTimeout(`https://www.sefaria.org/api/texts/${encodeURIComponent(book)}.${ch}?context=0`);
        return jsonResponse({
          data: { ref: raw.ref, he: raw.he, text: raw.text },
          meta: {
            religion: 'judaism',
            source: 'Sefaria',
            license: raw.license || 'See Sefaria edition licence',
            commercialAllowed: !(raw.license || '').toLowerCase().includes('nc'),
            attributionUrl: `https://www.sefaria.org/${encodeURIComponent(book)}.${ch}`,
          },
        });
      }

      if (religion === 'sikhism') {
        const ang = p2 === 'ang' ? (p3 || '1') : (p2 || '1');
        const raw = await fetchJsonWithTimeout(`https://api.banidb.com/v2/angs/${ang}`);
        return jsonResponse({
          data: raw,
          meta: {
            religion: 'sikhism',
            source: 'BaniDB',
            license: 'Open Educational / Khalsa Foundation',
            commercialAllowed: false,
            attributionUrl: 'https://www.banidb.com',
          },
        });
      }

      if (religion === 'christianity') {
        const book = p2 || 'John';
        const ch = p3 || '3';
        const v = p4 ? `:${p4}` : '';
        const raw = await fetchJsonWithTimeout(`https://bible-api.com/${encodeURIComponent(book)}+${ch}${v}?translation=kjv`);
        return jsonResponse({
          data: raw,
          meta: {
            religion: 'christianity',
            source: 'Bible API (KJV)',
            license: 'Public Domain',
            commercialAllowed: true,
            attributionUrl: 'https://bible-api.com',
          },
        });
      }

      if (religion === 'buddhism') {
        const uid = p2 || 'mn1';
        const raw = await fetchJsonWithTimeout(`https://suttacentral.net/api/suttaplex/${encodeURIComponent(uid)}`);
        return jsonResponse({
          data: raw,
          meta: {
            religion: 'buddhism',
            source: 'SuttaCentral',
            license: 'CC0 Public Domain',
            commercialAllowed: true,
            attributionUrl: `https://suttacentral.net/${encodeURIComponent(uid)}`,
          },
        });
      }

      if (religion === 'jainism') {
        const title = p2 || 'Tattvartha_Sutra';
        const raw = await fetchJsonWithTimeout(
          `https://en.wikisource.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(title)}&format=json&origin=*`
        );
        return jsonResponse({
          data: raw?.query?.pages || {},
          meta: {
            religion: 'jainism',
            source: 'Wikisource',
            license: 'CC BY-SA 4.0 / Public Domain',
            commercialAllowed: true,
            attributionUrl: `https://en.wikisource.org/wiki/${encodeURIComponent(title)}`,
          },
        });
      }

      return jsonResponse({ error: 'Unknown religion. Use islam, hinduism, buddhism, sikhism, jainism, christianity, or judaism.' }, 400, 0);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : 'Upstream fetch failed' }, 502, 0);
    }
  }

  return jsonResponse({ error: 'Unknown /api/v1 endpoint. Try /api/v1/openapi.json' }, 404, 0);
}
