// ==============================================================================
// Complete Religious Source Registry — All 8 World Traditions
// Documents verified providers, MCP/API tools, collections, languages, licences,
// attribution requirements, and technical accessibility.
// ==============================================================================

import { McpApprovedTradition } from '../../types/mcp';

export interface ReligiousSourceEntry {
  id: string;
  tradition: McpApprovedTradition;
  provider: string;
  canonicalUrl: string;
  transport:
    | 'streamable_http_mcp'
    | 'stdio_mcp_plus_http_gateway'
    | 'rest_api'
    | 'rest_public_domain'
    | 'rest_open_api'
    | 'hybrid_mcp_rest';
  toolsOrEndpoints: string[];
  collections: string[];
  originalLanguages: string[];
  translationLanguages: string[];
  capabilities: Array<
    'search' | 'passage_retrieval' | 'reference_resolution' | 'source_discovery' | 'tafsir' | 'morphology'
  >;
  editionAndTranslatorMetadata: string;
  licence: string;
  attributionRequirement: string;
  nonCommercialOnly: boolean;
  noDerivatives: boolean;
  shareAlike: boolean;
  browserDirectAccessible: boolean;
  knownLimitations: string;
}

export const RELIGIOUS_SOURCE_REGISTRY: ReligiousSourceEntry[] = [
  // 1. HINDUISM
  {
    id: 'visvarupa_mcp',
    tradition: 'hinduism',
    provider: 'Viśvarūpa Knowledge Graph MCP',
    canonicalUrl: 'https://visvarupa.vercel.app/api/mcp',
    transport: 'streamable_http_mcp',
    toolsOrEndpoints: ['search_canon', 'get_verse', 'resolve_locus', 'list_texts', 'cross_references'],
    collections: [
      'Bhagavad Gita',
      'Yoga Sutras of Patanjali',
      'Ashtavakra Gita',
      'Dhammapada (Sanskrit/Pali)',
      'Principal Upanishads',
      'Valmiki Ramayana',
      'Mahabharata',
    ],
    originalLanguages: ['Sanskrit'],
    translationLanguages: ['English'],
    capabilities: ['search', 'passage_retrieval', 'reference_resolution', 'source_discovery'],
    editionAndTranslatorMetadata: 'Swami Swarupananda (1909 PD), Public Domain & CC BY 4.0 graph',
    licence: 'CC BY 4.0 / Public Domain',
    attributionRequirement: 'Viśvarūpa Knowledge Graph (https://visvarupa.vercel.app) · CC BY 4.0',
    nonCommercialOnly: false,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: true,
    knownLimitations: 'Vercel cold start can occasionally exceed 5s; VedicScriptures API provides instant Gita fallback.',
  },
  {
    id: 'vedicscriptures_gita_api',
    tradition: 'hinduism',
    provider: 'Vedic Scriptures Bhagavad Gita REST API',
    canonicalUrl: 'https://vedicscriptures.github.io',
    transport: 'rest_api',
    toolsOrEndpoints: ['/slok/{chapter}/{verse}/', '/chapters/'],
    collections: ['Bhagavad Gita (18 chapters, 700 verses)'],
    originalLanguages: ['Sanskrit'],
    translationLanguages: ['English', 'Hindi'],
    capabilities: ['passage_retrieval', 'reference_resolution'],
    editionAndTranslatorMetadata: 'Swami Sivananda, Swami Gambirananda, Swami Tejomayananda, Dr. S. Sankaranarayan',
    licence: 'Public Domain',
    attributionRequirement: 'VedicScriptures (https://vedicscriptures.github.io)',
    nonCommercialOnly: false,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: true,
    knownLimitations: 'Citation lookup only (chapter:verse); thematic keyword search handled by Viśvarūpa MCP.',
  },

  // 2. BUDDHISM
  {
    id: 'dharma_sources_mcp',
    tradition: 'buddhism',
    provider: 'Dharma Sources MCP (gyatsodawa)',
    canonicalUrl: 'https://dharma-sources.gyatsodawa.com/mcp',
    transport: 'streamable_http_mcp',
    toolsOrEndpoints: ['search', 'fetch', 'resolve_work', 'list_sources'],
    collections: [
      'SuttaCentral (sc) — Pali Canon & Chinese Agamas',
      'CBETA (cbeta) — Chinese Buddhist Canon (Taishō vols. 1–85, Xuzangjing)',
      '84000 (84000) — Tibetan Kangyur & Tengyur',
      'Lotsawa House (lh) — 6,000+ Tibetan Buddhist texts',
      'BDRC (bdrc) — Tibetan/Sanskrit/Chinese/Pali catalogue metadata',
    ],
    originalLanguages: ['Pāli', 'Classical Chinese', 'Tibetan', 'Sanskrit'],
    translationLanguages: ['English', 'Chinese', 'German', 'French', 'Spanish', 'Italian'],
    capabilities: ['search', 'passage_retrieval', 'reference_resolution', 'source_discovery'],
    editionAndTranslatorMetadata: 'Bhikkhu Sujato (CC0), CBETA (CC BY-NC-SA 4.0), 84000 (CC BY-NC-ND 3.0), Lotsawa House (CC BY-NC 4.0)',
    licence: 'CC0 / CC BY-NC-SA 4.0 / CC BY-NC-ND 3.0 / CC BY-NC 4.0',
    attributionRequirement: 'Dharma Sources MCP · Source-specific translator, edition & canonical URL',
    nonCommercialOnly: true,
    noDerivatives: true,
    shareAlike: true,
    browserDirectAccessible: false,
    knownLimitations: 'Upstream rejects non-localhost browser Origin header with HTTP 403; requires VITE_DHARMA_MCP_BRIDGE_URL gateway in browser, while SuttaCentral REST API works directly from browser.',
  },
  {
    id: 'suttacentral_rest_api',
    tradition: 'buddhism',
    provider: 'SuttaCentral Official REST API v2',
    canonicalUrl: 'https://suttacentral.net',
    transport: 'rest_api',
    toolsOrEndpoints: ['/api/search/instant', '/api/suttas/{uid}/{author}', '/api/bilarasuttas/{uid}/{author}'],
    collections: ['Pali Canon (Sutta, Vinaya, Abhidhamma)', 'Chinese Āgamas', 'Sanskrit & Tibetan Parallels'],
    originalLanguages: ['Pāli', 'Classical Chinese', 'Sanskrit'],
    translationLanguages: ['English', 'German', 'Hindi', 'Gujarati', 'Italian', 'Polish'],
    capabilities: ['search', 'passage_retrieval', 'reference_resolution'],
    editionAndTranslatorMetadata: 'Mahāsaṅgīti Tipiṭaka (Public Domain) & Bhikkhu Sujato Bilara translations (CC0 1.0)',
    licence: 'CC0 1.0',
    attributionRequirement: 'SuttaCentral (https://suttacentral.net) · Bhikkhu Sujato (CC0 1.0)',
    nonCommercialOnly: false,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: true,
    knownLimitations: 'Covers SuttaCentral collections directly; CBETA/84000/Lotsawa House require Dharma Sources MCP gateway.',
  },

  // 3. ISLAM
  {
    id: 'tafsir_center_mcp',
    tradition: 'islam',
    provider: 'Tafsir Center MCP (tafsircenter/tafsir-mcp v1.27.1)',
    canonicalUrl: 'https://mcp.tafsir.net/mcp',
    transport: 'stdio_mcp_plus_http_gateway',
    toolsOrEndpoints: [
      'fetch_ayah',
      'fetch_tafsir',
      'list_tafsir_sources',
      'list_science_sources',
      'list_all_sources',
      'list_sources_for_ayah',
      'fetch_nuzool_reason',
      'fetch_surah_info',
      'analyze_word',
      'find_root_occurrences',
      'get_root_stats',
      'get_qeraat_variants',
      'search_quran_text',
      'search_in_tafsir',
      'get_quran_overview',
      'get_page_fawaed',
      'get_surah_statistics',
    ],
    collections: [
      'Holy Quran (6,236 ayahs, Uthmani + Qiraat)',
      '28 Classical & Contemporary Tafsirs (Tabari, Ibn Kathir, Baghawi, Qurtubi, Saadi, Muyassar, Mukhtasar ar/en/bn, Ibn Ashur)',
      '8 Quranic Science Sources (Asbab al-Nuzul, Irab, Gharib, Qiraat, Tadabbur)',
    ],
    originalLanguages: ['Classical Arabic'],
    translationLanguages: ['Arabic', 'English', 'Bengali', 'Russian'],
    capabilities: ['search', 'passage_retrieval', 'reference_resolution', 'source_discovery', 'tafsir', 'morphology'],
    editionAndTranslatorMetadata: 'Tafsir Center for Quranic Studies (tafsircenter/tafsir-mcp-data)',
    licence: 'CC BY 4.0',
    attributionRequirement: 'Tafsir Center for Quranic Studies (https://tafsir.net) · CC BY 4.0',
    nonCommercialOnly: false,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: false,
    knownLimitations: 'Hosted mcp.tafsir.net/mcp returns HTTP 405 on browser CORS OPTIONS preflight; requires VITE_TAFSIR_MCP_BRIDGE_URL gateway in browser. AlQuran Cloud & HadithEnc REST APIs provide direct browser fallback.',
  },
  {
    id: 'alquran_cloud_api',
    tradition: 'islam',
    provider: 'AlQuran Cloud REST API v1',
    canonicalUrl: 'https://api.alquran.cloud',
    transport: 'rest_api',
    toolsOrEndpoints: ['/v1/ayah/{surah}:{ayah}/editions/quran-uthmani,en.asad,ar.muyassar', '/v1/search/{query}/all/en.asad'],
    collections: ['Holy Quran (Uthmani Arabic)', 'English Translations (Asad, Sahih International)', 'Tafsir al-Muyassar'],
    originalLanguages: ['Classical Arabic'],
    translationLanguages: ['English', 'Arabic'],
    capabilities: ['search', 'passage_retrieval', 'reference_resolution', 'tafsir'],
    editionAndTranslatorMetadata: 'Quran Uthmani, Muhammad Asad, King Fahd Complex Tafsir al-Muyassar',
    licence: 'QFGPL-1.0',
    attributionRequirement: 'AlQuran Cloud (https://alquran.cloud) · King Fahd Complex / Tanzil',
    nonCommercialOnly: true,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: true,
    knownLimitations: 'Quran & basic Tafsir fallback when Tafsir Center MCP gateway is not configured.',
  },
  {
    id: 'hadeethenc_api',
    tradition: 'islam',
    provider: 'HadithEnc Encyclopedia API v1',
    canonicalUrl: 'https://hadeethenc.com',
    transport: 'rest_api',
    toolsOrEndpoints: ['/api/v1/categories/list/', '/api/v1/hadeeths/list/', '/api/v1/hadeeths/one/'],
    collections: ['Hadith & Sunnah', 'Seerah & History', 'Fiqh (Jurisprudence)', 'Aqeedah (Creed)', 'Virtues & Manners'],
    originalLanguages: ['Classical Arabic'],
    translationLanguages: ['English', 'Arabic', 'Urdu', 'French', 'Spanish'],
    capabilities: ['search', 'passage_retrieval', 'source_discovery'],
    editionAndTranslatorMetadata: 'HadithEnc Scholarly Editorial Committee (authenticated grading & explanation)',
    licence: 'CC BY 4.0',
    attributionRequirement: 'HadithEnc (https://hadeethenc.com)',
    nonCommercialOnly: false,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: true,
    knownLimitations: 'Category-scoped browsing/lookup; keyword search filters fetched category entries.',
  },

  // 4. CHRISTIANITY
  {
    id: 'bible_api_pd',
    tradition: 'christianity',
    provider: 'Bible-API Public Domain Service',
    canonicalUrl: 'https://bible-api.com',
    transport: 'rest_public_domain',
    toolsOrEndpoints: ['/{reference}?translation={kjv|web|asv|bbe|ylt|darby|oeb-us|clementine}'],
    collections: ['Old Testament & New Testament (KJV, WEB, ASV, BBE, YLT, Darby, OEB-US, Clementine Vulgate)'],
    originalLanguages: ['Biblical Hebrew', 'Koine Greek', 'Latin'],
    translationLanguages: ['English', 'Latin'],
    capabilities: ['passage_retrieval', 'reference_resolution'],
    editionAndTranslatorMetadata: 'Authorized Version (KJV), World English Bible (WEB), ASV 1901, BBE, YLT, Darby',
    licence: 'Public Domain',
    attributionRequirement: 'Bible-API Public Domain Editions (KJV / WEB / ASV / BBE / YLT / Darby)',
    nonCommercialOnly: false,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: true,
    knownLimitations: 'Citation-based lookup (e.g. John 3:16, Psalm 23:1); keyword search uses local/Wikisource.',
  },

  // 5. JUDAISM
  {
    id: 'sefaria_v3_api',
    tradition: 'judaism',
    provider: 'Sefaria Digital Library REST API v3 & Search',
    canonicalUrl: 'https://www.sefaria.org',
    transport: 'rest_open_api',
    toolsOrEndpoints: ['/api/v3/texts/{ref}', '/api/search-wrapper'],
    collections: ['Torah', 'Tanakh (Prophets & Writings)', 'Talmud Bavli & Yerushalmi', 'Mishnah', 'Midrash', 'Classical Commentaries (Rashi, Ramban, Ibn Ezra)'],
    originalLanguages: ['Biblical Hebrew', 'Aramaic', 'Rabbinic Hebrew'],
    translationLanguages: ['English', 'Hebrew'],
    capabilities: ['search', 'passage_retrieval', 'reference_resolution'],
    editionAndTranslatorMetadata: 'Per-edition verified licence (Public Domain, CC0, CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA)',
    licence: 'Public Domain / CC0 / CC BY / CC BY-SA / CC BY-NC',
    attributionRequirement: 'Sefaria (https://www.sefaria.org) · Edition-specific attribution',
    nonCommercialOnly: true,
    noDerivatives: false,
    shareAlike: true,
    browserDirectAccessible: true,
    knownLimitations: 'All Rights Reserved / Copyright-only editions remain withheld by rights gate.',
  },

  // 6. SIKHISM
  {
    id: 'banidb_v2_api',
    tradition: 'sikhism',
    provider: 'BaniDB (Khalis Foundation) REST API v2',
    canonicalUrl: 'https://api.banidb.com/v2',
    transport: 'rest_open_api',
    toolsOrEndpoints: ['/v2/angs/{ang}', '/v2/shabads/{id}', '/v2/search/{query}?searchtype=3&source=all'],
    collections: ['Sri Guru Granth Sahib Ji (1,430 Angs)', 'Dasam Granth', 'Bhai Gurdas Vaaran', 'Bhai Nand Lal Bani'],
    originalLanguages: ['Gurmukhi (Punjabi / Sant Bhasha)'],
    translationLanguages: ['English', 'Punjabi', 'Hindi', 'Spanish'],
    capabilities: ['search', 'passage_retrieval', 'reference_resolution'],
    editionAndTranslatorMetadata: 'Dr. Sant Singh Khalsa (English), Prof. Sahib Singh (Punjabi), Manmohan Singh',
    licence: 'NPOSL-3.0',
    attributionRequirement: 'BaniDB / Khalis Foundation (https://www.banidb.com) · NPOSL-3.0 (Non-Commercial)',
    nonCommercialOnly: true,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: true,
    knownLimitations: 'Non-profit / non-commercial licence (NPOSL-3.0); permitted under free platform policy.',
  },

  // 7. JAINISM
  {
    id: 'jainism_wikisource_api',
    tradition: 'jainism',
    provider: 'Wikisource Sacred Books of the East (Jaina Sutras)',
    canonicalUrl: 'https://en.wikisource.org',
    transport: 'rest_public_domain',
    toolsOrEndpoints: ['/w/api.php?action=query&list=search&origin=*', '/w/api.php?action=query&prop=extracts&origin=*'],
    collections: ['Acharanga Sutra', 'Kalpa Sutra', 'Uttaradhyayana Sutra', 'Sutrakritanga (Sacred Books of the East Vols. 22 & 45)'],
    originalLanguages: ['Ardhamagadhi Prakrit', 'Sanskrit'],
    translationLanguages: ['English'],
    capabilities: ['search', 'passage_retrieval'],
    editionAndTranslatorMetadata: 'Hermann Jacobi (1884 / 1895), Sacred Books of the East',
    licence: 'Public Domain',
    attributionRequirement: 'Wikisource · Sacred Books of the East (Hermann Jacobi, Public Domain)',
    nonCommercialOnly: false,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: true,
    knownLimitations: 'English translation excerpts via MediaWiki API; Prakrit originals served from local Jafri corpus where bundled.',
  },

  // 8. ZOROASTRIANISM
  {
    id: 'zoroastrianism_avesta_wikisource',
    tradition: 'zoroastrianism',
    provider: 'Wikisource Sacred Books of the East (The Zend-Avesta)',
    canonicalUrl: 'https://en.wikisource.org',
    transport: 'rest_public_domain',
    toolsOrEndpoints: ['/w/api.php?action=query&list=search&origin=*', '/w/api.php?action=query&prop=extracts&origin=*'],
    collections: ['Yasna & Gathas', 'Vendidad', 'Visperad', 'Sirozas & Yashts (Sacred Books of the East Vols. 4, 23, 31)'],
    originalLanguages: ['Avestan', 'Middle Persian (Pahlavi)'],
    translationLanguages: ['English'],
    capabilities: ['search', 'passage_retrieval'],
    editionAndTranslatorMetadata: 'James Darmesteter & L. H. Mills (1880–1887), Sacred Books of the East',
    licence: 'Public Domain',
    attributionRequirement: 'Wikisource · The Zend-Avesta (Darmesteter & Mills, Public Domain)',
    nonCommercialOnly: false,
    noDerivatives: false,
    shareAlike: false,
    browserDirectAccessible: true,
    knownLimitations: 'Public Domain English translations via Wikisource MediaWiki API.',
  },
];

export function getRegistryByTradition(tradition: McpApprovedTradition): ReligiousSourceEntry[] {
  return RELIGIOUS_SOURCE_REGISTRY.filter((entry) => entry.tradition === tradition);
}
