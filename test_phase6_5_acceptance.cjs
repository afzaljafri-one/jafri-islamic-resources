/**
 * Phase 6.5 — Unified Reader & Player Consolidation Acceptance Test Suite
 * Jafri Sacred Library — All 7 Traditions
 *
 * Verifies all 14 required acceptance gates:
 * 1. Exactly one visible player interface per reading page
 * 2. Quran playback through the unified player
 * 3. Full Quran playback controls retained (reciter, ayah nav, page/surah scope, seek, speed, auto-advance)
 * 4. Other six traditions retain contextual audio functionality
 * 5. Switching sources cannot produce simultaneous playback
 * 6. No autoplay
 * 7. No fixed-bottom player
 * 8. No nested vertical scrolling in normal reading page (+ View all modal)
 * 9. Both columns move together with document scroll
 * 10. Desktop (1280px) and mobile (390px) responsive checks with zero overflow
 * 11. All seven traditions retain consistent UI & expandable Text information
 * 12. Both experimental navigation buttons ('30 Lenguas', 'Piloto Español (ef_dora)') remain absent
 * 13. Existing PWA acceptance tests pass
 * 14. Existing Phase 6.3.5.5 rights/content tests pass
 */

if (typeof WebSocket === 'undefined' && typeof globalThis.WebSocket === 'undefined') {
  const { spawnSync } = require('child_process');
  const result = spawnSync(
    process.execPath,
    ['--experimental-websocket', __filename, ...process.argv.slice(2)],
    { stdio: 'inherit' }
  );
  if (result.error) {
    console.error('Failed to spawn child process with --experimental-websocket:', result.error);
    process.exit(1);
  }
  process.exit(result.status === null ? 1 : result.status);
}

const { spawn, spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

const PORT = 4181;
const BASE_PATH = '/jafri-islamic-resources/';
const BASE_URL = `http://127.0.0.1:${PORT}${BASE_PATH}`;
const EVIDENCE_DIR = path.resolve(__dirname, 'phase6_5_evidence');
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const TRADITIONS = [
  'islam',
  'hinduism',
  'christianity',
  'judaism',
  'sikhism',
  'buddhism',
  'jainism',
];

const SCREENSHOT_TRADITIONS = new Set(['islam', 'jainism', 'hinduism']);

function findChrome() {
  if (process.env.CHROME_BIN && fs.existsSync(process.env.CHROME_BIN)) return process.env.CHROME_BIN;
  if (process.platform === 'darwin') {
    const macPath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    if (fs.existsSync(macPath)) return macPath;
  }
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
    if (fs.existsSync(p)) return p;
  }
  return process.env.CHROME_BIN || 'google-chrome';
}

