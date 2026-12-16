export function renderDocsHtml(origin) {
  const base = origin.includes('workers.dev') ? origin : 'https://religion.techie.ltd';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sacred Library API Documentation — Developer Portal</title>
  <style>
    :root {
      --bg: #070a14; --panel: #0d1326; --sub: #080d1a;
      --border: rgba(212,175,55,0.25); --gold: #f3d778; --gold2: #d4af37;
      --text: #f1f5f9; --muted: #94a3b8; --green: #34d399;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); display: flex; min-height: 100vh; }
    aside { width: 270px; background: var(--panel); border-right: 1px solid var(--border); padding: 22px 16px; position: sticky; top: 0; height: 100vh; overflow-y: auto; flex-shrink: 0; }
    aside h2 { font-size: 15px; color: var(--gold); margin-bottom: 4px; }
    aside .tag { font-size: 11px; color: var(--muted); margin-bottom: 18px; display: block; }
    .nav-group { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--gold2); margin: 16px 0 6px 8px; font-weight: 700; }
    aside a { display: block; padding: 7px 10px; border-radius: 8px; color: #cbd5e1; text-decoration: none; font-size: 13px; margin-bottom: 2px; }
    aside a:hover { background: rgba(212,175,55,0.14); color: var(--gold); }
    main { flex: 1; padding: 32px 36px 80px; max-width: 980px; }
    @media (max-width: 860px) { body { flex-direction: column; } aside { width: 100%; height: auto; position: static; } main { padding: 20px; } }
    h1 { font-size: 28px; color: var(--gold); margin-bottom: 8px; }
    .lead { color: var(--muted); font-size: 14px; line-height: 1.6; margin-bottom: 24px; }
    .card { background: var(--panel); border: 1px solid var(--border); border-radius: 14px; padding: 20px; margin-bottom: 22px; }
    .ep-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
    .method { display: inline-block; padding: 3px 9px; border-radius: 6px; background: rgba(52,211,153,0.15); color: var(--green); font-weight: 800; font-size: 11px; margin-right: 8px; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; color: var(--gold); background: var(--sub); padding: 3px 7px; border-radius: 6px; }
    .desc { font-size: 13.5px; color: #cbd5e1; margin-bottom: 12px; line-height: 1.55; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 14px; font-size: 12.5px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid rgba(148,163,184,0.15); }
    th { color: var(--gold); font-size: 11px; text-transform: uppercase; }
    pre { background: var(--sub); border: 1px solid rgba(148,163,184,0.2); border-radius: 10px; padding: 12px 14px; overflow-x: auto; font-size: 12px; color: #e2e8f0; line-height: 1.5; margin-top: 8px; }
    .tabs { display: flex; gap: 6px; margin-top: 10px; }
    .tab-btn, .try-btn { padding: 6px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--sub); color: #cbd5e1; font-size: 11.5px; font-weight: 600; cursor: pointer; }
    .tab-btn.active { border-color: var(--gold); color: var(--gold); }
    .try-btn { background: linear-gradient(135deg, var(--gold), var(--gold2)); color: #090d1a; border: 0; font-weight: 700; }
    .key-bar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-top: 12px; }
    .key-bar input { flex: 1; min-width: 240px; padding: 9px 12px; border-radius: 9px; border: 1px solid var(--border); background: var(--sub); color: var(--text); font-size: 13px; }
  </style>
</head>
<body>
  <aside>
    <h2>Sacred Library API</h2>
    <span class="tag">v1.0 · Single-Platform Edition</span>
    <div class="nav-group">Getting Started</div>
    <a href="#auth">Authentication</a>
    <a href="#envelope">Response &amp; Licence Envelope</a>
    <div class="nav-group">Core &amp; Search</div>
    <a href="#ep-traditions">List 7 Traditions</a>
    <a href="#ep-search">Universal Search</a>
    <div class="nav-group">Islam</div>
    <a href="#ep-quran">Qur’an (Surahs &amp; Ayahs)</a>
    <a href="#ep-hadith">Hadith Collections</a>
    <div class="nav-group">Hinduism</div>
    <a href="#ep-gita">Bhagavad Gita Shlokas</a>
    <a href="#ep-hinduism-col">Pujas, Aartis, Chalisas &amp; Stotras</a>
    <div class="nav-group">Other Traditions</div>
    <a href="#ep-sikhism">Sikhism (Ang 1–1430)</a>
    <a href="#ep-buddhism">Buddhism (SuttaCentral)</a>
    <a href="#ep-jainism">Jainism (Wikisource)</a>
    <a href="#ep-bible">Christianity (Bible KJV)</a>
    <a href="#ep-judaism">Judaism (Sefaria Tanakh)</a>
    <div class="nav-group">Sacred Audio (161)</div>
    <a href="#ep-audio">Audio by Religion &amp; ID</a>
  </aside>

  <main>
    <h1>Sacred Library Developer API Docs</h1>
    <p class="lead">RESTful JSON API providing verified scripture texts, translations, Hadith, and 161 sacred audio/video recitations across 7 world traditions. Built with edge caching, rate limiting (60 req/min/IP), and mandatory attribution metadata.</p>

    <section class="card" id="auth">
      <div class="ep-head"><strong>Base URL &amp; Self-Service API Key</strong><a href="/api/v1/openapi.json" style="color:var(--gold);font-size:12px">Download OpenAPI 3.1 JSON ↗</a></div>
      <p class="desc"><strong>Base URL:</strong> <code>${base}</code><br/>Generate your own API key in 1 click below, then pass it via <code>X-API-Key: YOUR_KEY</code> or <code>?api_key=YOUR_KEY</code>.</p>
      <div class="key-bar">
        <input id="app-label" type="text" placeholder="Your app or project name (e.g. ZodiacBee App)" style="max-width:260px" />
        <button type="button" class="try-btn" id="gen-key-btn" onclick="generateSelfKey()">⚡ Generate API Key</button>
        <input id="dev-key" type="text" placeholder="Generated API key will appear here..." />
        <button type="button" class="tab-btn" onclick="copyKey()">Copy Key</button>
      </div>
      <p id="key-msg" class="desc" style="margin-top:8px;margin-bottom:0;color:var(--green);display:none"></p>
    </section>

    <section class="card" id="envelope">
      <div class="ep-head"><strong>Standard Response &amp; Rights Envelope</strong></div>
      <p class="desc">Every endpoint returns a consistent <code>{ data, meta }</code> JSON payload so your app can display required attribution and check <code>commercialAllowed</code> before rendering.</p>
      <pre>{
  "data": { ... },
  "meta": {
    "religion": "hinduism",
    "source": "VedicScriptures",
    "license": "Public Domain (Sanskrit base text)",
    "commercialAllowed": true,
    "attributionUrl": "https://vedicscriptures.github.io"
  }
}</pre>
    </section>

    <div id="endpoints-root"></div>
  </main>

  <script>
    const BASE = ${JSON.stringify(base)};
    const ENDPOINTS = [
      {
        id: 'ep-traditions', title: 'List All 7 Traditions', path: '/api/v1/traditions',
        desc: 'Returns metadata, foundational languages, and web routes for Islam, Hinduism, Buddhism, Sikhism, Jainism, Christianity, and Judaism.',
        params: []
      },
      {
        id: 'ep-search', title: 'Universal Search', path: '/api/v1/search?q=mercy&religion=all',
        desc: 'Searches across Hadith narrations and all 161 playable sacred audio/video recordings.',
        params: [['q', 'string (required)', 'Search keyword (e.g. mercy, gita, fatihah)'], ['religion', 'string (optional)', 'Filter by tradition or all']]
      },
      {
        id: 'ep-quran', title: 'Read Qur’an (114 Surahs & Ayahs)', path: '/api/v1/read/islam/quran/1',
        desc: 'Fetches Arabic Uthmani script + English Sahih translation for any Surah (1–114) or specific Ayah (/api/v1/read/islam/quran/2/255).',
        params: [['surah', 'number (1–114)', 'Surah number'], ['ayah', 'number (optional)', 'Specific Ayah number']]
      },
      {
        id: 'ep-hadith', title: 'Hadith Collections & Individual Hadith', path: '/api/v1/hadith/bukhari',
        desc: 'Returns curated Hadith collections (bukhari, muslim, etc.). Append /:index for a single narration.',
        params: [['collection', 'string', 'bukhari, muslim, or all'], ['index', 'string (optional)', 'Hadith ID or 1-based index']]
      },
      {
        id: 'ep-gita', title: 'Bhagavad Gita Shloka', path: '/api/v1/read/hinduism/gita/2/47',
        desc: 'Fetches Sanskrit Devanagari shloka and IAST transliteration for any Bhagavad Gita chapter (1–18) and verse.',
        params: [['chapter', 'number (1–18)', 'Gita chapter'], ['shloka', 'number', 'Verse number']]
      },
      {
        id: 'ep-hinduism-col', title: 'Pujas, Aartis, Chalisas, Stotras & Upanishads', path: '/api/v1/read/hinduism/aartis',
        desc: 'Fetches all curated Hinduism collections (/api/v1/read/hinduism) or a specific collection/unit (aartis, chalisas, puja_vidhi, stotras, principal_upanishads, vedas).',
        params: [['collection', 'string', 'Collection ID (e.g. aartis, chalisas, puja_vidhi)'], ['unitId', 'string (optional)', 'Specific unit ID']]
      },
      {
        id: 'ep-sikhism', title: 'Sikhism — Sri Guru Granth Sahib (Ang 1–1430)', path: '/api/v1/read/sikhism/ang/1',
        desc: 'Fetches Gurmukhi Unicode text and English translation for any Ang from 1 to 1430 via BaniDB.',
        params: [['ang', 'number (1–1430)', 'Ang page number']]
      },
      {
        id: 'ep-buddhism', title: 'Buddhism — Pali Canon (SuttaCentral)', path: '/api/v1/read/buddhism/mn1',
        desc: 'Fetches Sutta metadata and canonical details from SuttaCentral (CC0 Public Domain).',
        params: [['suttaId', 'string', 'Sutta UID (e.g. mn1, dhp1-20, sn56.11)']]
      },
      {
        id: 'ep-jainism', title: 'Jainism — Agamas & Classical Texts', path: '/api/v1/read/jainism/Tattvartha_Sutra',
        desc: 'Fetches verified public-domain/CC-BY-SA Jain scripture extracts from Wikisource.',
        params: [['title', 'string', 'Wikisource page title (e.g. Tattvartha_Sutra)']]
      },
      {
        id: 'ep-bible', title: 'Christianity — Holy Bible (KJV)', path: '/api/v1/read/christianity/John/3/16',
        desc: 'Fetches Public Domain KJV verses by book, chapter, and optional verse.',
        params: [['book', 'string', 'Book name (e.g. John, Psalms, Genesis)'], ['chapter', 'number', 'Chapter number'], ['verse', 'number (optional)', 'Verse number']]
      },
      {
        id: 'ep-judaism', title: 'Judaism — Torah & Tanakh (Sefaria)', path: '/api/v1/read/judaism/Genesis/1',
        desc: 'Fetches Hebrew Masoretic text + English translation with Sefaria licence metadata.',
        params: [['book', 'string', 'Book name (e.g. Genesis, Exodus, Psalms)'], ['chapter', 'number', 'Chapter number']]
      },
      {
        id: 'ep-audio', title: 'Sacred Audio (161 Playable Recordings)', path: '/api/v1/audio/hinduism',
        desc: 'Lists all playable audio/video recitations for a religion, or fetches a single recording via /api/v1/audio/{religion}/{recordingId} (e.g. REQ-HIN-001).',
        params: [['religion', 'string', 'islam, hinduism, buddhism, sikhism, jainism, christianity, judaism, or all'], ['recordingId', 'string (optional)', 'Recording ID (e.g. REQ-HIN-001)'], ['commercial', 'boolean (optional)', '?commercial=true to filter commercial-safe items']]
      }
    ];

    const root = document.getElementById('endpoints-root');
    root.innerHTML = ENDPOINTS.map((ep, idx) => {
      const fullUrl = BASE + ep.path;
      const curl = \`curl -H "X-API-Key: YOUR_API_KEY" "\${fullUrl}"\`;
      const js = \`const res = await fetch("\${fullUrl}", {\\n  headers: { "X-API-Key": "YOUR_API_KEY" }\\n});\\nconst data = await res.json();\`;
      const py = \`import requests\\nr = requests.get("\${fullUrl}", headers={"X-API-Key": "YOUR_API_KEY"})\\nprint(r.json())\`;
      const paramRows = ep.params.length
        ? \`<table><thead><tr><th>Parameter</th><th>Type</th><th>Description</th></tr></thead><tbody>\${ep.params.map(p => \`<tr><td><code>\${p[0]}</code></td><td>\${p[1]}</td><td>\${p[2]}</td></tr>\`).join('')}</tbody></table>\`
        : '';
      return \`
        <section class="card" id="\${ep.id}">
          <div class="ep-head">
            <div><span class="method">GET</span><strong>\${ep.title}</strong></div>
            <button type="button" class="try-btn" onclick="tryEndpoint(\${idx}, '\${ep.path}')">▶ Try It Live</button>
          </div>
          <div style="margin-bottom:10px"><code>\${ep.path}</code></div>
          <p class="desc">\${ep.desc}</p>
          \${paramRows}
          <div class="tabs">
            <button type="button" class="tab-btn active" onclick="showLang(\${idx}, 'curl', this)">cURL</button>
            <button type="button" class="tab-btn" onclick="showLang(\${idx}, 'js', this)">JavaScript</button>
            <button type="button" class="tab-btn" onclick="showLang(\${idx}, 'py', this)">Python</button>
          </div>
          <pre id="code-\${idx}" data-curl="\${encodeURIComponent(curl)}" data-js="\${encodeURIComponent(js)}" data-py="\${encodeURIComponent(py)}">\${curl}</pre>
          <pre id="out-\${idx}" style="display:none;color:#a7f3d0"></pre>
        </section>\`;
    }).join('');

    window.showLang = (idx, lang, btn) => {
      const pre = document.getElementById('code-' + idx);
      pre.textContent = decodeURIComponent(pre.dataset[lang]);
      btn.parentElement.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    };

    window.generateSelfKey = async () => {
      const btn = document.getElementById('gen-key-btn');
      const msg = document.getElementById('key-msg');
      const label = document.getElementById('app-label').value.trim() || 'Developer App';
      btn.disabled = true;
      btn.textContent = 'Generating...';
      try {
        const res = await fetch('/api/v1/keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ label })
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to generate key');
        const key = json.data.apiKey;
        document.getElementById('dev-key').value = key;
        msg.style.display = 'block';
        msg.textContent = 'Key created for "' + json.data.label + '" and auto-filled! Click any "▶ Try It Live" button below.';
      } catch (e) {
        msg.style.display = 'block';
        msg.style.color = '#f87171';
        msg.textContent = e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = '⚡ Generate API Key';
      }
    };

    window.copyKey = () => {
      const val = document.getElementById('dev-key').value.trim();
      if (val) navigator.clipboard.writeText(val);
    };

    window.tryEndpoint = async (idx, path) => {
      const out = document.getElementById('out-' + idx);
      const key = document.getElementById('dev-key').value.trim();
      out.style.display = 'block';
      out.textContent = 'Fetching...';
      try {
        const res = await fetch(path, { headers: key ? { 'X-API-Key': key } : {} });
        const json = await res.json();
        out.textContent = 'HTTP ' + res.status + '\\n' + JSON.stringify(json, null, 2).slice(0, 1400);
      } catch (e) {
        out.textContent = e.message;
      }
    };
  </script>
</body>
</html>`;
}