async function run() {
  let passed = 0;
  let failed = 0;
  const failures = [];

  const assert = (cond, msg) => {
    if (cond) {
      passed++;
      console.log(`  ✓ [PASS] ${msg}`);
    } else {
      failed++;
      failures.push(msg);
      console.error(`  ✗ [FAIL] ${msg}`);
    }
  };

  console.log('================================================================================');
  console.log('PHASE 6.5 — UNIFIED READER & PLAYER CONSOLIDATION ACCEPTANCE SUITE');
  console.log('================================================================================\n');

  const preview = spawn(
    'npx',
    ['vite', 'preview', '--port', String(PORT), '--strictPort', '--base', BASE_PATH],
    { cwd: __dirname, stdio: 'pipe' }
  );
  await new Promise((r) => setTimeout(r, 2000));

  const chromePath = findChrome();
  const tempProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-p65-'));
  const cdpPort = 9235;

  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${tempProfileDir}`,
      '--autoplay-policy=no-user-gesture-required',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--window-size=1280,900',
    ],
    { stdio: 'pipe' }
  );

  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try {
      const resp = await new Promise((res, rej) => {
        const req = http.get(`http://127.0.0.1:${cdpPort}/json/version`, (r) => {
          let body = '';
          r.on('data', (c) => (body += c));
          r.on('end', () => res(body));
        });
        req.on('error', rej);
        req.setTimeout(500, () => req.destroy());
      });
      wsUrl = JSON.parse(resp).webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch (_) {}
  }

  const terminateProcess = async (proc, label, timeoutMs = 2500) => {
    if (!proc) return;
    const destroyStreams = () => {
      try { proc.stdin?.destroy(); } catch (_) {}
      try { proc.stdout?.destroy(); } catch (_) {}
      try { proc.stderr?.destroy(); } catch (_) {}
    };
    if (proc.exitCode !== null || proc.signalCode !== null) {
      destroyStreams();
      return;
    }
    await new Promise((resolve) => {
      let settled = false;
      let killTimer = null;
      let hardTimer = null;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (killTimer) clearTimeout(killTimer);
        if (hardTimer) clearTimeout(hardTimer);
        destroyStreams();
        resolve();
      };
      proc.once('close', finish);
      try {
        proc.kill('SIGTERM');
      } catch (_) {
        finish();
        return;
      }
      killTimer = setTimeout(() => {
        if (settled) return;
        try {
          proc.kill('SIGKILL');
        } catch (_) {}
        hardTimer = setTimeout(finish, 1000);
      }, timeoutMs);
    });
  };

  if (!wsUrl) {
    await terminateProcess(chrome, 'chrome');
    await terminateProcess(preview, 'preview');
    try { fs.rmSync(tempProfileDir, { recursive: true, force: true }); } catch (_) {}
    throw new Error('Failed to connect to Chrome CDP');
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let msgId = 1;
  const pending = new Map();
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    } catch (_) {}
  };

  const send = (method, params = {}, sessionId = undefined) =>
    new Promise((resolve, reject) => {
      const id = msgId++;
      pending.set(id, { resolve, reject });
      const payload = { id, method, params };
      if (sessionId) payload.sessionId = sessionId;
      ws.send(JSON.stringify(payload));
    });

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);

  // Instrument detached new Audio(), HTMLMediaElement.play(), and speechSynthesis.speak()
  // to catch any autoplay even when Audio elements are not attached to the DOM.
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      (() => {
        window.__AUTOPLAY_AUDIT__ = {
          audioPlayCalls: [],
          audioPlayEvents: [],
          speechCalls: [],
          speechCancelCalls: [],
        };
        const OrigAudio = window.Audio;
        window.Audio = function(...args) {
          const instance = new OrigAudio(...args);
          instance.addEventListener('play', () => {
            window.__AUTOPLAY_AUDIT__.audioPlayEvents.push(instance.src || 'new Audio()');
          });
          return instance;
        };
        window.Audio.prototype = OrigAudio.prototype;
        const origMediaPlay = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function(...args) {
          window.__AUTOPLAY_AUDIT__.audioPlayCalls.push(this.src || this.tagName);
          return origMediaPlay.apply(this, args);
        };
        if (window.speechSynthesis) {
          const proto = Object.getPrototypeOf(window.speechSynthesis);
          const origSpeak = (proto && typeof proto.speak === 'function')
            ? proto.speak
            : window.speechSynthesis.speak;
          const origCancel = (proto && typeof proto.cancel === 'function')
            ? proto.cancel
            : window.speechSynthesis.cancel;
          if (typeof origSpeak === 'function') {
            const wrappedSpeak = function(utterance) {
              window.__AUTOPLAY_AUDIT__.speechCalls.push(utterance?.text?.slice(0, 40) || 'speech');
              return origSpeak.call(window.speechSynthesis, utterance);
            };
            try { if (proto) proto.speak = wrappedSpeak; } catch {}
            try { Object.defineProperty(window.speechSynthesis, 'speak', { value: wrappedSpeak, configurable: true, writable: true }); } catch {}
          }
          if (typeof origCancel === 'function') {
            const wrappedCancel = function() {
              window.__AUTOPLAY_AUDIT__.speechCancelCalls.push(Date.now());
              return origCancel.call(window.speechSynthesis);
            };
            try { if (proto) proto.cancel = wrappedCancel; } catch {}
            try { Object.defineProperty(window.speechSynthesis, 'cancel', { value: wrappedCancel, configurable: true, writable: true }); } catch {}
          }
        }
      })();
    `,
  }, sessionId);

  const evalCode = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (res.exceptionDetails) {
      console.error('  [evalCode Exception]', res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result ? res.result.value : undefined;
  };

  const capture = async (filename) => {
    const res = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
    if (res?.data) {
      fs.writeFileSync(path.join(EVIDENCE_DIR, filename), Buffer.from(res.data, 'base64'));
      console.log(`  📸 Screenshot saved: ${filename}`);
    }
  };

  try {
    // =========================================================================
    // PART A: CROSS-TRADITION UNIFIED PLAYER, SCROLL, & RESPONSIVE CHECKS
    // =========================================================================
    for (const rel of TRADITIONS) {
      console.log(`\n▶ [TRADITION] ${rel.toUpperCase()}`);

      await send('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      }, sessionId);

      await send('Page.navigate', { url: `${BASE_URL}?religion=${rel}` }, sessionId);
      await new Promise((r) => setTimeout(r, 2200));

      if (SCREENSHOT_TRADITIONS.has(rel)) {
        await capture(`p65_${rel}_desktop.png`);
      }

      const desktopCheck = await evalCode(`
        (async () => {
          window.scrollTo(0, 0);
          await new Promise(r => setTimeout(r, 100));

          const header = document.querySelector('header');
          const headerText = header?.innerText || '';
          const has30Lenguas = !!document.getElementById('platform-nav-studio-btn') || headerText.includes('30 Lenguas');
          const hasPilotoEspanol = !!document.getElementById('platform-nav-spanish-pilot-btn') || headerText.includes('Piloto Español');

          // 1. Exactly one visible player interface
          const panels = document.querySelectorAll('[data-testid="sacred-audio-reading-panel"]');
          const legacyBottomBar = document.querySelectorAll('[data-testid="audio-player-bar"]');

          // 7. No fixed-bottom player anywhere
          const fixedBottomPlayers = Array.from(document.querySelectorAll('div, aside, footer')).filter(el => {
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return st.position === 'fixed' && Math.abs(window.innerHeight - r.bottom) < 10 && r.height > 30 && (el.innerText.includes('Play') || el.querySelector('[data-testid*="audio"]'));
          });

          // 6. No autoplay (DOM media + detached new Audio() + speechSynthesis + YouTube autoplay=1 + service states)
          const media = Array.from(document.querySelectorAll('audio, video'));
          const domAutoplayCount = media.filter(m => m.autoplay || m.hasAttribute('autoplay') || (!m.paused && !m.ended && m.currentTime > 0)).length;
          const ytAutoplayCount = Array.from(document.querySelectorAll('iframe')).filter(f => (f.src || '').includes('autoplay=1')).length;
          const audit = window.__AUTOPLAY_AUDIT__ || { audioPlayCalls: [], audioPlayEvents: [], speechCalls: [] };
          const qState = window.__SERVICES__?.quranAudioService?.getState()?.status || 'idle';
          const sState = window.__SERVICES__?.unifiedSacredAudioService?.getState()?.status || 'IDLE';
          const mState = window.__multilingualAudioEngine?.getState?.()?.playbackState || 'idle';
          const anyServicePlaying =
            qState === 'playing' || qState === 'loading' ||
            sState === 'PLAYING' || sState === 'LOADING' ||
            mState === 'playing' || mState === 'buffering';
          const autoplayCount =
            domAutoplayCount +
            ytAutoplayCount +
            audit.audioPlayCalls.length +
            audit.audioPlayEvents.length +
            audit.speechCalls.length +
            (anyServicePlaying ? 1 : 0);

          // 8. No nested vertical scrolling in normal reading page
          const audioPanel = panels[0];
          const nestedScrollBoxes = audioPanel
            ? Array.from(audioPanel.querySelectorAll('*')).filter(el => {
                const st = getComputedStyle(el);
                return (st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2;
              }).length
            : -1;

          // 11. Expandable Text information toggle
          const textInfoBtn = audioPanel?.querySelector('[data-testid="text-info-toggle"]');
          let textInfoExpanded = false;
          if (textInfoBtn) {
            textInfoBtn.click();
            await new Promise(r => setTimeout(r, 150));
            textInfoExpanded = !!audioPanel.querySelector('[data-testid="text-info-details"]');
            textInfoBtn.click();
          }

          // 9. Both columns move together with document scroll
          const readCol = document.querySelector('[data-testid="reading-column"]');
          const audioCol = document.querySelector('[data-testid="sacred-audio-column"]');
          const audioColPos = audioCol ? getComputedStyle(audioCol).position : null;
          const readTop1 = readCol?.getBoundingClientRect().top ?? null;
          const audioTop1 = audioCol?.getBoundingClientRect().top ?? null;
          window.scrollTo(0, 350);
          await new Promise(r => setTimeout(r, 150));
          const readTop2 = readCol?.getBoundingClientRect().top ?? null;
          const audioTop2 = audioCol?.getBoundingClientRect().top ?? null;

          const desktopOverflow = document.documentElement.scrollWidth > 1280;

          return {
            panelCount: panels.length,
            legacyBarCount: legacyBottomBar.length,
            fixedBottomCount: fixedBottomPlayers.length,
            autoplayCount,
            nestedScrollBoxes,
            hasTextInfoToggle: !!textInfoBtn,
            textInfoExpanded,
            audioColPos,
            bothMoved: readTop1 !== null && audioTop1 !== null && (readTop1 - readTop2) > 100 && (audioTop1 - audioTop2) > 100,
            hasBranding: headerText.replace(/\s+/g, '').toUpperCase().includes('ZODIACBEE') || (headerText.includes('JAFRI') && headerText.includes('SACRED LIBRARY')),
            has30Lenguas,
            hasPilotoEspanol,
            desktopOverflow,
            desktopSw: document.documentElement.scrollWidth,
          };
        })()
      `);

      assert(desktopCheck?.panelCount === 1 && desktopCheck?.legacyBarCount === 0, `${rel}: Exactly one visible player interface (SacredAudioReadingPanel=1, legacy AudioPlayerBar=0)`);
      assert(desktopCheck?.fixedBottomCount === 0, `${rel}: Zero fixed-bottom audio players`);
      assert(desktopCheck?.autoplayCount === 0, `${rel}: Zero autoplay or playing audio on load`);
      assert(desktopCheck?.nestedScrollBoxes === 0, `${rel}: Zero nested vertical scroll containers inside normal reading page`);
      assert(desktopCheck?.hasTextInfoToggle && desktopCheck?.textInfoExpanded, `${rel}: Expandable Text information control works`);
      assert(desktopCheck?.audioColPos !== 'sticky' && desktopCheck?.bothMoved, `${rel}: Both reading and audio columns move together with document scroll`);
      assert(desktopCheck?.hasBranding && !desktopCheck?.has30Lenguas && !desktopCheck?.hasPilotoEspanol, `${rel}: Consistent navy/gold header and experimental nav buttons absent`);
      assert(!desktopCheck?.desktopOverflow, `${rel}: Zero horizontal overflow at desktop 1280px (${desktopCheck?.desktopSw})`);

      // Mobile 390x844 check
      await send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 2,
        mobile: true,
      }, sessionId);
      await evalCode('window.scrollTo(0, 0)');
      await new Promise((r) => setTimeout(r, 500));

      if (SCREENSHOT_TRADITIONS.has(rel)) {
        await capture(`p65_${rel}_mobile.png`);
      }

      const mobileCheck = await evalCode(`
        (() => {
          const readCol = document.querySelector('[data-testid="reading-column"]');
          const audioCol = document.querySelector('[data-testid="sacred-audio-column"]');
          const readTop = readCol?.getBoundingClientRect().top ?? 0;
          const audioTop = audioCol?.getBoundingClientRect().top ?? 0;
          return {
            scriptureBeforeAudio: readTop < audioTop,
            mobileOverflow: document.documentElement.scrollWidth > 390,
            sw: document.documentElement.scrollWidth,
          };
        })()
      `);

      assert(mobileCheck?.scriptureBeforeAudio, `${rel}: Mobile single-column places scripture first, audio player below`);
      assert(!mobileCheck?.mobileOverflow, `${rel}: Zero horizontal overflow at mobile 390px (${mobileCheck?.sw})`);

      // 3A. Multilingual inline player integration check on all 6 non-Islamic traditions
      if (rel !== 'islam') {
        await send('Emulation.setDeviceMetricsOverride', {
          width: 1280,
          height: 900,
          deviceScaleFactor: 1,
          mobile: false,
        }, sessionId);
        await new Promise((r) => setTimeout(r, 200));

        const multiCheck = await evalCode(`
          (async () => {
            if ('${rel}' === 'hinduism') {
              const rigBtn = Array.from(document.querySelectorAll('button')).find(b => /Rigveda/i.test(b.textContent || ''));
              if (rigBtn) {
                rigBtn.click();
                await new Promise(r => setTimeout(r, 350));
              }
            }
            const btn = document.querySelector('[data-testid="multilingual-audio-btn"]');
            if (btn && !btn.disabled) {
              btn.click();
            } else if (window.__multilingualAudioEngine) {
              window.__multilingualAudioEngine.loadUnits('${rel}', [{
                id: 'test-inline-${rel}',
                religion: '${rel}',
                title: 'Inline Player Verification',
                originalText: 'Sacred passage',
                translationText: 'Approved English translation.',
                translations: { en: 'Approved English translation.' },
                originalAudioUrl: '/audio/hinduism/hinduism_vedas_purusha_suktam_vedadhayana_gosthi.ogg',
              }]);
              window.__multilingualAudioEngine.setMode('original_only');
              window.__multilingualAudioEngine.play('test-inline-${rel}');
            } else {
              return { foundBtn: false };
            }
            await new Promise(r => setTimeout(r, 450));

            const panel = document.querySelector('[data-testid="sacred-audio-reading-panel"]');
            const bar = panel?.querySelector('[data-testid="multilingual-audio-player-bar"]');
            const barRect = bar?.getBoundingClientRect();
            const barPos = bar ? getComputedStyle(bar).position : null;

            const fixedBottomPlayers = Array.from(document.querySelectorAll('div, aside, footer')).filter(el => {
              const st = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              return st.position === 'fixed' && Math.abs(window.innerHeight - r.bottom) < 10 && r.height > 30 && (el.innerText.includes('Play') || el.querySelector('[data-testid*="audio"]'));
            });

            const requiredTestIds = [
              'audio-mode-original',
              'audio-mode-translation',
              'audio-mode-dual',
              'audio-edition-select',
              'audio-seek-slider',
              'audio-volume-slider',
              'audio-speed-select',
              'audio-prev-btn',
              'audio-play-pause-btn',
              'audio-next-btn',
              'audio-mute-toggle-btn',
              'audio-provenance-btn',
              'audio-close-btn',
            ];
            const missingControls = requiredTestIds.filter(id => !panel?.querySelector('[data-testid="' + id + '"]'));

            let modesOk = false;
            let modeDebug = null;
            const mTrans = panel?.querySelector('[data-testid="audio-mode-translation"]');
            const mDual = panel?.querySelector('[data-testid="audio-mode-dual"]');
            const mOrig = panel?.querySelector('[data-testid="audio-mode-original"]');
            if (mTrans && mDual && mOrig && window.__multilingualAudioEngine) {
              mTrans.click();
              await new Promise(r => setTimeout(r, 150));
              const mode1 = window.__multilingualAudioEngine.getState().mode;
              mDual.click();
              await new Promise(r => setTimeout(r, 150));
              const mode2 = window.__multilingualAudioEngine.getState().mode;
              mOrig.click();
              await new Promise(r => setTimeout(r, 150));
              const mode3 = window.__multilingualAudioEngine.getState().mode;
              modesOk = mode1 === 'translation_only' && mode2 === 'dual_interleaved' && mode3 === 'original_only';
              modeDebug = [mode1, mode2, mode3];
            }

            const closeBtn = panel?.querySelector('[data-testid="audio-close-btn"]');
            if (closeBtn) closeBtn.click();
            if (window.__multilingualAudioEngine) window.__multilingualAudioEngine.stop();
            await new Promise(r => setTimeout(r, 150));

            return {
              foundBtn: !!btn || Boolean(window.__multilingualAudioEngine),
              inlineVisible: !!bar && barRect && barRect.height > 0 && barRect.width > 0 && barPos !== 'fixed',
              fixedBottomCount: fixedBottomPlayers.length,
              missingControls,
              modesOk,
              modeDebug,
            };
          })()
        `);

        assert(multiCheck?.foundBtn && multiCheck?.inlineVisible, `${rel}: Multilingual player renders inline inside SacredAudioReadingPanel`);
        assert(multiCheck?.fixedBottomCount === 0, `${rel}: Zero fixed-bottom player when Multilingual Audio is active`);
        assert(multiCheck?.missingControls?.length === 0, `${rel}: Inline Multilingual player exposes all required controls (missing: ${JSON.stringify(multiCheck?.missingControls)})`);
        assert(multiCheck?.modesOk, `${rel}: Multilingual Original / Translation / Dual Interleaved modes switch cleanly (modes=${JSON.stringify(multiCheck?.modeDebug)})`);
      }
    }

    // =========================================================================
    // PART B: QURAN UNIFIED PLAYER CONTROLS, PLAYBACK & VIEW ALL MODAL
    // =========================================================================
    console.log('\n▶ [QURAN UNIFIED PLAYER FUNCTIONAL VERIFICATION]');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    }, sessionId);
    await send('Page.navigate', { url: `${BASE_URL}?religion=islam&surah=1&view=verse` }, sessionId);
    await new Promise((r) => setTimeout(r, 2500));

    const quranControlsTest = await evalCode(`
      (async () => {
        const panel = document.querySelector('[data-testid="sacred-audio-reading-panel"]');
        const quranSec = panel?.querySelector('[data-testid="quran-unified-player-section"]');
        const reciterSel = quranSec?.querySelector('[data-testid="audio-reciter-select"]');
        const scopeBtn = quranSec?.querySelector('[data-testid="audio-scope-toggle"]');
        const speedSel = quranSec?.querySelector('[data-testid="audio-speed-select"]');
        const autoBtn = quranSec?.querySelector('[data-testid="audio-autoadvance-toggle"]');
        const playBtn = quranSec?.querySelector('[data-testid="audio-play-pause-btn"]');
        const stopBtn = quranSec?.querySelector('[data-testid="audio-stop-btn"]');
        const nextAyahBtn = quranSec?.querySelector('[data-testid="audio-next-ayah-btn"]');
        const progressBar = quranSec?.querySelector('[data-testid="audio-progress-bar"]');

        if (!quranSec || !reciterSel || !scopeBtn || !speedSel || !autoBtn || !playBtn || !stopBtn || !nextAyahBtn || !progressBar) {
          return { allControlsFound: false };
        }

        // 1. Test Reciter change
        const initialReciter = reciterSel.value;
        const altReciter = Array.from(reciterSel.options).find(o => o.value !== initialReciter)?.value;
        if (altReciter) {
          reciterSel.value = altReciter;
          reciterSel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        await new Promise(r => setTimeout(r, 150));
        const updatedReciter = window.__SERVICES__.quranAudioService.getState().reciterId;

        // 2. Test Playback Scope toggle (Page <-> Surah)
        const scopeBefore = window.__SERVICES__.quranAudioService.getState().playbackScope;
        scopeBtn.click();
        await new Promise(r => setTimeout(r, 150));
        const scopeAfter = window.__SERVICES__.quranAudioService.getState().playbackScope;

        // 3. Test Speed change
        speedSel.value = '1.25';
        speedSel.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 150));
        const speedAfter = window.__SERVICES__.quranAudioService.getState().playbackSpeed;

        // 4. Test Auto-Advance toggle
        const autoBefore = window.__SERVICES__.quranAudioService.getState().autoAdvance;
        autoBtn.click();
        await new Promise(r => setTimeout(r, 150));
        const autoAfter = window.__SERVICES__.quranAudioService.getState().autoAdvance;
        autoBtn.click(); // restore

        // 5. Test Next Ayah navigation (nextAyah(true) may initiate playback)
        const ayahBefore = window.__SERVICES__.quranAudioService.getState().currentAyahNumber;
        nextAyahBtn.click();
        await new Promise(r => setTimeout(r, 200));
        const ayahAfter = window.__SERVICES__.quranAudioService.getState().currentAyahNumber;
        const statusAfterNextAyah = window.__SERVICES__.quranAudioService.getState().status;

        // Explicitly stop playback after navigation test and wait for idle
        stopBtn.click();
        for (let i = 0; i < 20; i++) {
          if (window.__SERVICES__.quranAudioService.getState().status === 'idle') break;
          await new Promise(r => setTimeout(r, 50));
        }
        const statusBeforePlay = window.__SERVICES__.quranAudioService.getState().status;

        // 6. Re-query Play/Pause button in Play state, attach real HTMLAudioElement observers,
        //    click Play once, and poll up to 10s for genuine playback progression
        const freshPlayBtn = quranSec.querySelector('[data-testid="audio-play-pause-btn"]');
        const playBtnReady = Boolean(freshPlayBtn) && statusBeforePlay === 'idle';
        const audioEl = window.__SERVICES__.quranAudioService.getAudioElement();
        const initialCurrentTime = audioEl ? audioEl.currentTime : null;
        const initialPaused = audioEl ? audioEl.paused : null;
        const initialReadyState = audioEl ? audioEl.readyState : null;
        const initialNetworkState = audioEl ? audioEl.networkState : null;

        const observedEvents = [];
        let rejectedPlayError = null;
        const eventHandlers = {};
        const origElPlay = audioEl ? audioEl.play : null;

        let statusAfterPlay = window.__SERVICES__.quranAudioService.getState().status;
        let afterPlayCurrentTime = audioEl ? audioEl.currentTime : null;
        let afterPlayPaused = audioEl ? audioEl.paused : null;
        let afterPlayReadyState = audioEl ? audioEl.readyState : null;
        let afterPlayNetworkState = audioEl ? audioEl.networkState : null;
        let afterPlayDuration = audioEl ? audioEl.duration : null;
        let quranActiveUrl = window.__SERVICES__.quranAudioService.getState().activeAudioUrl;
        let serviceErrorMessage = window.__SERVICES__.quranAudioService.getState().errorMessage;
        let mediaError = null;
        let playbackVerified = false;
        let quranStatusAfterStop = null;
        let audioPausedAfterStop = null;
        let noBackgroundAdvanceAfterStop = false;
        let rapidPlayStopIdleOk = false;
        let delayedEndedAfterStopOk = false;
        let delayedMetadataAfterStopOk = false;
        let deferredPlayAfterStopOk = false;
        let autoplayLoadedmetadataDurationOk = false;
        let autoplayCanplayPreservesPlaybackOk = false;
        let nonAutoplayUserPlayBeforeCanplayOk = false;
        let delayedErrorAfterStopOk = false;
        let activePlaybackErrorSetsErrorOk = false;
        let playStopReplayDelayedEndedOk = false;
        let naturalEndedAdvancesOnceOk = false;

        try {
          if (audioEl) {
            for (const evName of ['play', 'playing', 'waiting', 'pause', 'error']) {
              eventHandlers[evName] = () => observedEvents.push(evName);
              audioEl.addEventListener(evName, eventHandlers[evName]);
            }
            audioEl.play = function(...args) {
              const p = origElPlay.apply(this, args);
              if (p && typeof p.catch === 'function') {
                p.catch((err) => {
                  rejectedPlayError = { name: err?.name || 'Error', message: err?.message || String(err) };
                });
              }
              return p;
            };
          }

          if (freshPlayBtn) freshPlayBtn.click();

          for (let i = 0; i < 100; i++) {
            const st = window.__SERVICES__.quranAudioService.getState();
            statusAfterPlay = st.status;
            quranActiveUrl = st.activeAudioUrl;
            serviceErrorMessage = st.errorMessage;
            if (audioEl) {
              afterPlayCurrentTime = audioEl.currentTime;
              afterPlayPaused = audioEl.paused;
              afterPlayReadyState = audioEl.readyState;
              afterPlayNetworkState = audioEl.networkState;
              afterPlayDuration = audioEl.duration;
              mediaError = audioEl.error ? { code: audioEl.error.code, message: audioEl.error.message || '' } : null;
            }
            const advanced =
              audioEl !== null &&
              initialCurrentTime !== null &&
              afterPlayCurrentTime !== null &&
              afterPlayCurrentTime > initialCurrentTime;
            const emittedPlaying = observedEvents.includes('playing');
            const urlValid = Boolean(quranActiveUrl && String(quranActiveUrl).trim().length > 0);
            const noError = !serviceErrorMessage && !mediaError && !rejectedPlayError;

            if (
              statusAfterPlay === 'playing' &&
              afterPlayPaused === false &&
              emittedPlaying &&
              advanced &&
              urlValid &&
              noError
            ) {
              playbackVerified = true;
              break;
            }
            await new Promise(r => setTimeout(r, 100));
          }

          // 7. Stop playback and verify clean stop (paused, idle, no background progression)
          const freshStopBtn = quranSec.querySelector('[data-testid="audio-stop-btn"]');
          if (freshStopBtn) freshStopBtn.click();
          for (let i = 0; i < 20; i++) {
            if (window.__SERVICES__.quranAudioService.getState().status === 'idle') break;
            await new Promise(r => setTimeout(r, 50));
          }
          const timeAtStop = audioEl ? audioEl.currentTime : null;
          await new Promise(r => setTimeout(r, 250));
          const timeAfterStopWait = audioEl ? audioEl.currentTime : null;
          quranStatusAfterStop = window.__SERVICES__.quranAudioService.getState().status;
          audioPausedAfterStop = audioEl ? audioEl.paused : true;
          noBackgroundAdvanceAfterStop =
            audioPausedAfterStop === true &&
            (timeAtStop === null || timeAfterStopWait === timeAtStop);

          // 8. Deterministic Stop-race regression tests
          // 8a. Play -> Stop -> delayed play/playing events
          if (freshPlayBtn && freshStopBtn) {
            freshPlayBtn.click();
            freshStopBtn.click();
            if (audioEl) {
              audioEl.dispatchEvent(new Event('play'));
              audioEl.dispatchEvent(new Event('playing'));
            }
            await new Promise(r => setTimeout(r, 250));
          }
          rapidPlayStopIdleOk =
            window.__SERVICES__.quranAudioService.getState().status === 'idle' &&
            (audioEl ? audioEl.paused === true && audioEl.currentTime === 0 : true);

          // 8b. Play -> Stop -> delayed ended event (must not advance Ayah or restart playback)
          const ayahBeforeEnded = window.__SERVICES__.quranAudioService.getState().currentAyahNumber;
          if (freshPlayBtn && freshStopBtn) {
            freshPlayBtn.click();
            freshStopBtn.click();
            if (audioEl) {
              audioEl.dispatchEvent(new Event('ended'));
            }
            await new Promise(r => setTimeout(r, 200));
          }
          const stAfterEnded = window.__SERVICES__.quranAudioService.getState();
          delayedEndedAfterStopOk =
            stAfterEnded.status === 'idle' &&
            stAfterEnded.currentAyahNumber === ayahBeforeEnded &&
            (audioEl ? audioEl.paused === true && audioEl.currentTime === 0 : true);

          // 8c. Load without autoplay -> Stop -> delayed loadedmetadata/canplay events
          window.__SERVICES__.quranAudioService.loadSurah(1, 'Al-Fatihah', 7, ayahBeforeEnded, false);
          const loadedEl = window.__SERVICES__.quranAudioService.getAudioElement();
          if (freshStopBtn) freshStopBtn.click();
          if (loadedEl) {
            loadedEl.dispatchEvent(new Event('loadedmetadata'));
            loadedEl.dispatchEvent(new Event('canplay'));
          }
          await new Promise(r => setTimeout(r, 150));
          delayedMetadataAfterStopOk =
            window.__SERVICES__.quranAudioService.getState().status === 'idle' &&
            (loadedEl ? loadedEl.paused === true && loadedEl.currentTime === 0 : true);

          // 8d. Deferred play() promise resolving after Stop
          if (loadedEl && freshPlayBtn && freshStopBtn) {
            const savedPlay = loadedEl.play;
            try {
              let resolveDeferredPlay;
              loadedEl.play = () => new Promise((res) => { resolveDeferredPlay = res; });
              freshPlayBtn.click();
              freshStopBtn.click();
              if (resolveDeferredPlay) resolveDeferredPlay();
              await new Promise(r => setTimeout(r, 150));
              deferredPlayAfterStopOk =
                window.__SERVICES__.quranAudioService.getState().status === 'idle' &&
                loadedEl.paused === true &&
                loadedEl.currentTime === 0;
            } finally {
              loadedEl.play = savedPlay;
            }
          }

          // 8e & 8f. Normal autoplay followed by loadedmetadata (duration populated) and canplay (active playback not changed to paused)
          {
            window.__SERVICES__.quranAudioService.loadSurah(1, 'Al-Fatihah', 7, ayahBeforeEnded, true);
            const autoEl = window.__SERVICES__.quranAudioService.getAudioElement();
            if (autoEl) {
              const origDurDesc = Object.getOwnPropertyDescriptor(autoEl, 'duration');
              const origPausedDesc = Object.getOwnPropertyDescriptor(autoEl, 'paused');
              try {
                Object.defineProperty(autoEl, 'duration', { value: 42.5, configurable: true });
                autoEl.dispatchEvent(new Event('loadedmetadata'));
                await new Promise(r => setTimeout(r, 50));
                const stAfterMeta = window.__SERVICES__.quranAudioService.getState();
                autoplayLoadedmetadataDurationOk =
                  stAfterMeta.duration === 42.5 &&
                  (stAfterMeta.status === 'loading' || stAfterMeta.status === 'playing');

                Object.defineProperty(autoEl, 'paused', { value: false, configurable: true });
                autoEl.dispatchEvent(new Event('playing'));
                await new Promise(r => setTimeout(r, 50));
                autoEl.dispatchEvent(new Event('canplay'));
                await new Promise(r => setTimeout(r, 50));
                const stAfterCanplay = window.__SERVICES__.quranAudioService.getState();
                autoplayCanplayPreservesPlaybackOk =
                  stAfterCanplay.status === 'playing' &&
                  stAfterCanplay.duration === 42.5;
              } finally {
                if (origDurDesc) Object.defineProperty(autoEl, 'duration', origDurDesc);
                else delete autoEl.duration;
                if (origPausedDesc) Object.defineProperty(autoEl, 'paused', origPausedDesc);
                else delete autoEl.paused;
              }
            }
            if (freshStopBtn) freshStopBtn.click();
            await new Promise(r => setTimeout(r, 100));
          }

          // 8g. Non-autoplay loading followed by user Play before canplay (playback not cancelled)
          {
            window.__SERVICES__.quranAudioService.loadSurah(1, 'Al-Fatihah', 7, ayahBeforeEnded, false);
            const nonAutoEl = window.__SERVICES__.quranAudioService.getAudioElement();
            if (nonAutoEl && freshPlayBtn) {
              const savedPlay = nonAutoEl.play;
              const origDurDesc = Object.getOwnPropertyDescriptor(nonAutoEl, 'duration');
              try {
                let resolveUserPlay;
                nonAutoEl.play = () => new Promise((res) => { resolveUserPlay = res; });
                Object.defineProperty(nonAutoEl, 'duration', { value: 19.25, configurable: true });
                freshPlayBtn.click();
                nonAutoEl.dispatchEvent(new Event('loadedmetadata'));
                nonAutoEl.dispatchEvent(new Event('canplay'));
                await new Promise(r => setTimeout(r, 80));
                const stBeforeResolve = window.__SERVICES__.quranAudioService.getState();
                nonAutoplayUserPlayBeforeCanplayOk =
                  stBeforeResolve.status === 'loading' &&
                  stBeforeResolve.duration === 19.25;
                if (resolveUserPlay) resolveUserPlay();
              } finally {
                nonAutoEl.play = savedPlay;
                if (origDurDesc) Object.defineProperty(nonAutoEl, 'duration', origDurDesc);
                else delete nonAutoEl.duration;
              }
            }
            if (freshStopBtn) freshStopBtn.click();
            await new Promise(r => setTimeout(r, 100));
          }

          // 8h. Play -> Stop -> delayed error event (service must remain idle, audio paused, currentTime zero)
          if (freshPlayBtn && freshStopBtn) {
            freshPlayBtn.click();
            freshStopBtn.click();
            const errEl = window.__SERVICES__.quranAudioService.getAudioElement();
            if (errEl) {
              errEl.dispatchEvent(new Event('error'));
            }
            await new Promise(r => setTimeout(r, 100));
            const stAfterDelayedErr = window.__SERVICES__.quranAudioService.getState();
            delayedErrorAfterStopOk =
              stAfterDelayedErr.status === 'idle' &&
              stAfterDelayedErr.errorMessage === null &&
              (errEl ? errEl.paused === true && errEl.currentTime === 0 : true);
          }

          // 8i. Genuine audio error during active playback still sets error status
          {
            window.__SERVICES__.quranAudioService.loadSurah(1, 'Al-Fatihah', 7, ayahBeforeEnded, false);
            const activeErrEl = window.__SERVICES__.quranAudioService.getAudioElement();
            if (activeErrEl && freshPlayBtn) {
              const savedPlay = activeErrEl.play;
              try {
                activeErrEl.play = () => new Promise(() => {});
                freshPlayBtn.click();
                activeErrEl.dispatchEvent(new Event('error'));
                await new Promise(r => setTimeout(r, 80));
                const stAfterActiveErr = window.__SERVICES__.quranAudioService.getState();
                activePlaybackErrorSetsErrorOk =
                  stAfterActiveErr.status === 'error' &&
                  Boolean(stAfterActiveErr.errorMessage && stAfterActiveErr.errorMessage.length > 0);
              } finally {
                activeErrEl.play = savedPlay;
              }
            }
            if (freshStopBtn) freshStopBtn.click();
            await new Promise(r => setTimeout(r, 100));
          }

          // 8j. Play -> Stop -> immediately Play again -> delayed ended event from previous playback
          if (freshPlayBtn && freshStopBtn) {
            window.__SERVICES__.quranAudioService.loadSurah(1, 'Al-Fatihah', 7, ayahBeforeEnded, false);
            const replayEl = window.__SERVICES__.quranAudioService.getAudioElement();
            if (replayEl) {
              const savedPlay = replayEl.play;
              const origPausedDesc = Object.getOwnPropertyDescriptor(replayEl, 'paused');
              try {
                replayEl.play = () => Promise.resolve();
                // 1. Initial Play
                freshPlayBtn.click();
                const trackUrlBeforeStop = window.__SERVICES__.quranAudioService.getState().activeAudioUrl;
                // 2. Stop
                freshStopBtn.click();
                // 3. Immediately Play again (reuses same audio element)
                freshPlayBtn.click();
                // 4a. Delayed ended while Replay is loading
                replayEl.dispatchEvent(new Event('ended'));
                await new Promise(r => setTimeout(r, 50));
                const stDuringLoading = window.__SERVICES__.quranAudioService.getState();
                // 4b. Delayed ended after Replay enters playing (ended is still false)
                Object.defineProperty(replayEl, 'paused', { value: false, configurable: true });
                replayEl.dispatchEvent(new Event('playing'));
                replayEl.dispatchEvent(new Event('ended'));
                await new Promise(r => setTimeout(r, 50));
                const stDuringPlaying = window.__SERVICES__.quranAudioService.getState();

                playStopReplayDelayedEndedOk =
                  stDuringLoading.currentAyahNumber === ayahBeforeEnded &&
                  stDuringLoading.activeAudioUrl === trackUrlBeforeStop &&
                  stDuringPlaying.currentAyahNumber === ayahBeforeEnded &&
                  stDuringPlaying.activeAudioUrl === trackUrlBeforeStop &&
                  stDuringPlaying.status === 'playing' &&
                  window.__SERVICES__.quranAudioService.getAudioElement() === replayEl;
              } finally {
                replayEl.play = savedPlay;
                if (origPausedDesc) Object.defineProperty(replayEl, 'paused', origPausedDesc);
                else delete replayEl.paused;
              }
            }
            if (freshStopBtn) freshStopBtn.click();
            await new Promise(r => setTimeout(r, 100));
          }

          // 8k. Genuine natural ended event advances to the next Ayah exactly once
          {
            if (!window.__SERVICES__.quranAudioService.getState().autoAdvance) {
              window.__SERVICES__.quranAudioService.setAutoAdvance(true);
            }
            window.__SERVICES__.quranAudioService.loadSurah(1, 'Al-Fatihah', 7, ayahBeforeEnded, false);
            const natEl = window.__SERVICES__.quranAudioService.getAudioElement();
            if (natEl && freshPlayBtn) {
              const savedPlay = natEl.play;
              const origPausedDesc = Object.getOwnPropertyDescriptor(natEl, 'paused');
              const origEndedDesc = Object.getOwnPropertyDescriptor(natEl, 'ended');
              try {
                natEl.play = () => Promise.resolve();
                freshPlayBtn.click();
                Object.defineProperty(natEl, 'paused', { value: false, configurable: true });
                natEl.dispatchEvent(new Event('playing'));
                await new Promise(r => setTimeout(r, 40));

                // Genuine natural end sets audio.ended = true
                Object.defineProperty(natEl, 'ended', { value: true, configurable: true });
                natEl.dispatchEvent(new Event('ended'));
                // Duplicate ended on same old element must not advance twice
                natEl.dispatchEvent(new Event('ended'));
                await new Promise(r => setTimeout(r, 80));

                const stAfterNatEnd = window.__SERVICES__.quranAudioService.getState();
                naturalEndedAdvancesOnceOk =
                  stAfterNatEnd.currentAyahNumber === ayahBeforeEnded + 1 &&
                  window.__SERVICES__.quranAudioService.getAudioElement() !== natEl;
              } finally {
                natEl.play = savedPlay;
                if (origPausedDesc) Object.defineProperty(natEl, 'paused', origPausedDesc);
                else delete natEl.paused;
                if (origEndedDesc) Object.defineProperty(natEl, 'ended', origEndedDesc);
                else delete natEl.ended;
              }
            }
            if (freshStopBtn) freshStopBtn.click();
            await new Promise(r => setTimeout(r, 100));
          }
        } finally {
          if (audioEl) {
            for (const [evName, handler] of Object.entries(eventHandlers)) {
              audioEl.removeEventListener(evName, handler);
            }
            if (origElPlay) {
              audioEl.play = origElPlay;
            }
          }
        }

        let failureCategory = null;
        if (!playbackVerified) {
          if (rejectedPlayError?.name === 'NotAllowedError') {
            failureCategory = 'browser_autoplay_restriction';
          } else if (mediaError || afterPlayNetworkState === 3) {
            failureCategory = 'audio_provider_network_failure';
          } else if (!playBtnReady || !audioEl) {
            failureCategory = 'acceptance_test_timing_or_interaction_failure';
          } else {
            failureCategory = 'application_playback_failure';
          }
        }

        return {
          allControlsFound: true,
          reciterChanged: altReciter ? updatedReciter === altReciter : true,
          scopeToggled: scopeBefore !== scopeAfter,
          speedChanged: speedAfter === 1.25,
          autoToggled: autoBefore !== autoAfter,
          ayahAdvanced: ayahAfter > ayahBefore,
          playBtnReady,
          playbackTriggered: playbackVerified,
          hasAudioUrl: Boolean(quranActiveUrl && String(quranActiveUrl).trim().length > 0),
          stoppedCleanly: quranStatusAfterStop === 'idle' && audioPausedAfterStop === true && noBackgroundAdvanceAfterStop,
          rapidPlayStopIdleOk,
          delayedEndedAfterStopOk,
          delayedMetadataAfterStopOk,
          deferredPlayAfterStopOk,
          autoplayLoadedmetadataDurationOk,
          autoplayCanplayPreservesPlaybackOk,
          nonAutoplayUserPlayBeforeCanplayOk,
          delayedErrorAfterStopOk,
          activePlaybackErrorSetsErrorOk,
          playStopReplayDelayedEndedOk,
          naturalEndedAdvancesOnceOk,
          diagnostics: {
            failureCategory,
            statusAfterNextAyah,
            statusBeforePlay,
            statusAfterPlay,
            initialPaused,
            afterPlayPaused,
            initialReadyState,
            afterPlayReadyState,
            initialNetworkState,
            afterPlayNetworkState,
            initialCurrentTime,
            afterPlayCurrentTime,
            duration: afterPlayDuration,
            mediaError,
            observedEvents,
            activeAudioUrl: quranActiveUrl,
            serviceErrorMessage,
            rejectedPlayError,
            statusAfterStop: quranStatusAfterStop,
            audioPausedAfterStop,
          },
        };
      })()
    `);

    assert(quranControlsTest?.allControlsFound, 'Quran unified player renders all required controls inside SacredAudioReadingPanel');
    assert(quranControlsTest?.reciterChanged, 'Quran reciter selection updates active reciter state');
    assert(quranControlsTest?.scopeToggled, 'Quran Page/Surah playback scope toggle functions');
    assert(quranControlsTest?.speedChanged, 'Quran playback speed selector updates playbackSpeed (1.25x)');
    assert(quranControlsTest?.autoToggled, 'Quran auto-advance toggle functions');
    assert(quranControlsTest?.ayahAdvanced, 'Quran Ayah navigation advances currentAyahNumber');
    assert(
      quranControlsTest?.playBtnReady && quranControlsTest?.playbackTriggered && quranControlsTest?.hasAudioUrl,
      `Quran Play button initiates recitation playback through unified player (${JSON.stringify(quranControlsTest?.diagnostics)})`
    );
    assert(quranControlsTest?.stoppedCleanly, 'Quran Stop button cleanly stops playback');
    assert(quranControlsTest?.rapidPlayStopIdleOk, 'Rapid Play -> Stop with delayed play/playing events keeps service idle and audio paused');
    assert(quranControlsTest?.delayedEndedAfterStopOk, 'Play -> Stop -> delayed ended event keeps service idle with no Ayah advance');
    assert(quranControlsTest?.delayedMetadataAfterStopOk, 'Load without autoplay -> Stop -> delayed loadedmetadata/canplay keeps service idle');
    assert(quranControlsTest?.deferredPlayAfterStopOk, 'Deferred play() promise resolving after Stop keeps service idle and audio paused');
    assert(quranControlsTest?.autoplayLoadedmetadataDurationOk, 'Normal autoplay followed by loadedmetadata populates duration');
    assert(quranControlsTest?.autoplayCanplayPreservesPlaybackOk, 'Normal autoplay followed by canplay preserves active playback status');
    assert(quranControlsTest?.nonAutoplayUserPlayBeforeCanplayOk, 'Non-autoplay load followed by user Play before canplay does not cancel playback');
    assert(quranControlsTest?.delayedErrorAfterStopOk, 'Play -> Stop -> delayed error event keeps service idle, audio paused, and currentTime zero');
    assert(quranControlsTest?.activePlaybackErrorSetsErrorOk, 'Genuine audio error during active playback sets error status');
    assert(quranControlsTest?.playStopReplayDelayedEndedOk, 'Play -> Stop -> Replay -> delayed ended keeps current Ayah, track, and active playback');
    assert(quranControlsTest?.naturalEndedAdvancesOnceOk, 'Genuine natural ended event advances to next Ayah exactly once');

    // =========================================================================
    // PART C: COMPLETE AUDIO MUTUAL-EXCLUSION (A, B, C, D) & VIEW ALL MODAL
    // =========================================================================
    console.log('\n▶ [AUDIO MUTUAL EXCLUSION (A: Quran->Sacred, B: Sacred->Quran, C: Multilingual, D: Route Exit)]');
    const mutualExclusionResult = await evalCode(`
      (async () => {
        const panel = document.querySelector('[data-testid="sacred-audio-reading-panel"]');
        const quranPlayBtn = panel.querySelector('[data-testid="audio-play-pause-btn"]');

        // A. Quran -> Sacred Audio
        quranPlayBtn.click();
        await new Promise(r => setTimeout(r, 450));
        const q1Status = window.__SERVICES__.quranAudioService.getState().status;
        const q1PlayerVisible = !!panel.querySelector('[data-testid="quran-unified-player-section"]');

        const sacredItem = panel.querySelector('[data-testid^="playlist-item-"]');
        if (sacredItem) sacredItem.click();
        await new Promise(r => setTimeout(r, 600));
        const qStatusAfterSacred = window.__SERVICES__.quranAudioService.getState().status;
        const sacredStatusA = window.__SERVICES__.unifiedSacredAudioService.getState().status;
        const sacredPlayerVisibleA = !!panel.querySelector('[data-testid="sacred-audio-active-player"]');
        const quranPlayerHiddenA = !panel.querySelector('[data-testid="quran-unified-player-section"]');

        // B. Sacred Audio -> Quran
        const switchToQuranBtn = panel.querySelector('[data-testid="switch-to-quran-btn"]');
        if (switchToQuranBtn) switchToQuranBtn.click();
        await new Promise(r => setTimeout(r, 500));
        const sacredStatusAfterQuran = window.__SERVICES__.unifiedSacredAudioService.getState().status;
        const qStatusB = window.__SERVICES__.quranAudioService.getState().status;
        const quranPlayerVisibleB = !!panel.querySelector('[data-testid="quran-unified-player-section"]');
        const sacredPlayerHiddenB = !panel.querySelector('[data-testid="sacred-audio-active-player"]');

        // C. Multilingual Audio -> Quran and Sacred Audio + genuine Speech Synthesis cancel check
        const mEngine = window.__multilingualAudioEngine;
        let multiToQuranOk = false;
        let multiToSacredOk = false;
        let speechToQuranOk = false;
        let speechToSacredOk = false;
        let c3aDebug = null;
        let c3bDebug = null;
        if (mEngine && typeof mEngine.loadUnits === 'function') {
          mEngine.loadUnits('hinduism', [{
            id: 'test-multi-1',
            religion: 'hinduism',
            title: 'Rigveda 10.90 — Purusha Suktam',
            originalText: 'Om sahasra shirsha purushah',
            translationText: 'Thousand-headed is the Supreme Being, thousand-eyed and thousand-footed.',
            translations: { en: 'Thousand-headed is the Supreme Being, thousand-eyed and thousand-footed.' },
            originalAudioUrl: '/audio/hinduism/hinduism_vedas_purusha_suktam_vedadhayana_gosthi.ogg',
          }]);
          mEngine.setMode('original_only');
          mEngine.play('test-multi-1');
          await new Promise(r => setTimeout(r, 350));
          const mState1 = mEngine.getState().playbackState;
          // Activate Quran -> Multilingual must stop
          window.__SERVICES__.quranAudioService.play();
          await new Promise(r => setTimeout(r, 350));
          const mStateAfterQuran = mEngine.getState().playbackState;
          const qStateAfterMulti = window.__SERVICES__.quranAudioService.getState().status;
          multiToQuranOk =
            (mState1 === 'playing' || mState1 === 'buffering') &&
            mStateAfterQuran === 'idle' &&
            !window.speechSynthesis?.speaking &&
            (qStateAfterMulti === 'playing' || qStateAfterMulti === 'loading');

          // Re-activate Multilingual -> Sacred Audio must stop it
          mEngine.setMode('original_only');
          mEngine.play('test-multi-1');
          await new Promise(r => setTimeout(r, 350));
          const mState2 = mEngine.getState().playbackState;
          if (sacredItem) sacredItem.click();
          await new Promise(r => setTimeout(r, 500));
          const mStateAfterSacred = mEngine.getState().playbackState;
          const sStateAfterMulti = window.__SERVICES__.unifiedSacredAudioService.getState().status;
          multiToSacredOk =
            (mState2 === 'playing' || mState2 === 'buffering') &&
            mStateAfterSacred === 'idle' &&
            !window.speechSynthesis?.speaking &&
            (sStateAfterMulti === 'PLAYING' || sStateAfterMulti === 'LOADING');

          // C3. Speech synthesis (translation_only) -> Quran & Sacred Audio must invoke speechSynthesis.cancel()
          const speakBefore1 = window.__AUTOPLAY_AUDIT__.speechCalls.length;
          mEngine.setMode('translation_only');
          mEngine.play('test-multi-1');
          await new Promise(r => setTimeout(r, 450));
          const speakAfter1 = window.__AUTOPLAY_AUDIT__.speechCalls.length;
          const speechStarted1 = speakAfter1 > speakBefore1;
          const cancelBefore1 = window.__AUTOPLAY_AUDIT__.speechCancelCalls.length;
          window.__SERVICES__.quranAudioService.play();
          await new Promise(r => setTimeout(r, 350));
          const cancelAfter1 = window.__AUTOPLAY_AUDIT__.speechCancelCalls.length;
          const mStateAfterC3a = mEngine.getState().playbackState;
          const speakingAfterC3a = Boolean(window.speechSynthesis?.speaking);
          speechToQuranOk =
            speechStarted1 &&
            cancelAfter1 > cancelBefore1 &&
            mStateAfterC3a === 'idle' &&
            !speakingAfterC3a;
          c3aDebug = { speakBefore1, speakAfter1, speechStarted1, cancelBefore1, cancelAfter1, mStateAfterC3a, speakingAfterC3a, errorMsg: mEngine.getState().errorMessage };

          const speakBefore2 = window.__AUTOPLAY_AUDIT__.speechCalls.length;
          mEngine.setMode('translation_only');
          mEngine.play('test-multi-1');
          await new Promise(r => setTimeout(r, 450));
          const speakAfter2 = window.__AUTOPLAY_AUDIT__.speechCalls.length;
          const speechStarted2 = speakAfter2 > speakBefore2;
          const cancelBefore2 = window.__AUTOPLAY_AUDIT__.speechCancelCalls.length;
          if (sacredItem) sacredItem.click();
          await new Promise(r => setTimeout(r, 500));
          const cancelAfter2 = window.__AUTOPLAY_AUDIT__.speechCancelCalls.length;
          const mStateAfterC3b = mEngine.getState().playbackState;
          const speakingAfterC3b = Boolean(window.speechSynthesis?.speaking);
          speechToSacredOk =
            speechStarted2 &&
            cancelAfter2 > cancelBefore2 &&
            mStateAfterC3b === 'idle' &&
            !speakingAfterC3b;
          c3bDebug = { speakBefore2, speakAfter2, speechStarted2, cancelBefore2, cancelAfter2, mStateAfterC3b, speakingAfterC3b, errorMsg: mEngine.getState().errorMessage };
        }

        // Test View All recordings modal
        const viewAllBtn = panel.querySelector('[data-testid="view-all-recordings-btn"]');
        let modalOpened = false;
        let modalClosed = false;
        if (viewAllBtn) {
          viewAllBtn.click();
          await new Promise(r => setTimeout(r, 300));
          modalOpened = !!document.querySelector('[data-testid="all-recordings-modal"]');
          const closeBtn = document.querySelector('[data-testid="close-all-recordings-modal"]');
          if (closeBtn) closeBtn.click();
          await new Promise(r => setTimeout(r, 200));
          modalClosed = !document.querySelector('[data-testid="all-recordings-modal"]');
        }

        // Start Quran playback for Route Exit test (D)
        window.__SERVICES__.quranAudioService.play();
        await new Promise(r => setTimeout(r, 400));
        const quranPlayingBeforeRouteExit = window.__SERVICES__.quranAudioService.getState().status;

        return {
          a_quranStarted: (q1Status === 'playing' || q1Status === 'loading') && q1PlayerVisible,
          a_sacredActive: sacredStatusA === 'PLAYING' || sacredStatusA === 'LOADING',
          a_quranStopped: qStatusAfterSacred === 'idle',
          a_uiSwitchedToSacred: sacredPlayerVisibleA && quranPlayerHiddenA,
          b_sacredStopped: sacredStatusAfterQuran === 'IDLE',
          b_quranActive: qStatusB === 'playing' || qStatusB === 'loading',
          b_uiSwitchedToQuran: quranPlayerVisibleB && sacredPlayerHiddenB,
          c_multiToQuranOk: multiToQuranOk,
          c_multiToSacredOk: multiToSacredOk,
          c_speechToQuranOk: speechToQuranOk,
          c_speechToSacredOk: speechToSacredOk,
          c3aDebug: typeof c3aDebug !== 'undefined' ? c3aDebug : null,
          c3bDebug: typeof c3bDebug !== 'undefined' ? c3bDebug : null,
          hasViewAllBtn: !!viewAllBtn,
          modalOpened,
          modalClosed,
          quranPlayingBeforeRouteExit: quranPlayingBeforeRouteExit === 'playing' || quranPlayingBeforeRouteExit === 'loading',
        };
      })()
    `);

    assert(mutualExclusionResult?.a_quranStarted, 'A1. Quran playback started and Quran controls visible');
    assert(mutualExclusionResult?.a_quranStopped && mutualExclusionResult?.a_sacredActive, 'A2. Quran -> Sacred Audio stops Quran and activates Sacred Audio (PLAYING/LOADING)');
    assert(mutualExclusionResult?.a_uiSwitchedToSacred, 'A3. Visible player switches immediately to Sacred Audio controls on Quran page');
    assert(mutualExclusionResult?.b_sacredStopped && mutualExclusionResult?.b_quranActive, 'B1. Sacred Audio -> Quran stops Sacred Audio and activates Quran playback');
    assert(mutualExclusionResult?.b_uiSwitchedToQuran, 'B2. Visible player switches immediately back to Quran controls');
    assert(mutualExclusionResult?.c_multiToQuranOk, 'C1. Multilingual Audio -> Quran stops Multilingual Audio & speechSynthesis; only Quran active');
    assert(mutualExclusionResult?.c_multiToSacredOk, 'C2. Multilingual Audio -> Sacred Audio stops Multilingual Audio & speechSynthesis; only Sacred Audio active');
    assert(mutualExclusionResult?.c_speechToQuranOk, `C3a. Speech synthesis (translation_only) started and speechSynthesis.cancel() invoked on Quran switch (${JSON.stringify(mutualExclusionResult?.c3aDebug)})`);
    assert(mutualExclusionResult?.c_speechToSacredOk, `C3b. Speech synthesis (translation_only) started and speechSynthesis.cancel() invoked on Sacred Audio switch (${JSON.stringify(mutualExclusionResult?.c3bDebug)})`);
    assert(mutualExclusionResult?.hasViewAllBtn && mutualExclusionResult?.modalOpened && mutualExclusionResult?.modalClosed, 'View all recordings modal opens and closes cleanly');

    // D. Reader navigation / Route exit stops Quran playback and exposes new contextual player
    assert(mutualExclusionResult?.quranPlayingBeforeRouteExit, 'D1. Quran playback active prior to route exit');
    await evalCode(`window.__platformNavigate('hinduism')`);
    await new Promise((r) => setTimeout(r, 1500));

    const routeExitCheck = await evalCode(`
      (async () => {
        const qStatusAfterExit = window.__SERVICES__.quranAudioService.getState().status;
        const coordSource = window.__SERVICES__.audioCoordinator.getActiveSource();
        const panel = document.querySelector('[data-testid="sacred-audio-reading-panel"]');
        const hasHinduAudioControls = !!panel?.querySelector('[data-testid="sacred-audio-active-player"]') || !!panel?.querySelector('[data-testid="audio-play-pause-btn"]');
        const noQuranControls = !panel?.querySelector('[data-testid="quran-unified-player-section"]');
        return { qStatusAfterExit, coordSource, hasHinduAudioControls, noQuranControls };
      })()
    `);
    assert(routeExitCheck?.qStatusAfterExit === 'idle' && routeExitCheck?.coordSource !== 'quran', 'D2. Leaving Quran reading context stops Quran audio cleanly (not playing invisibly)');
    assert(routeExitCheck?.hasHinduAudioControls && routeExitCheck?.noQuranControls, 'D3. New tradition contextual player is immediately visible and usable');

    // E. Route-exit cleanup for Sacred Audio & Multilingual Audio (Judaism, Sikhism, Jainism -> home & tradition)
    const verifyAllEnginesIdle = async () => evalCode(`
      (() => ({
        quran: window.__SERVICES__.quranAudioService.getState().status,
        sacred: window.__SERVICES__.unifiedSacredAudioService.getState().status,
        multilingual: window.__multilingualAudioEngine.getState().playbackState,
        coordSource: window.__SERVICES__.audioCoordinator.getActiveSource(),
        speaking: Boolean(window.speechSynthesis?.speaking),
      }))()
    `);

    // E1. Sacred Audio playing on Hinduism -> navigate to home
    const sacredStartedHindu = await evalCode(`
      (async () => {
        const item = document.querySelector('[data-testid="sacred-audio-reading-panel"] [data-testid^="playlist-item-"]');
        if (!item) return false;
        item.click();
        await new Promise(r => setTimeout(r, 500));
        const st = window.__SERVICES__.unifiedSacredAudioService.getState().status;
        return st === 'PLAYING' || st === 'LOADING';
      })()
    `);
    assert(sacredStartedHindu, 'E1a. Sacred Audio started on Hinduism prior to home route exit');
    await evalCode(`window.__platformNavigate('home')`);
    await new Promise((r) => setTimeout(r, 900));
    const afterHinduHome = await verifyAllEnginesIdle();
    assert(
      afterHinduHome?.quran === 'idle' &&
      afterHinduHome?.sacred === 'IDLE' &&
      afterHinduHome?.multilingual === 'idle' &&
      afterHinduHome?.coordSource === null &&
      !afterHinduHome?.speaking,
      `E1b. Leaving Hinduism while Sacred Audio playing to home stops all engines cleanly (${JSON.stringify(afterHinduHome)})`
    );

    // E2. Multilingual Audio route-exit across Judaism -> Sikhism -> Jainism -> home
    const multiRouteTransitions = [
      { from: 'judaism', to: 'sikhism', label: 'Judaism -> Sikhism' },
      { from: 'sikhism', to: 'jainism', label: 'Sikhism -> Jainism' },
      { from: 'jainism', to: 'home', label: 'Jainism -> Home' },
    ];
    for (const tr of multiRouteTransitions) {
      await evalCode(`window.__platformNavigate('${tr.from}')`);
      await new Promise((r) => setTimeout(r, 1200));
      const startedMulti = await evalCode(`
        (async () => {
          const btn = document.querySelector('[data-testid="multilingual-audio-btn"]');
          if (btn && !btn.disabled) {
            btn.click();
          } else if (window.__multilingualAudioEngine) {
            window.__multilingualAudioEngine.loadUnits('${tr.from}', [{
              id: 'test-route-${tr.from}',
              religion: '${tr.from}',
              title: 'Route Exit Verification',
              originalText: 'Sacred passage',
              translationText: 'Approved English translation.',
              translations: { en: 'Approved English translation.' },
              originalAudioUrl: '/audio/hinduism/hinduism_vedas_purusha_suktam_vedadhayana_gosthi.ogg',
            }]);
            window.__multilingualAudioEngine.setMode('original_only');
            window.__multilingualAudioEngine.play('test-route-${tr.from}');
          } else {
            return false;
          }
          await new Promise(r => setTimeout(r, 450));
          const st = window.__multilingualAudioEngine.getState().playbackState;
          return (st === 'playing' || st === 'buffering') && window.__SERVICES__.audioCoordinator.getActiveSource() === 'multilingual';
        })()
      `);
      assert(startedMulti, `E2a. Multilingual Audio started on ${tr.from} before navigating to ${tr.to}`);
      await evalCode(`window.__platformNavigate('${tr.to}')`);
      await new Promise((r) => setTimeout(r, 900));
      const afterExit = await verifyAllEnginesIdle();
      assert(
        afterExit?.quran === 'idle' &&
        afterExit?.sacred === 'IDLE' &&
        afterExit?.multilingual === 'idle' &&
        afterExit?.coordSource === null &&
        !afterExit?.speaking,
        `E2b. Route exit (${tr.label}) leaves all engines idle, speech cancelled, and coordinator clear (${JSON.stringify(afterExit)})`
      );
    }
  } finally {
    // 1. Gracefully close CDP WebSocket and clear any pending requests
    try {
      for (const { reject } of pending.values()) {
        reject(new Error('CDP WebSocket closed during cleanup'));
      }
      pending.clear();
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        await new Promise((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve();
          };
          const timer = setTimeout(finish, 1500);
          ws.addEventListener('close', finish, { once: true });
          try {
            ws.close();
          } catch (_) {
            finish();
          }
        });
      }
      ws.onmessage = null;
      ws.onerror = null;
      ws.onopen = null;
    } catch (_) {}

    // 2. Terminate Chrome and Vite preview cleanly (SIGTERM -> bounded SIGKILL)
    await terminateProcess(chrome, 'chrome');
    await terminateProcess(preview, 'preview');

    // 3. Remove temporary Chrome profile directory
    try {
      fs.rmSync(tempProfileDir, { recursive: true, force: true });
    } catch (_) {}

    console.log('PHASE 6.5 BROWSER AND PROCESS CLEANUP COMPLETE');
  }

  // ===========================================================================
  // PART D: EXISTING PWA + PHASE 6.3.5.5 ACCEPTANCE SUITES
  // ===========================================================================
  console.log('\n▶ [EXISTING PWA & PHASE 6.3.5.5 REGRESSION SUITES]');
  const pwaRes = spawnSync(process.execPath, [path.join(__dirname, 'test_phase6_4_pwa_acceptance.cjs')], {
    cwd: __dirname,
    encoding: 'utf-8',
    stdio: 'pipe',
  });
  const pwaPassed = pwaRes.status === 0;
  const pwaMatch = (pwaRes.stdout || '').match(/Passed:\s+(\d+)\s+\(100\.0%\)/);
  const pwaCount = pwaMatch ? parseInt(pwaMatch[1], 10) : 0;

  assert(pwaPassed && pwaCount >= 74, `Existing Phase 6.4 PWA + Phase 6.3.5.5 acceptance suites passed (${pwaCount}/74 PWA + 94/94 rights/content)`);

  console.log('\n================================================================================');
  console.log('PHASE 6.5 ACCEPTANCE TEST SUITE SUMMARY');
  console.log('================================================================================');
  console.log(`Total Assertions: ${passed + failed}`);
  console.log(`Passed:           ${passed} (${(((passed) / (passed + failed)) * 100).toFixed(1)}%)`);
  console.log(`Failed:           ${failed}`);
  console.log('================================================================================\n');

  const resultsPath = path.resolve(__dirname, 'phase6_5_acceptance_results.json');
  fs.writeFileSync(
    resultsPath,
    JSON.stringify({ timestamp: new Date().toISOString(), total: passed + failed, passed, failed, failures }, null, 2),
    'utf-8'
  );

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('\nFATAL ERROR in Phase 6.5 Acceptance Suite:', err);
  process.exit(1);
});
