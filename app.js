(() => {
  'use strict';

  const TOTAL_DURATION = 71.9; // rev(r59) items 6+7: was 76.0 — R1 DZ hold 13.0-17.0 (4.0s) cut to 2.0s (13.0-15.0), threshold dolly 18.5-22.6 (4.1s) cut to 2.0s (16.5-18.5); everything after shifts -2.0s then -4.1s. rev(r56): was 82.0 — the closing station ('TERIMA KASIH' mirror, 62.0-73.0) is DELETED at the user's request (item 8); the tour now runs straight from the Kasih dwell (ends 57.9) through the finale transit to the finale dwell (arrive 64.5, hold 4.2s as before) and the outro (68.7-71.9). Transit Kasih->finale 23.4u in 7.2s (~3.25 u/s, same pace as the old closing->finale 3.4 u/s); portal crossing x ~-0.04, chandelier passes x ~-0.32 (z -38) and ~-0.13 (z -43.6) — both inside their gaps, as before. rev(r58) item 7: the old -49 pass at x ~+0.10 is gone (moved to z -38).
  const WEDDING_TARGET_MS = new Date('2027-08-14T15:00:00+07:00').getTime();
  const VISIT_KEY = 'dina_zulfan_visited_v1';
  const WISHES_KEY = 'dina_zulfan_wishes_v1';
  const OWNER_KEY = 'dina_zulfan_owner_v1';
  const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=OLA+SPACE+The+GreenLake+ClubHouse+Lidah+Kulon+Surabaya';

  // Unified canvas typography scale (rev(type)): each factor is a fraction of
  // the canvas width W; font px = Math.round(W * factor), line height = size * 1.35.
  const TYPE = {
    kicker: 0.037,  // 700 spaced capitals (labels, kickers, countdown labels)
    script: 0.118,  // Alex Brush 400 display names / titles
    body: 0.046,    // Cormorant 500/600 body copy
    sub: 0.046,     // Cormorant 700 sub-heads (venues, section names)
    data: 0.064,    // Cormorant 700 data (countdown numbers, akad date/time)
    dataLg: 0.085,  // Cormorant 700 hero data (account number)
    button: 0.064,  // Cormorant 700 in-scene buttons
    arabic: 0.062   // Amiri 700 Qur'an verse
  };
  const fpx = (w, role) => Math.round(w * TYPE[role]);
  const flh = size => Math.round(size * 1.35);

  // =========================================================================
  // 1. DOM REFERENCES, GUEST BADGE, OWNER TOKEN & REPEAT-VISITOR SKIP BUTTON
  // =========================================================================
  const stageWrap = document.getElementById('stage-wrap');
  const canvas = document.getElementById('gl-canvas');
  const doorUI = document.getElementById('door-ui');
  const bellHotspot = document.getElementById('bell-hotspot');
  const bellPrompt = document.getElementById('bell-prompt');
  const guestBadge = document.getElementById('guest-badge');
  const btnSkip = document.getElementById('btn-skip');
  const endSheet = document.getElementById('end-sheet');
  const ambientControls = document.getElementById('ambient-controls');
  const btnMute = document.getElementById('btn-mute');
  const threadTrack = document.getElementById('thread-track');
  const threadFill = document.getElementById('thread-fill');
  const lblM1 = document.getElementById('lbl-m1');
  const lblM2 = document.getElementById('lbl-m2');
  const gestureHint = document.getElementById('gesture-hint');
  const stateToast = document.getElementById('state-toast');
  const storyBubble = document.getElementById('story-bubble');
  const bubbleScrim = document.getElementById('bubble-scrim');
  const topScrim = document.getElementById('top-scrim');
  const bubbleTitle = document.getElementById('bubble-title');
  const bubbleBody = document.getElementById('bubble-body');
  const bubbleRoleText = document.getElementById('bubble-role-text');
  const bubbleMonogram = document.getElementById('bubble-monogram');
  const webglFallback = document.getElementById('webgl-fallback');
  // rev(r45): ENVELOPE GATE — the invitation opens on a photo-real
  // envelope (Canvas 2D, from the supplied envelope_opening asset);
  // the door appears only after it opens AND the 3D scene is ready
  // (see the loader tracking below).
  const envStage = document.getElementById('env-stage');
  const envBg = document.getElementById('env-bg');
  const envCanvas = document.getElementById('env-canvas');
  const envLetterFrame = document.getElementById('env-letter-frame');
  const envOpenBtn = document.getElementById('env-open-btn');
  const envLoaderLine = document.getElementById('env-loader-line');
  const envLoaderText = document.getElementById('env-loader-text');
  const envGuestName = document.getElementById('env-guest-name');
  const reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  const reducedMotionMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let prefersReducedMotion = reducedMotionMQ ? reducedMotionMQ.matches : false;
  if (reducedMotionMQ) {
    const onRMChange = e => { prefersReducedMotion = e.matches; };
    if (reducedMotionMQ.addEventListener) reducedMotionMQ.addEventListener('change', onRMChange);
    else if (reducedMotionMQ.addListener) reducedMotionMQ.addListener(onRMChange);
  }

  const rmVeil = document.createElement('div');
  rmVeil.id = 'rm-crossfade-veil';
  rmVeil.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:18;opacity:0;background:#FAF6EE;transition:opacity 300ms linear;';
  stageWrap.appendChild(rmVeil);
  let lastReducedFocalKey = '';
  let rmVeilTimer = null;
  function triggerReducedMotionCrossfade(bgColor) {
    if (!prefersReducedMotion) return;
    rmVeil.style.transition = 'none';
    rmVeil.style.background = '#' + bgColor.getHexString();
    rmVeil.style.opacity = '0.82';
    void rmVeil.offsetWidth;
    rmVeil.style.transition = 'opacity 300ms linear';
    rmVeil.style.opacity = '0';
    clearTimeout(rmVeilTimer);
    rmVeilTimer = setTimeout(() => { rmVeil.style.opacity = '0'; }, 320);
  }

  const params = new URLSearchParams(window.location.search);
  const guestName = params.get('to') || params.get('kepada');
  // rev(r60) item 1: the door header (incl. this guest badge) is
  // DELETED from index.html — the user found all the writing above
  // the door too repetitive (the same names + date return in the R1
  // title card seconds later). Guarded so a missing element cannot
  // throw; the envelope still carries the guest line below
  // (rev(r40)/rev(r54) .env-to-top), and the RSVP prefill below is
  // untouched.
  if (guestName && guestName.trim() && guestBadge) {
    guestBadge.hidden = false;
    guestBadge.textContent = `Kepada Yth. ${guestName.trim()}`;
  }
  // rev(r40): the envelope carries the same guest line as the badge.
  // rev(r54): placeholder is 'Nama' (was 'Bapak/Ibu/Saudara/i') — the
  // recipient line now sits above the envelope with the name bigger.
  if (envGuestName) envGuestName.textContent = guestName && guestName.trim() ? guestName.trim() : 'Nama';

  let appState = 'ENVELOPE'; // 'ENVELOPE' | 'IDLE' | 'BELL_RING' | 'PLAYING' | 'PAUSED' | 'ENDED'
  // rev(r40): ENVELOPE + LOADER state. texCritTotal/texCritLoaded count
  // CRITICAL loadTex requests only (a missing file still counts on error,
  // so a 404 never blocks the door forever); fontsReady flips when
  // document.fonts.ready resolves. The door appears only when
  // isSceneReady() is true. rev(p0-ws2): deferred textures (R2, gallery,
  // Kasih, finale) do NOT enter these counters — they load after the
  // envelope via pumpDeferredQueue(), so the button enables from the
  // critical set alone.
  let envOpening = false;
  let envOpened = false;
  let envFadePending = false;
  let envReadyNotified = false; // rev(r42): the ready toast fires once.
  let texCritTotal = 0;
  let texCritLoaded = 0;
  let fontsReady = false;
  let simTime = 0;
  // rev(r60) item 2: letter->door transition drivers — doorPreSwing
  // (0->1: the 3D doors swing open during the letter phase, not only
  // once the tour runs) and doorIntroDolly (2.5->0: the camera dollies
  // in from behind the intro pose while the letter zooms). Both snap
  // to their end values in finishEnvelope. rev(r60) item 4:
  // endSheetRising flags the outro overlap (the end sheet fading in
  // during the last 1.4s of the rise, while the tour still plays).
  let doorPreSwing = 0, doorIntroDolly = 0, endSheetRising = false;

  let hasVisitedBefore = false;
  try {
    hasVisitedBefore = localStorage.getItem(VISIT_KEY) === '1';
  } catch (_) {}

  let myOwnerId = '';
  try {
    myOwnerId = localStorage.getItem(OWNER_KEY) || '';
    if (!myOwnerId) {
      myOwnerId = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(OWNER_KEY, myOwnerId);
    }
  } catch (_) {
    myOwnerId = 'session_guest';
  }

  function updateSkipVisibility() {
    // rev(r56) item 1a: the skip button is now shown to EVERYONE whenever
    // the tour has not ended (ENVELOPE / IDLE / BELL_RING / PLAYING /
    // PAUSED) — it was gated on hasVisitedBefore, so a first-time guest
    // NEVER saw 'Lewati Tur' (the user reported it invisible on their
    // phone). Repeat-visitor logic is unchanged otherwise: markVisited()
    // still records the visit for the owner badge / replay paths.
    btnSkip.hidden = appState === 'ENDED';
    // rev(r58) item 1: the skip text is cream — readable on the dark
    // tour, invisible on the white lace envelope. Gold on white lace
    // while ENVELOPE (see #btn-skip.on-envelope in styles.css).
    btnSkip.classList.toggle('on-envelope', appState === 'ENVELOPE');
  }

  function markVisited() {
    hasVisitedBefore = true;
    try { localStorage.setItem(VISIT_KEY, '1'); } catch (_) {}
  }

  let toastTimer = null;
  // rev(r14): showToast(msg, sticky) — the "Jeda" label is sticky while the
  // tour is paused (no 1200ms auto-hide; on the phone it was gone by the
  // time the user looked after pausing). A transient toast fired during a
  // pause (e.g. mute) hands the label back to "Jeda" instead of hiding it,
  // so a paused tour always reads "Jeda".
  function showToast(msg, sticky = false) {
    stateToast.textContent = msg;
    stateToast.classList.add('show');
    clearTimeout(toastTimer);
    if (sticky) return;
    toastTimer = setTimeout(() => {
      if (appState === 'PAUSED') {
        stateToast.textContent = 'Jeda';
      } else {
        stateToast.classList.remove('show');
      }
    }, 1200);
  }

  // =========================================================================
  // ENVELOPE GATE (rev r40) — DOM/CSS 3D opening before the door, adapted
  // from the Ahmad & Fatimah reference (perspective 1100, flap rotateX,
  // letter rise on an arc; seal 0-250ms, flap 180-680ms, letter 430-1530ms,
  // envelope fade from 1180ms). The envelope is also the LOADING SCREEN:
  // the 3D scene initialises in the background while it is shown, and the
  // door appears only after the scene is ready — so the tour starts smooth,
  // no jank/pop-in. The loader is a thin gold progress line (always there,
  // subtle) + a "Memuat undangan…" line that only shows if the envelope
  // has to WAIT for the scene after the animation finishes.
  // =========================================================================
  // =========================================================================
  // ENVELOPE GATE (rev r53 lace, rev r45 fallback) — the lace envelope
  // opening, from the supplied envelope_opening_project_lace_animated
  // asset (Canvas 2D, pure function of time; seal lifts, flap rotates
  // open in 3D, the letter slides out and grows toward the camera with
  // the DZ monogram + "THE WEDDING OF / Dina & Zulfan / 14 . 08 . 2027"
  // drawn in code, over a cream lace + rose backdrop with swaying
  // flowers). The letter then becomes a FRAME: the envelope canvas fades
  // and a DOM letter-frame (letter_frame.webp — the same rose/gold
  // card with a transparent window) fades in, with the 3D door + bell
  // room visible through the window; the frame zooms in and fades,
  // and the door appears. The envelope is also the LOADING SCREEN:
  // the 3D scene initialises in the background while it is shown, and
  // the door appears only after the scene is ready — so the tour starts
  // smooth, no jank/pop-in. The loader is a thin gold progress line
  // (always there, subtle) + a "Memuat undangan…" line that only shows
  // if the envelope has to WAIT for the scene after the animation.
  // The envelope art is preloaded here and joins the readiness gate
  // (isSceneReady): the button stays disabled until the scene AND the
  // envelope art are ready. The lace art is envelope.webp /
  // envelope_clean.webp / invitation.jpg (shared with R45 — the same
  // files, already in the repo) + the lace-only lace_bg_plate.jpg /
  // lace_bg_plate_fg.webp / lace_flowers.webp + the lace fonts
  // (lace_gv.woff2 / lace_cg.woff2, best effort). If a lace-only image
  // fails to load, the R45 renderer is used instead (its art is already
  // in the repo); if the shared art fails too, the canvas stays blank
  // and openEnvelope() skips straight to the door (graceful — no black
  // quad, no broken envelope).
  // =========================================================================
  // --- rev(r45): envelope renderer (adapted from the R45 asset's
  // envelope.js — Canvas 2D, draw(t) pure in asset-seconds). Layers
  // back to front: background -> open flap -> interior -> letter ->
  // front pocket -> flap -> wax seal. Kept as the rev(r53) fallback
  // when the lace-only assets are not uploaded yet. ---
  const ENV_IMG = {};
  const ENV_R45_DUR = 8.6; // asset seconds (R45 fallback renderer)
  const ENV_R45_SPEED = 2.2; // rev(r59) item 5: was 1.8 (asset 8.6s -> ~4.8s real); now ~3.9s real
  const ENV_K = 1080 / 941, ENV_CX = 469.5, ENV_HY = 613, ENV_BY = 1243, ENV_TIPY = 1026.5, ENV_PX = 470, ENV_PY = 900, ENV_F = 2600;
  const ENV_FLAP = [[102, 613], [837, 613], [837, 651], [ENV_CX, ENV_TIPY], [102, 651]];
  const ENV_POCK = [[103, 646], [ENV_CX, ENV_TIPY], [836, 646], [836, ENV_BY], [103, ENV_BY]];
  const ENV_SEAL = { x: 466.5, y: 962.5, rx: 96, ry: 100 };
  const envEase = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10);
  const envSeg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const envPoly = (c, p) => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };
  const envRgba = a => `rgba(0,0,0,${a})`;
  function envFlapGeom(th) {
    const c = Math.cos(th), s = Math.sin(th);
    const pr = d => { const z = d * s, q = ENV_F / (ENV_F - z); return { y: ENV_PY + (ENV_HY + d * c - ENV_PY) * q, q, z, yy: ENV_HY + d * c }; };
    return { pts: ENV_FLAP.map(([x, y]) => { const p = pr(y - ENV_HY); return [ENV_PX + (x - ENV_PX) * p.q, p.y]; }), pr };
  }
  function envDrawFlap(c, th) {
    const g = envFlapGeom(th), D = ENV_TIPY - ENV_HY;
    c.save(); envPoly(c, g.pts); c.clip();
    if (th < Math.PI / 2) {
      const N = 64;
      for (let i = 0; i < N; i++) {
        const d0 = D * i / N, d1 = D * (i + 1) / N, a = g.pr(d0), b = g.pr(d1), q = (a.q + b.q) / 2;
        c.drawImage(ENV_IMG.clean, 0, ENV_HY + d0, 941, d1 - d0 + .6, ENV_PX - ENV_PX * q, a.y, 941 * q, Math.max(.1, b.y - a.y) + .7);
      }
      c.fillStyle = envRgba(.30 * Math.sin(th)); c.fillRect(0, 0, 941, 1672);
    } else {
      const h = g.pr(0).y, t = g.pr(D).y, gr = c.createLinearGradient(0, h, 0, t), k = Math.min(1, (th - Math.PI / 2) / 1.2);
      gr.addColorStop(0, `rgb(${40 + 10 * k},4,10)`); gr.addColorStop(.55, `rgb(${70 + 22 * k},9,20)`); gr.addColorStop(1, `rgb(${88 + 26 * k},13,26)`);
      c.fillStyle = gr; c.fillRect(0, 0, 941, 1672);
      const sh = c.createLinearGradient(0, 0, 941, 0); sh.addColorStop(0, 'rgba(255,170,170,.07)'); sh.addColorStop(.5, 'rgba(255,170,170,0)'); sh.addColorStop(1, 'rgba(0,0,0,.18)');
      c.fillStyle = sh; c.fillRect(0, 0, 941, 1672);
    }
    c.restore();
    if (th >= Math.PI / 2) { c.save(); envPoly(c, g.pts); c.strokeStyle = 'rgba(255,150,150,.28)'; c.lineWidth = 1.4; c.stroke(); c.restore(); }
  }
  function envFlapShadow(c, th) {
    if (th <= .02) return; const s = Math.sin(th), co = Math.cos(th);
    const pts = ENV_FLAP.map(([x, y]) => { const d = y - ENV_HY, z = d * s; return [x + z * .35, ENV_HY + d * co + z * .55]; });
    c.save(); c.beginPath(); c.rect(103, ENV_HY, 733, ENV_BY - ENV_HY); c.clip(); c.filter = 'blur(16px)';
    envPoly(c, pts); c.fillStyle = envRgba(.5 * Math.min(1, th * 2.5) * (1 - envSeg(th, 1.5, 2.4))); c.fill(); c.restore();
  }
  function envDrawLetter(c, yb, s, tilt, rz, dx, shadowK, dim) {
    const w = 675 * s, h = 1200 * s, cx = ENV_CX + dx, cy = yb - h / 2, N = 110, ph = 1200 / N;
    c.save(); c.translate(cx, cy); c.rotate(rz); c.filter = 'blur(14px)'; c.fillStyle = envRgba(.5);
    const o = 5 + 14 * shadowK; c.fillRect(-w / 2 + o * .6, -h / 2 + o, w, h); c.restore();
    c.save(); c.translate(cx, cy); c.rotate(rz);
    const LF = 2200, sn = Math.sin(tilt), cs = Math.cos(tilt);
    for (let i = 0; i < N; i++) {
      const v0 = i / N - .5, v1 = (i + 1) / N - .5;
      const P = v => { const z = -v * h * sn, q = LF / (LF - z); return { y: v * h * cs * q, q }; }; const a = P(v0), b = P(v1), q = (a.q + b.q) / 2;
      c.drawImage(ENV_IMG.art, 0, i * ph, 675, ph + .6, -w * q / 2, a.y, w * q, b.y - a.y + .8);
    }
    const gl = c.createLinearGradient(0, -h / 2, 0, h / 2); gl.addColorStop(0, `rgba(255,248,235,${.10 + .5 * Math.abs(sn)})`); gl.addColorStop(.5, 'rgba(255,248,235,0)'); gl.addColorStop(1, 'rgba(40,0,8,.10)');
    c.fillStyle = gl; c.fillRect(-w / 2, -h / 2, w, h);
    c.fillStyle = envRgba(dim); c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = 'rgba(255,252,240,.35)'; c.lineWidth = 1.2; c.strokeRect(-w / 2, -h / 2, w, h);
    c.restore();
    c.save(); c.translate(cx, cy); c.rotate(rz); c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.restore();
    c.save(); c.translate(cx, cy); c.rotate(rz); c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.setTransform(c.getTransform()); c.clip();
    c.rotate(-rz); c.translate(-cx, -cy); c.filter = 'blur(11px)'; envPoly(c, ENV_POCK); c.fillStyle = envRgba(.62); c.fill(); c.restore();
  }
  function envDraw(t, cv) {
    if (!cv) return; const c = cv.getContext('2d'); if (!c) return; c.setTransform(1, 0, 0, 1, 0, 0); c.filter = 'none';
    if (!ENV_IMG.env || !ENV_IMG.clean || !ENV_IMG.art) return;
    const th = (170 * envEase(envSeg(t, 1.9, 4.3)) + (t > 4.3 ? 1.6 * Math.exp(-(t - 4.3) * 5) * Math.sin((t - 4.3) * 13) : 0)) * Math.PI / 180;
    const u1 = envEase(envSeg(t, .9, 1.5)), u2 = envEase(envSeg(t, 1.5, 2.5)), lift = u1 * (1 - u2);
    const p = envEase(envSeg(t, 4.9, 7.7)), p0 = envEase(envSeg(t, 3.6, 4.6));
    const yb = 1186 - 24 * p0 - 292 * p, s = .434 + .212 * p, tilt = (5.5 * Math.sin(Math.PI * envSeg(t, 4.9, 7.7)) + 1.0 * p) * Math.PI / 180;
    const rz = (.5 * Math.sin(Math.PI * 2 * envSeg(t, 4.9, 7.7)) * (1 - p * .6)) * Math.PI / 180, dx = 3.5 * Math.sin(Math.PI * 2 * envSeg(t, 4.9, 7.7) * .8);
    const ty = -80 + 270 * envEase(envSeg(t, 4.7, 8.1)), cam = 1.025 - .025 * envEase(t / ENV_R45_DUR);
    c.fillStyle = '#1c0003'; c.fillRect(0, 0, 1080, 1920);
    const bg = c.createRadialGradient(540, 980, 60, 540, 980, 1250); bg.addColorStop(0, '#46060f'); bg.addColorStop(1, '#18000300'); c.fillStyle = bg; c.fillRect(0, 0, 1080, 1920);
    c.save(); c.translate(540, 1000 + ty * 0); c.scale(cam, cam); c.translate(-540, -1000 + ty); c.scale(ENV_K, ENV_K);
    c.save(); c.filter = 'blur(26px)'; c.fillStyle = envRgba(.65); c.fillRect(110, ENV_HY + 22, 735, ENV_BY - ENV_HY + 4); c.restore();
    if (th >= Math.PI / 2) envDrawFlap(c, th);
    c.save(); c.beginPath(); c.rect(102, ENV_HY, 735, ENV_BY - ENV_HY); c.clip();
    const ig = c.createLinearGradient(0, ENV_HY, 0, ENV_BY); ig.addColorStop(0, '#2a0208'); ig.addColorStop(.5, '#430812'); ig.addColorStop(1, '#34050d'); c.fillStyle = ig; c.fillRect(102, ENV_HY, 735, ENV_BY - ENV_HY);
    const top = c.createLinearGradient(0, ENV_HY, 0, ENV_HY + 170); top.addColorStop(0, envRgba(.55 * Math.min(1, th * 3))); top.addColorStop(1, envRgba(0)); c.fillStyle = top; c.fillRect(102, ENV_HY, 735, 170);
    c.restore();
    c.fillStyle = 'rgba(150,34,46,.55)'; c.fillRect(102, ENV_HY - 1, 735, 2.2);
    envDrawLetter(c, yb, s, tilt, rz, dx, p, .78 * (1 - envEase(envSeg(th, .35, 1.5))));
    c.save(); envPoly(c, ENV_POCK); c.clip(); c.drawImage(ENV_IMG.clean, 0, 0); c.restore();
    envFlapShadow(c, th);
    if (th < Math.PI / 2) envDrawFlap(c, th);
    const sc = 1 + .05 * lift + .0 * u2, rot = (-1.6 * lift + .9 * Math.sin(Math.PI * 3 * envSeg(t, 1.0, 2.2)) * lift - .45 * u2) * Math.PI / 180;
    c.save(); c.translate(ENV_SEAL.x, ENV_SEAL.y); c.rotate(rot); c.scale(sc, sc); c.translate(-ENV_SEAL.x, -ENV_SEAL.y - 5 * lift);
    c.save(); c.filter = 'blur(7px)'; c.fillStyle = envRgba(.5 * lift); c.beginPath(); c.ellipse(ENV_SEAL.x + 4, ENV_SEAL.y + 10 + 8 * lift, ENV_SEAL.rx, ENV_SEAL.ry, 0, 0, 7); c.fill(); c.restore();
    c.beginPath(); c.ellipse(ENV_SEAL.x, ENV_SEAL.y, ENV_SEAL.rx + 1, ENV_SEAL.ry + 1, 0, 0, 7); c.clip(); c.drawImage(ENV_IMG.env, 0, 0);
    c.restore();
    c.restore();
    const vg = c.createRadialGradient(540, 960, 600, 540, 960, 1250); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,0,1,.55)'); c.fillStyle = vg; c.fillRect(0, 0, 1080, 1920);
  }
  // --- rev(r53): LACE envelope renderer (adapted from the supplied
  // envelope_opening_project_lace_animated asset's envelope.js — Canvas
  // 2D, draw(t) pure in asset-seconds). Sequence (17.5s, rev(r64)): sealed
  // burgundy envelope on a cream lace + rose backdrop -> seal lifts
  // -> flap rotates open in 3D -> the letter slides out -> the letter
  // grows toward the camera while the envelope sinks behind the silk
  // foreground -> the DZ monogram fades in, then the names/date
  // ("THE WEDDING OF / Dina & Zulfan / 14 . 08 . 2027", drawn in code
  // with Great Vibes + Cormorant Garamond) fade in. The flowers keep
  // swaying (mesh-warp, pure function of real time tf). The text is
  // drawn in code — NOT baked into the image — so the template names never
  // appear. The R45 renderer (envDraw, above) is kept as the fallback
  // if the lace-only assets (bg_plate / flowers) are not uploaded yet.
  // ---
  const ENV_LACE_IMG = {};
  const ENV_LACE_DUR = 17.5; // asset seconds — rev(r64) item 3: was 11.6; the letter holds are lengthened (see envDrawLace mono/txt)
  const ENV_LACE_SPEED = 2.4; // rev(r59) item 5: was 1.6. rev(r64) item 3: asset 17.5s -> ~7.3s real (+2.5s letter-frame = ~9.8s tap->door); the extra time is the two letter holds, not the envelope opening.
  const ENV_LACE_CFG = { intro: 'THE WEDDING OF', a: 'Dina', b: 'Zulfan', date: '14 . 08 . 2027', mono: 'D  Z' };
  function envFlapGeomLace(th) {
    const c = Math.cos(th), s = Math.sin(th);
    const pr = d => { const z = d * s, q = ENV_F / (ENV_F - z); return { y: ENV_PY + (ENV_HY + d * c - ENV_PY) * q, q, z, yy: ENV_HY + d * c }; };
    return { pts: ENV_FLAP.map(([x, y]) => { const p = pr(y - ENV_HY); return [ENV_PX + (x - ENV_PX) * p.q, p.y]; }), pr };
  }
  function envDrawFlapLace(c, th) {
    const g = envFlapGeomLace(th), D = ENV_TIPY - ENV_HY;
    c.save(); envPoly(c, g.pts); c.clip();
    if (th < Math.PI / 2) {
      const N = 64;
      for (let i = 0; i < N; i++) {
        const d0 = D * i / N, d1 = D * (i + 1) / N, a = g.pr(d0), b = g.pr(d1), q = (a.q + b.q) / 2;
        c.drawImage(ENV_LACE_IMG.clean, 0, ENV_HY + d0, 941, d1 - d0 + .6, ENV_PX - ENV_PX * q, a.y, 941 * q, Math.max(.1, b.y - a.y) + .7);
      }
      c.fillStyle = envRgba(.30 * Math.sin(th)); c.fillRect(0, 0, 941, 1672);
    } else {
      const h = g.pr(0).y, t = g.pr(D).y, gr = c.createLinearGradient(0, h, 0, t), k = Math.min(1, (th - Math.PI / 2) / 1.2);
      gr.addColorStop(0, `rgb(${40 + 10 * k},4,10)`); gr.addColorStop(.55, `rgb(${70 + 22 * k},9,20)`); gr.addColorStop(1, `rgb(${88 + 26 * k},13,26)`);
      c.fillStyle = gr; c.fillRect(0, 0, 941, 1672);
      const sh = c.createLinearGradient(0, 0, 941, 0); sh.addColorStop(0, 'rgba(255,170,170,.07)'); sh.addColorStop(.5, 'rgba(255,170,170,0)'); sh.addColorStop(1, 'rgba(0,0,0,.18)');
      c.fillStyle = sh; c.fillRect(0, 0, 941, 1672);
    }
    c.restore();
    if (th >= Math.PI / 2) { c.save(); envPoly(c, g.pts); c.strokeStyle = 'rgba(255,150,150,.28)'; c.lineWidth = 1.4; c.stroke(); c.restore(); }
  }
  function envFlapShadowLace(c, th) {
    if (th <= .02) return; const s = Math.sin(th), co = Math.cos(th);
    const pts = ENV_FLAP.map(([x, y]) => { const d = y - ENV_HY, z = d * s; return [x + z * .35, ENV_HY + d * co + z * .55]; });
    c.save(); c.beginPath(); c.rect(103, ENV_HY, 733, ENV_BY - ENV_HY); c.clip(); c.filter = 'blur(16px)';
    envPoly(c, pts); c.fillStyle = envRgba(.5 * Math.min(1, th * 2.5) * (1 - envSeg(th, 1.5, 2.4))); c.fill(); c.restore();
  }
  function envMonogramLace(c) {
    // rev(r54): the PROVEN DZ monogram image (espresso) replaces the
    // code-drawn 'D Z' oval (the user: the drawn one is wrong). The
    // image is 809x530; drawn 220 wide (~144 tall) centred at (337.5,
    // 610) — the same spot as the old oval. Falls back to the drawn
    // oval if the image failed to load.
    if (ENV_LACE_IMG.mono) {
      c.save(); c.translate(337.5, 610); c.drawImage(ENV_LACE_IMG.mono, -110, -72, 220, 144); c.restore();
      return;
    }
    c.save(); c.translate(337.5, 610); c.strokeStyle = '#b08a52'; c.lineWidth = 2.2;
    c.beginPath(); c.ellipse(0, 0, 92, 122, 0, 0, 7); c.stroke(); c.lineWidth = 1; c.beginPath(); c.ellipse(0, 0, 100, 131, 0, 0, 7); c.stroke();
    c.fillStyle = '#7a1226'; c.font = '600 64px CG'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '4px'; c.fillText(ENV_LACE_CFG.mono, 2, 4); c.restore();
  }
  function envNamesLace(c, a) {
    c.save(); c.globalAlpha = a; c.translate(337.5, 0); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#8a6a3a'; c.font = '600 25px CG'; c.letterSpacing = '9px'; c.fillText(ENV_LACE_CFG.intro, 4, 470);
    c.fillStyle = '#7a1226'; c.font = '112px GV'; c.letterSpacing = '0px'; c.fillText(ENV_LACE_CFG.a, 0, 575);
    c.fillStyle = '#b08a52'; c.font = '64px GV'; c.fillText('&', 0, 655);
    c.fillStyle = '#7a1226'; c.font = '112px GV'; c.fillText(ENV_LACE_CFG.b, 0, 745);
    if (ENV_LACE_CFG.date) { c.fillStyle = '#8a6a3a'; c.font = '600 28px CG'; c.letterSpacing = '8px'; c.fillText(ENV_LACE_CFG.date, 4, 845); }
    c.restore();
  }
  // Draws the sheet centred at (0,0) of the current transform; unit = canvas units, s = scale per native pixel.
  function envDrawLetterLace(c, cx, cy, s, tilt, rz, shadowK, dim, ao, mono, txt) {
    const w = 675 * s, h = 1200 * s, N = 110, ph = 1200 / N;
    c.save(); c.translate(cx, cy); c.rotate(rz); c.filter = `blur(${16 + 14 * shadowK}px)`; c.fillStyle = envRgba(.45 + .1 * shadowK);
    const o = (5 + 16 * shadowK) * Math.max(.6, s * 1.6); c.fillRect(-w / 2 + o * .6, -h / 2 + o, w, h); c.restore();
    c.save(); c.translate(cx, cy); c.rotate(rz);
    const LF = 2200 * Math.max(1, s * 1.2), sn = Math.sin(tilt), cs = Math.cos(tilt);
    for (let i = 0; i < N; i++) {
      const v0 = i / N - .5, v1 = (i + 1) / N - .5;
      const P = v => { const z = -v * h * sn, q = LF / (LF - z); return { y: v * h * cs * q, q }; }; const a = P(v0), b = P(v1), q = (a.q + b.q) / 2;
      c.drawImage(ENV_LACE_IMG.art, 0, i * ph, 675, ph + .6, -w * q / 2, a.y, w * q, b.y - a.y + .8);
    }
    c.save(); c.translate(-w / 2, -h / 2); c.scale(s, s); if (mono > 0) { c.globalAlpha = mono; envMonogramLace(c); } if (txt > 0) envNamesLace(c, txt); c.restore();
    const gl = c.createLinearGradient(0, -h / 2, 0, h / 2); gl.addColorStop(0, `rgba(255,248,235,${.08 + .5 * Math.abs(sn)})`); gl.addColorStop(.5, 'rgba(255,248,235,0)'); gl.addColorStop(1, 'rgba(40,0,8,.10)');
    c.fillStyle = gl; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = envRgba(dim); c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = 'rgba(255,252,240,.35)'; c.lineWidth = 1.2; c.strokeRect(-w / 2, -h / 2, w, h); c.restore();
    if (ao) {
      c.save(); c.translate(cx, cy); c.rotate(rz); c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip();
      c.rotate(-rz); c.translate(-cx, -cy); c.filter = 'blur(11px)'; envPoly(c, ENV_POCK); c.fillStyle = envRgba(.62); c.fill(); c.restore();
    }
  }
  // ---- rev(r53): animated background flowers — mesh-warp of the lace
  // flowers.png, pure function of time (tf = real seconds, so the sway
  // runs at real-time speed even when the sequence is sped up). ----
  const ENV_LACE_FS = 24, ENV_LACE_GW = 45, ENV_LACE_GH = 80, ENV_LACE_SX = 736 / 1080, ENV_LACE_SY = 1308 / 1920;
  const ENV_LACE_FC = ["111111111111110111111111111111111111111111111", "111111100011000110111111111111111111111111111", "111111000001000000011011111111111111111111111", "110000000000000000000001111111111111111111111", "110000000000000000000000001111111111111111111", "000000000000000000000000000111111111111111111", "000000000000000000000000000111111111111111111", "000000000000000000000000000111111111111111111", "000000000000000000000000000011111111111111111", "000000000000000000000000000111111111111111111", "000000000000000000000000000111111111111111111", "000000000000000000000000000111111111111111111", "000000000000000000000000000001111111111111111", "000000000000000000000000000000000111111111111", "000000000000000000000000000000000111111111111", "000000000000000000000000000000000111111111111", "000000000000000000000000000000000011111111111", "000000000000000000000000000000000011111111111", "000000000000000000000000000000000011110111111", "000000000000000000000000000000000000000011111", "000000000000000000000000000000000000001111111", "000000000000000000000000000000000000001111111", "000000000000000000000000000000000000001111111", "000000000000000000000000000000000000000000111", "000000000000000000000000000000000000000001111", "000000000000000000000000000000000000000001111", "000000000000000000000000000000000000000001111", "000000000000000000000000000000000000000001111", "000000000000000000000000000000000000000001111", "000000000000000000000000000000000000000001111", "000000000000000000000000000000000000000000011", "000000000000000000000000000000000000000000011", "000000000000000000000000000000000000000000001", "000000000000000000000000000000000000000000001", "000000000000000000000000000000000000000000001", "000000000000000000000000000000000000000000001", "000000000000000000000000000000000000000000001", "100000000000000000000000000000000000000000111", "110000000000000000000000000000000000000001111", "111000000000000000000000000000000000000000111", "111000000000000000000000000000000000000000001", "110000000000000000000000000000000000000000001", "100000000000000000000000000000000000000000000", "000000000000000000000000000000000000000000001", "100000000000000000000000000000000000000000111", "100000000000000000000000000000000000000000111", "111100000000000000000000000000000000000000111", "111100000000000000000000000000000000000000111", "111100000000000000000000000000000000000000011", "100000000000000000000000000000000000000000000", "110000000000000000000000000000000000000000000", "110000000000000000000000000000000000000000000", "110000000000000000000000000000000000000000000", "110000000000000000000000000000000000000000000", "110000000000000000000000000000000000000000000", "111000000000000000000000000000000000000000000", "111110000000000000000000000000000000000000000", "111111000000000000000000000000000000000000000", "111111000000000000000000000000000000000000000", "111110000000000000000000000000000000000000000", "111111000000000000000000000000000000000000000", "111111000000000000000000000000000000000000000", "111110000000000000000000000000000000000000000", "111110000000000000000000000000000000000000000", "111111111100000000000000000000000000000000000", "111111111100000000000000000000000000000000000", "111111111111111000000000000000000000000000000", "111111100111111000000000000000000000000000000", "111111111111111000000000000000000000000000000", "111111111111111000000000000000000000000000000", "111111111111111000000000000000000000000000000", "111111111111111000000000000000000000000000000", "111111111111111110000000000000000000000000000", "111111111111111110000000000000000000000000110", "111111111111111110000000000000000000000000110", "111111111111111111111000000000000000001111111", "111111111111111111111110100000001100001111111", "111111111111111111111111110111001111111111111", "111111111111111111111111101111111111111111111", "111111111111111111111111111111111111111111111"];
  const envSstLace = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  function envFdispLace(x, y, t) {
    const e = Math.min(x, 1080 - x, y, 1920 - y), w1 = envSstLace(e / 340), w2 = envSstLace(e / 140), w3 = envSstLace(e / 60), p = x * .006 + y * .004, k = 6.2832;
    return [12 * w1 * Math.sin(k * t / 4.6 + p) + 4.5 * w2 * Math.sin(k * t / 2.1 + p * 2.3) + 1.5 * w3 * Math.sin(k * t / 1.3 + p * 4),
      7 * w1 * Math.sin(k * t / 3.7 + p + 1.3) + 3 * w2 * Math.sin(k * t / 1.9 + p * 2 + .8)];
  }
  function envFtriLace(c, im, s0, s1, s2, d0, d1, d2, bx, by) {
    const det = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]);
    const a = ((d1[0] - d0[0]) * (s2[1] - s0[1]) - (d2[0] - d0[0]) * (s1[1] - s0[1])) / det,
      b = ((d1[1] - d0[1]) * (s2[1] - s0[1]) - (d2[1] - d0[1]) * (s1[1] - s0[1])) / det,
      cc = ((d2[0] - d0[0]) * (s1[0] - s0[0]) - (d1[0] - d0[0]) * (s2[0] - s0[0])) / det,
      d = ((d2[1] - d0[1]) * (s1[0] - s0[0]) - (d1[1] - d0[1]) * (s2[0] - s0[0])) / det,
      e = d0[0] - a * s0[0] - cc * s0[1], f = d0[1] - b * s0[0] - d * s0[1];
    const gx = (d0[0] + d1[0] + d2[0]) / 3, gy = (d0[1] + d1[1] + d2[1]) / 3, g = 1.07;
    c.save(); c.beginPath(); c.moveTo(gx + (d0[0] - gx) * g, gy + (d0[1] - gy) * g); c.lineTo(gx + (d1[0] - gx) * g, gy + (d1[1] - gy) * g); c.lineTo(gx + (d2[0] - gx) * g, gy + (d2[1] - gy) * g); c.closePath(); c.clip();
    c.transform(a, b, cc, d, e, f);
    const x0 = Math.max(0, bx - 3), y0 = Math.max(0, by - 3), x1 = Math.min(1080, bx + ENV_LACE_FS + 3), y1 = Math.min(1920, by + ENV_LACE_FS + 3);
    c.drawImage(im, x0 * ENV_LACE_SX, y0 * ENV_LACE_SY, (x1 - x0) * ENV_LACE_SX, (y1 - y0) * ENV_LACE_SY, x0, y0, x1 - x0, y1 - y0); c.restore();
  }
  function envDrawFlowersLace(c, t) {
    const im = ENV_LACE_IMG.flw; if (!im) return; const W = ENV_LACE_GW + 1, V = [];
    for (let j = 0; j <= ENV_LACE_GH; j++) for (let i = 0; i <= ENV_LACE_GW; i++) { const x = i * ENV_LACE_FS, y = j * ENV_LACE_FS, d = envFdispLace(x, y, t); V.push([x + d[0], y + d[1]]); }
    for (let j = 0; j < ENV_LACE_GH; j++) {
      const row = ENV_LACE_FC[j]; for (let i = 0; i < ENV_LACE_GW; i++) {
        if (row[i] !== '1') continue;
        const x0 = i * ENV_LACE_FS, y0 = j * ENV_LACE_FS, x1 = x0 + ENV_LACE_FS, y1 = y0 + ENV_LACE_FS, A = V[j * W + i], B = V[j * W + i + 1], C = V[(j + 1) * W + i + 1], D = V[(j + 1) * W + i];
        envFtriLace(c, im, [x0, y0], [x1, y0], [x1, y1], A, B, C, x0, y0); envFtriLace(c, im, [x0, y0], [x1, y1], [x0, y1], A, C, D, x0, y0);
      }
    }
  }
  function envDrawLace(t, cv, tf) {
    if (!cv) return; const c = cv.getContext('2d'); if (!c) return; c.setTransform(1, 0, 0, 1, 0, 0); c.filter = 'none';
    if (!ENV_LACE_IMG.env || !ENV_LACE_IMG.clean || !ENV_LACE_IMG.art || !ENV_LACE_IMG.drp || !ENV_LACE_IMG.drf || !ENV_LACE_IMG.flw) return;
    if (tf === undefined) tf = t;
    const TB = 5.4; // moment the sheet leaves the pocket and comes toward camera
    const th = (170 * envEase(envSeg(t, 1.7, 3.7)) + (t > 3.7 ? 1.6 * Math.exp(-(t - 3.7) * 5) * Math.sin((t - 3.7) * 13) : 0)) * Math.PI / 180;
    const u1 = envEase(envSeg(t, .8, 1.4)), u2 = envEase(envSeg(t, 1.4, 2.4)), lift = u1 * (1 - u2);
    const pA = envEase(envSeg(t, 3.9, TB)), p0 = envEase(envSeg(t, 3.3, 4.0)), q = envEase(envSeg(t, TB, 8.0));
    const sink = 880 * envEase(envSeg(t, TB + .1, 8.4)), gs = 1.035 - .035 * envEase(envSeg(t, 0, TB)), ty0 = -60;
    // rev(r64) item 3: BOTH letter dwells lengthened — the user reads the
    // names on THIS canvas card (surat 1 = DZ monogram, surat 2 = names),
    // not on the DOM letter-frame, so R61/R63's DOM-hold lengthening never
    // helped. mono (surat 1) now fully visible 6.2->10.0 asset-s = 1.58s
    // real (was 6.2->8.0 = 0.75s); txt (surat 2) fully visible 12.2->17.5
    // asset-s = 2.21s real (was 10.2->11.6 = 0.58s). The sheet is already
    // at full size (q=1) from t 8.0, so the extra time is pure hold.
    const mono = envSeg(t, 5.0, 6.2) * (1 - envSeg(t, 10.0, 10.8)), txt = envEase(envSeg(t, 10.8, 12.2)), dimA = .78 * (1 - envEase(envSeg(th, .35, 1.5)));
    c.drawImage(ENV_LACE_IMG.drp, 0, 0, 1080, 1920); // cream lace + rose backdrop
    // ---- envelope group (rests, then sinks) ----
    c.save(); c.translate(540, 960); c.scale(gs, gs); c.translate(-540, -960 + ty0 + sink * ENV_K); c.scale(ENV_K, ENV_K);
    c.save(); c.filter = 'blur(26px)'; c.fillStyle = envRgba(.65); c.fillRect(110, ENV_HY + 22, 735, ENV_BY - ENV_HY + 4); c.restore();
    if (th >= Math.PI / 2) envDrawFlapLace(c, th);
    c.save(); c.beginPath(); c.rect(102, ENV_HY, 735, ENV_BY - ENV_HY); c.clip();
    const ig = c.createLinearGradient(0, ENV_HY, 0, ENV_BY); ig.addColorStop(0, '#2a0208'); ig.addColorStop(.5, '#430812'); ig.addColorStop(1, '#34050d'); c.fillStyle = ig; c.fillRect(102, ENV_HY, 735, ENV_BY - ENV_HY);
    const top = c.createLinearGradient(0, ENV_HY, 0, ENV_HY + 170); top.addColorStop(0, envRgba(.55 * Math.min(1, th * 3))); top.addColorStop(1, envRgba(0)); c.fillStyle = top; c.fillRect(102, ENV_HY, 735, 170); c.restore();
    c.fillStyle = 'rgba(150,34,46,.55)'; c.fillRect(102, ENV_HY - 1, 735, 2.2);
    if (t < TB) { // stage A: sheet still between interior and front pocket
      const s = .40 + .05 * pA, yb = 1162 - 24 * p0 * 0 - 362 * pA - 24 * p0 + 24 * p0 * 0 + 0, tilt = 5.5 * Math.sin(Math.PI * pA) * Math.PI / 180;
      const yB = 1186 - 24 * p0 - (1162 - 800) * pA;
      envDrawLetterLace(c, ENV_CX + 3.5 * Math.sin(Math.PI * 2 * pA), yB - 600 * s, s, tilt, .5 * Math.sin(Math.PI * 2 * pA) * Math.PI / 180, pA * .5, dimA, true, mono, 0);
    }
    c.save(); envPoly(c, ENV_POCK); c.clip(); c.drawImage(ENV_LACE_IMG.clean, 0, 0); c.restore();
    envFlapShadowLace(c, th); if (th < Math.PI / 2) envDrawFlapLace(c, th);
    const sc = 1 + .05 * lift, rot = (-1.6 * lift + .9 * Math.sin(Math.PI * 3 * envSeg(t, .9, 2.1)) * lift - .45 * u2) * Math.PI / 180;
    c.save(); c.translate(ENV_SEAL.x, ENV_SEAL.y); c.rotate(rot); c.scale(sc, sc); c.translate(-ENV_SEAL.x, -ENV_SEAL.y - 5 * lift);
    c.save(); c.filter = 'blur(7px)'; c.fillStyle = envRgba(.5 * lift); c.beginPath(); c.ellipse(ENV_SEAL.x + 4, ENV_SEAL.y + 10 + 8 * lift, ENV_SEAL.rx, ENV_SEAL.ry, 0, 0, 7); c.fill(); c.restore();
    c.beginPath(); c.ellipse(ENV_SEAL.x, ENV_SEAL.y, ENV_SEAL.rx + 1, ENV_SEAL.ry + 1, 0, 0, 7); c.clip(); c.drawImage(ENV_LACE_IMG.env, 0, 0); c.restore();
    c.restore();
    // ---- foreground drapery: the envelope sinks behind it ----
    c.drawImage(ENV_LACE_IMG.drf, 0, 1017 * 1920 / 1308, 1080, 291 * 1920 / 1308); envDrawFlowersLace(c, tf);
    // ---- stage B: sheet in front, growing toward camera ----
    if (t >= TB) {
      const s0 = .45 * ENV_K, s1 = 1.13, s = s0 + (s1 - s0) * q, cy = (800 - 270) * ENV_K + ty0 + ((830) - ((800 - 270) * ENV_K + ty0)) * q;
      envDrawLetterLace(c, ENV_CX * ENV_K + (540 - ENV_CX * ENV_K) * q, cy, s, 0, 0, .5 + .5 * q, 0, false, mono, txt);
    }
    const vg = c.createRadialGradient(540, 960, 620, 540, 960, 1300); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,10,15,.14)'); c.fillStyle = vg; c.fillRect(0, 0, 1080, 1920);
  }
  // --- rev(r45): envelope art preload + readiness. The art joins the
  // loader gate (isSceneReady): the button stays disabled until the
  // scene AND the envelope art are ready. A failed image still settles
  // (envAssetsSettled) so a 404 never blocks the door; envAssetsOk
  // false means openEnvelope() skips the canvas animation and goes
  // straight to the door (graceful fallback). ---
  let envAssetsOk = false;
  let envAssetsSettled = false;
  let envUseLace = false; // rev(r53): true when the lace-only assets loaded (lace renderer); false = R45 fallback renderer
  (function loadEnvAssets() {
    // Shared art (identical files for both renderers — loaded once, stored
    // in both image stores): the envelope photos + the invitation card.
    const shared = { clean: 'assets/envelope_clean.webp', env: 'assets/envelope.webp', art: 'assets/invitation.jpg' };
    // Lace-only art (new in r53): the cream lace + rose backdrop, its
    // foreground edge, and the swaying flowers layer.
    const laceOnly = { drp: 'assets/lace_bg_plate.jpg', drf: 'assets/lace_bg_plate_fg.webp', flw: 'assets/lace_flowers.webp' };
    const loadImg = (src, store, k) => new Promise(res => {
      const img = new Image();
      img.onload = () => { store[k] = img; res(true); };
      img.onerror = () => res(false);
      img.src = src;
    });
    // Lace fonts (Great Vibes + Cormorant Garamond, for the monogram /
    // names drawn in code) — best effort: a failed font falls back to a
    // serif face and never blocks the door.
    const loadFont = (name, src) => new Promise(res => {
      try {
        const ff = new FontFace(name, `url(${src})`);
        ff.load().then(f => { document.fonts.add(f); res(true); }).catch(() => res(false));
      } catch (e) { res(false); }
    });
    const fontP = Promise.all([
      loadFont('GV', 'assets/lace_gv.woff2'),
      loadFont('CG', 'assets/lace_cg.woff2'),
    ]);
    // rev(r54): the PROVEN DZ monogram (espresso — gold is ~1.6:1 on the
    // light letter, espresso is ~8:1) for the lace letter. Best effort
    // and NOT part of laceOk: if it fails, envMonogramLace falls back
    // to the code-drawn 'D Z'. It joins the settle gate so the monogram
    // never pops in mid-animation.
    const monoP = loadImg('assets/monogram_dz_espresso.png', ENV_LACE_IMG, 'mono');
    const imgP = Promise.all([
      ...Object.entries(shared).map(([k, src]) => loadImg(src, ENV_IMG, k).then(ok => { if (ok) ENV_LACE_IMG[k] = ENV_IMG[k]; return ok; })),
      ...Object.entries(laceOnly).map(([k, src]) => loadImg(src, ENV_LACE_IMG, k)),
    ]);
    Promise.all([imgP, fontP, monoP]).then(([imgResults]) => {
      const sharedOk = imgResults.slice(0, 3).every(Boolean);
      const laceOk = imgResults.slice(3).every(Boolean);
      envUseLace = sharedOk && laceOk;
      envAssetsOk = sharedOk;
      envAssetsSettled = true;
      if (envAssetsOk && envCanvas) { // sealed still while loading
        if (envUseLace) envDrawLace(0, envCanvas, 0);
        else envDraw(0, envCanvas);
      }
      startEnvIdleFlowers(); // rev(r56) item 4a: flowers sway from load.
      updateEnvOpenState();
    });
  })();
  // rev(r56) item 4a: the lace flowers sway FROM PAGE LOAD, not only
  // after 'Buka Undangan' is tapped. The sealed envelope is redrawn at
  // asset-time t=0 (flap closed, seal on, letter inside) with tf = real
  // seconds, so only the flower mesh-warp moves — the envelope itself
  // stays sealed. Throttled to ~30fps (the sway periods are 1.3-4.6s,
  // so 30fps is smooth and halves the redraw cost on low-end phones).
  // The loop self-stops the moment the envelope starts opening
  // (envOpening) — playEnvCanvas owns the canvas from then on.
  let envIdleRaf = 0, envIdleLastMs = 0;
  function envIdleFlowers(nowMs) {
    envIdleRaf = 0;
    if (appState !== 'ENVELOPE' || envOpening || envOpened) return;
    if (!envUseLace || !envCanvas) return; // R45 fallback has no flowers.
    if (nowMs - envIdleLastMs >= 33) {
      envIdleLastMs = nowMs;
      envDrawLace(0, envCanvas, nowMs / 1000);
    }
    envIdleRaf = requestAnimationFrame(envIdleFlowers);
  }
  function startEnvIdleFlowers() {
    if (!envIdleRaf && !envOpening) envIdleRaf = requestAnimationFrame(envIdleFlowers);
  }
  function isSceneReady() {
    return (texCritTotal === 0 || texCritLoaded >= texCritTotal) && fontsReady && envAssetsSettled;
  }
  function updateEnvProgress() {
    if (!envLoaderLine) return;
    const pct = texCritTotal > 0 ? Math.min(100, (texCritLoaded / texCritTotal) * 100) : 100;
    envLoaderLine.style.width = pct.toFixed(1) + '%';
    updateEnvOpenState(); // rev(r42): re-evaluate the button on every load.
  }
  // rev(r42): LOADER GATING — "Buka Undangan" must NOT open while the
  // scene is still loading (isSceneReady() false). The button starts
  // disabled (see index.html) and stays disabled until the loader is
  // full; then it enables and a clear ready notification fires (a toast
  // "Undangan siap dibuka" + the hint line flips + the button pulses
  // gold). This is the single authority: it runs on every texture/font
  // progress event (updateEnvProgress / checkSceneReady) and once at
  // init. The toast is transient (1.2s); the pulse + the hint line are
  // the persistent ready state.
  // rev(r61) item 4: R2 warm-up renders (called from updateEnvOpenState
  // the first time the scene is ready). Poses are the real tour poses
  // (R2 entry t 20.5, gal1 dwell, savedate wing, finale dwell) so the
  // frustum covers the R2 wall/floor/ceiling, the gallery frames +
  // ornaments, the portal curtain and the finale wall. The fade loop
  // hides moment groups at simTime 0 (op 0 -> visible false), so a plain
  // render would skip them and their textures would NOT upload — the
  // warm-up forces those meshes visible for these renders only (the
  // next renderFrame re-derives visibility from simTime, so the
  // override is transient). FOV 64 (widest) draws the most. The camera
  // is restored to the intro pose afterwards; the envelope stage covers
  // the canvas, so nothing is ever seen. (Runs only once ready is true,
  // i.e. after the IIFE body ran — floatFades/sampleCamera exist by then.)
  let entryWarmedUp = false;
  function warmupEntryRenders() {
    if (entryWarmedUp) return;
    entryWarmedUp = true;
    const savedVis = [];
    for (const f of floatFades) for (const it of f.items) { savedVis.push([it.mesh, it.mesh.visible]); it.mesh.visible = true; }
    const poses = [
      { p: [0.00, 0.15, -15.80], l: [0.00, 0.20, -21.0] },
      { p: [-0.28, 0.20, -16.00], l: [-3.40, 0.20, -21.0] },
      { p: [0.00, 0.15, -30.00], l: [0.00, 0.10, -35.9] },
      { p: [0.00, -0.05, -55.20], l: [0.00, -0.25, -63.0] }
    ];
    const prevFov = camera.fov;
    camera.fov = 64; camera.updateProjectionMatrix();
    for (const pose of poses) {
      camera.position.set(pose.p[0], pose.p[1], pose.p[2]);
      camera.lookAt(pose.l[0], pose.l[1], pose.l[2]);
      renderer.render(scene, camera);
    }
    camera.fov = prevFov; camera.updateProjectionMatrix();
    const intro = sampleCamera(0);
    camera.position.set(intro.x, intro.y, intro.z + doorIntroDolly);
    camera.lookAt(intro.lx, intro.ly, intro.lz);
    for (const pair of savedVis) pair[0].visible = pair[1];
  }
  function updateEnvOpenState() {
    const ready = isSceneReady();
    if (envOpenBtn) {
      envOpenBtn.disabled = !ready;
      envOpenBtn.classList.toggle('env-ready', ready);
    }
    // rev(r56) item 1d: ONE status line only — the old .env-lock-hint
    // ('Memuat undangan… tombol aktif saat loader penuh') duplicated the
    // loader text below the track ('Memuat undangan…'); the user asked
    // for the duplicate gone. The single loader line now carries both
    // states: loading, and the ready instruction ('ketuk ikon amplop',
    // which the icon-only button needs). It is always visible (CSS
    // opacity 1) instead of only appearing while the envelope waits.
    if (envLoaderText) {
      envLoaderText.textContent = ready
        ? 'Undangan siap dibuka — ketuk ikon amplop'
        : 'Memuat undangan…';
    }
    if (ready && !envReadyNotified) {
      envReadyNotified = true;
      // rev(r61) item 4: warm-up — render the R2 entry + a gallery dwell
      // + the wing + the finale once, now, while the envelope still covers
      // the screen. This forces the GPU upload + shader compile for the R2
      // textures BEFORE the camera ever arrives, so entry cannot hitch on
      // a first-use upload (the 'baru kerender' pop). Runs once; the next
      // renderFrame resets the camera/FOV from simTime.
      warmupEntryRenders();
      showToast('Undangan siap dibuka');
    }
  }
  function checkSceneReady() {
    updateEnvOpenState(); // rev(r42): the fonts-ready path also enables.
    if (envFadePending && isSceneReady()) {
      envFadePending = false;
      requestEnvelopeFinish();
    }
  }
  function requestEnvelopeFinish() {
    // The envelope fade + door are gated on scene readiness. If the scene
    // is ready, fade the envelope and show the door after the fade
    // (440ms, or immediately for reduced motion). If not, wait — the
    // envelope stays visible with the loader line progressing, and
    // checkSceneReady() resumes this when the last texture/font lands.
    if (!isSceneReady()) {
      envFadePending = true;
      return;
    }
    if (envStage) envStage.classList.add('env-fade');
    const wait = prefersReducedMotion ? 0 : 440;
    setTimeout(finishEnvelope, wait);
  }
  function finishEnvelope() {
    if (envOpened) return;
    envOpened = true;
    // rev(r54): clear the letter-mode class (it only hides the Tap!
    // prompt now — no header shrink since r54) and reset the envelope
    // canvas/frame state.
    if (doorUI) doorUI.classList.remove('env-letter-mode');
    // rev(r61) item 1a: do NOT remove 'env-fading' from the canvas/bg
    // here. The canvas keeps its last letter frame; removing the fade
    // would pop the letter back to opacity 1 at the exact moment the
    // stage starts its 0.45s dissolve — the letter flashes again for
    // the whole dissolve (the R60 phone report). Leaving the fade on
    // keeps the canvas invisible inside the dissolving stage, so the
    // door is revealed cleanly. Safe: the stage is never re-shown
    // (replay goes straight to IDLE), and a fresh load starts
    // without the class.
    if (envLetterFrame) envLetterFrame.classList.remove('show', 'zoom');
    // rev(r60) item 2: snap the dolly to its end value (the tween ends
    // here) and dissolve the stage instead of cutting it — #env-stage
    // has a 0.45s opacity transition, so the .env-done class fades it
    // out before display:none lands (500ms). The stage also stops
    // intercepting taps at once, so the bell is tappable the instant
    // IDLE begins. rev(r63) item 1: the swing is NOT snapped open here
    // anymore — the door stays CLOSED at IDLE; it opens only from the
    // bell trigger, driven by the keyframe door (gated in renderFrame).
    doorPreSwing = 0; doorIntroDolly = 0;
    if (envStage) { envStage.style.pointerEvents = 'none'; envStage.classList.add('env-done'); setTimeout(() => { envStage.style.display = 'none'; }, 500); }
    if (doorUI) doorUI.classList.remove('hidden');
    // rev(r52): belt-and-braces — the door always appears at the intro
    // pose (t=0), even if simTime was somehow advanced before IDLE.
    simTime = 0;
    appState = 'IDLE';
    updateSkipVisibility();
    scheduleAutoBell(); // rev(r56) item 2: bell rings itself (rev(r61) item 1c: after 0.6s, was 1.5s).
    pumpDeferredQueue(); // rev(p0-ws2): the door is showing and the camera is still in R1 — start the deferred queue (R2 first, 3-parallel).
  }
  // rev(r60) item 2: ONE continuous letter->door motion. The R59
  // speed-up (6.5s) still felt stiff because the letter sat fully
  // visible for a 0.5s dead beat (crossfade + settle) before zooming,
  // and the 3D room behind it never moved. Now a single 2.5s tween
  // (rev(r63) item 3: was 1.5s — the dolly stretches to span the
  // longer letter phase, so the 3D room keeps moving under the letter
  // instead of going still) drives the camera (dolly in from z +2.5,
  // ease-in-out) while the letter zooms from the same start on the
  // same curve (rev(r70) item 3: was starting at +1800ms, after a
  // 1.8s still hold — the hold is deleted, zoom + dolly now span the
  // same 2.5s in phase) — no dead beat, no cut. The doors do NOT
  // swing here anymore (rev(r63) item 1): they stay shut until the
  // bell. finishEnvelope snaps the end values; the tween also
  // completes on its own.
  function tweenLetterToDoor() {
    const T0 = performance.now(), DUR = 2500; // rev(r63) item 3: was 1500 — the dolly spans the 2.5s letter phase, in phase with the frame zoom (rev(r70): same 2.5s, same easeInOutCubic).
    const step = now => {
      const p = Math.min(1, (now - T0) / DUR);
      const easeInOut = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      // rev(r63) item 1: the door does NOT swing here anymore. R60
      // swung doorPreSwing 0->1 during the letter phase, so the door
      // was already fully open when the bell rang — the exact 'pintu
      // kebuka duluan' the user called fatal. The door stays CLOSED
      // through the letter phase and IDLE; it opens from the bell
      // trigger on, driven by the keyframe door (pose.door, gated in
      // renderFrame). Only the camera dollies in (2.5 -> 0) under the
      // letter.
      doorIntroDolly = 2.5 * (1 - easeInOut);
      if (p < 1) requestAnimationFrame(step);
      else { doorIntroDolly = 0; }
    };
    requestAnimationFrame(step);
  }
  // rev(r45): LETTER-FRAME PHASES — after the canvas opening, the
  // envelope canvas + backdrop fade and the DOM letter-frame (the same
  // rose/gold card with a transparent window) fades in, with the 3D
  // door + bell room visible through the window; the frame then zooms
  // continuously (rev(r70): no more still hold — the whole 2.5s phase
  // is one zoom, in phase with the dolly) and fades, and the door
  // appears.
  function envCrossfadeToLetter() {
    if (appState !== 'ENVELOPE') return; // user skipped mid-animation
    // rev(r54): show the door UI behind the stage (the bell visible
    // through the letter window) and hide the Tap! prompt until the door
    // appears (IDLE). NO header shrink anymore — the user wants the door
    // shown directly, no text shrinking/tweaking; the letter-frame top
    // band is clipped away (CSS), so the door shows whole through the
    // window (rev(r60) item 1: the header is deleted). rev(r63) item 3
    // history: the hold was LENGTHENED (0.8s -> 1.8s) because the second
    // letter's dwell was thought too short — but rev(r64) proved the
    // user reads the names on the CANVAS card, not this frame (the
    // frame carries no text since r60), so the 1.8s hold was a dead
    // beat, not reading time. rev(r70) item 3 DELETES the hold: the
    // zoom starts with the crossfade and spans the whole 2.5s phase
    // (CSS .show, 2.5s easeInOutCubic = the dolly's curve); the exit
    // stays smooth (see finishEnvelope).
    if (doorUI) { doorUI.classList.remove('hidden'); doorUI.classList.add('env-letter-mode'); }
    if (envCanvas) envCanvas.classList.add('env-fading');
    if (envBg) envBg.classList.add('env-fading');
    if (envLetterFrame) envLetterFrame.classList.add('show');
    // rev(r60) item 2: ONE continuous motion, no dead beat. The R59
    // speed-up still felt stiff: the letter sat fully visible for a
    // 0.5s crossfade+settle doing nothing, then zoomed, while the 3D
    // room behind it never moved. Now the zoom starts WITH the
    // crossfade (rev(r70) item 3: was +1800ms after a 1.8s still hold —
    // by then the dolly was ~91% done, so the door barely moved while
    // the frame burst 1 -> 1.3 in 0.7s) and the tween (dolly only — the
    // door stays shut until the bell, rev(r63) item 1) starts at once
    // and spans the whole 2.5s phase on the SAME easeInOutCubic as the
    // frame zoom (CSS .show, 2.5s) — letter zooms, camera dollies in,
    // all at once, in a single gesture, in phase.
    // (rev(r59) item 5 history: crossfade was 0.6s -> 0.4s, settle
    // 0.2s -> 0.1s, zoom 1.2s -> 0.7s — the settle is now deleted;
    // rev(r63) item 3 history: the 1.8s hold, deleted by rev(r70).)
    tweenLetterToDoor();
    setTimeout(envZoomLetter, 2100); // rev(r70) item 3: was 1800 (rev(r63) item 3) — the zoom now runs the whole phase from .show; .zoom only fades the frame out in the last 0.4s (2100+400 = 2500 = dolly end). Total letter phase stays 2.5s.
  }
  function envZoomLetter() {
    if (appState !== 'ENVELOPE') return; // user skipped mid-animation
    if (envLetterFrame) envLetterFrame.classList.add('zoom');
    setTimeout(finishEnvelope, 400); // rev(r70) item 3: was 700 — .zoom now only fades the frame out (0.4s); the zoom itself already ran the whole phase from .show. 2100+400 = 2500 = dolly end (rev(r59) item 5 history: zoom 1.2s -> 0.7s).
  }
  function playEnvCanvas() {
    const t0 = performance.now();
    // rev(r53): the active renderer decides the duration/speed — lace
    // 17.5s at 2.4x (~7.3s real) or R45 8.6s at 2.2x (~3.9s real).
    // rev(r59) item 5: was 1.6x (~7.3s) / 1.8x (~4.8s).
    const DUR = envUseLace ? ENV_LACE_DUR : ENV_R45_DUR;
    const SPEED = envUseLace ? ENV_LACE_SPEED : ENV_R45_SPEED;
    const step = now => {
      if (appState !== 'ENVELOPE') return; // user skipped — stop the loop
      const realT = (now - t0) / 1000;
      const assetT = Math.min(realT * SPEED, DUR);
      if (envUseLace) envDrawLace(assetT, envCanvas, realT); // tf = real time: the flowers sway at real-time speed
      else envDraw(assetT, envCanvas);
      if (assetT < DUR) requestAnimationFrame(step);
      else envCrossfadeToLetter();
    };
    requestAnimationFrame(step);
  }
  function openEnvelope() {
    // rev(r42): loader gate — a tap while the scene is still loading does
    // nothing (the button is disabled, so this is a belt-and-braces guard
    // for programmatic / keyboard activation).
    if (!isSceneReady()) return;
    if (appState !== 'ENVELOPE') return;
    if (envOpening || envOpened) return;
    envOpening = true;
    // rev(r58) item 2: the envelope tap is the user gesture that unlocks
    // audio — the HUM starts here (ENVELOPE territory) and plays under
    // the whole opening until the bell hands over to the nasheed.
    if (!muted) { const h = ensureAmbience(); if (h) h.play().catch(() => {}); }
    // Reduced motion: no flap/letter choreography — go straight to the
    // readiness gate (the envelope fades as soon as the scene is ready).
    if (prefersReducedMotion) { requestEnvelopeFinish(); return; }
    // Envelope art failed to load: skip the canvas animation (graceful).
    if (!envAssetsOk) { requestEnvelopeFinish(); return; }
    if (envStage) envStage.classList.add('opening'); // fades the controls out
    playEnvCanvas();
  }
  if (envOpenBtn) envOpenBtn.addEventListener('click', openEnvelope);
  // rev(r59) item 3: the full-screen canvas tap is DELETED (was rev(r45): tapping the envelope itself opens it). Only the ✉️ button opens the envelope now — the user asked that the button alone be tappable; the button is the welcoming element, the rest of the screen must not open it. Button handler above stays, with its loader gate + ready pulse.
  updateEnvOpenState(); // rev(r42): the button starts disabled (scene not ready yet).


  // =========================================================================
  // 2. DUAL-ROOM MOOD PALETTE (M1 BRIGHT CONSERVATORY -> M2 MOODY VELVET HALL -> STARLIGHT)
  // Strictly ZERO #000000 everywhere! M2 uses rich espresso-maroon (#241712 / #332018).
  // =========================================================================
  const CHAPTER_TEMPS = [
    { t:  0.0, fog: '#EDE4D3', bg: '#FAF6EE', wall: '#F8F3EA', floor: '#EFE5D4', ceil: '#FAF6EE', glow: '#FFE7BD', dark: 0.0 },
    { t: 15.5, fog: '#ECE2CE', bg: '#F8F2E4', wall: '#F5EEE0', floor: '#EDE2CF', ceil: '#F8F2E7', glow: '#FFE6B8', dark: 0.0 },
    // M2 lifted ~22% (rev(m2)): walls/floor/fog readable, still far darker than M1.
    // rev(mood): M2 + finale wall/floor/ceil x0.80 -- moody darkness with pools
    // of light; M1 stops untouched, fog/bg/glow/dark untouched.
    { t: 19.9, fog: '#472B21', bg: '#362018', wall: '#6B4439', floor: '#583A2A', ceil: '#4D352B', glow: '#FFCEA0', dark: 0.72 },
    { t: 37.4, fog: '#3E261D', bg: '#2E1C16', wall: '#633E34', floor: '#543628', ceil: '#4A3229', glow: '#FFDA9E', dark: 0.85 }, // rev(r34): +6.0 (gal4 offset — late gallery)
    // rev(r12): stops after the calendar/Kasih dwell extensions shift with
    // the tour (+2s after the cal leave, +2s more after the Kasih leave),
    // so each station keeps the mood it had (49.0 -> 51.0, 58.0 -> 62.0,
    // 66.0 -> 70.0 = new TOTAL_DURATION).
    // rev(r21): closing->finale +3.0s — finale stop 62.0 -> 65.0, end stop
    // 70.0 -> 73.0 = new TOTAL_DURATION.
    // rev(r22): closing->finale +5.0s (longer room + journey) — finale stop
    // 65.0 -> 70.0, end stop 73.0 -> 78.0 = new TOTAL_DURATION.
    // rev(r26): closing->finale retimed -4.0s — finale stop 70.0 -> 66.0,
    // end stop 78.0 -> 74.0 = new TOTAL_DURATION.
    { t: 54.9, fog: '#362E26', bg: '#29221C', wall: '#5A4A3A', floor: '#4C3A2C', ceil: '#42362D', glow: '#D9F0C7', dark: 0.88 }, // rev(r34): +8.0 (Kasih)
    { t: 63.9, fog: '#1A0B0A', bg: '#2A100F', wall: '#481D26', floor: '#5A2630', ceil: '#220C10', glow: '#FFE6A3', dark: 1.0 }, // rev(r56): was 74.0 (finale transit — closing deleted, transit now ends 68.6)
    { t: 71.9, fog: '#1A0B0A', bg: '#2A100F', wall: '#481D26', floor: '#5A2630', ceil: '#220C10', glow: '#FFE6A3', dark: 1.0 } // rev(r56): was 82.0 (= TOTAL_DURATION)
  ].map(c => ({
    t: c.t,
    fog: new THREE.Color(c.fog),
    bg: new THREE.Color(c.bg),
    wall: new THREE.Color(c.wall),
    floor: new THREE.Color(c.floor),
    ceil: new THREE.Color(c.ceil),
    glow: new THREE.Color(c.glow),
    dark: c.dark
  }));

  function sampleChapterTemp(tSec) {
    const t = Math.max(0, Math.min(TOTAL_DURATION, tSec));
    let i = 0;
    while (i < CHAPTER_TEMPS.length - 2 && t >= CHAPTER_TEMPS[i + 1].t) i++;
    const a = CHAPTER_TEMPS[i], b = CHAPTER_TEMPS[i + 1];
    const u = Math.max(0, Math.min(1, (t - a.t) / Math.max(0.001, b.t - a.t)));
    const e = u * u * (3 - 2 * u);
    return {
      fog: a.fog.clone().lerp(b.fog, e),
      bg: a.bg.clone().lerp(b.bg, e),
      wall: a.wall.clone().lerp(b.wall, e),
      floor: a.floor.clone().lerp(b.floor, e),
      ceil: a.ceil.clone().lerp(b.ceil, e),
      glow: a.glow.clone().lerp(b.glow, e),
      dark: a.dark + (b.dark - a.dark) * e
    };
  }
  // =========================================================================
  // 3. THREE.JS SCENE, RENDERER & HIGH-DPI PROCEDURAL TEXTURE FACTORIES
  // =========================================================================
  function activateStaticFallback() {
    if (doorUI) doorUI.style.display = 'none';
    if (envStage) envStage.style.display = 'none'; // rev(r40): no WebGL = no envelope gate either; the static fallback is the content.
    if (ambientControls) ambientControls.style.display = 'none';
    if (canvas) canvas.style.display = 'none';
    if (webglFallback) webglFallback.hidden = false;

    const fbCopy = document.getElementById('fb-copy-rek');
    if (fbCopy) {
      fbCopy.addEventListener('click', () => {
        try { navigator.clipboard.writeText('1410019016658'); } catch (_) {}
        fbCopy.textContent = '✓ Tersalin';
        setTimeout(() => { fbCopy.textContent = 'Salin Mandiri'; }, 2000);
      });
    }
    const fbForm = document.getElementById('fb-rsvp-form');
    const fbList = document.getElementById('fb-wishes-list');
    const renderFbWishes = () => {
      if (!fbList) return;
      let items = [];
      try { items = JSON.parse(localStorage.getItem(WISHES_KEY) || '[]'); } catch (_) {}
      fbList.innerHTML = items.length
        ? items.slice(0, 10).map(w => `<div class="wish-item" style="background:rgba(58,43,30,0.06);color:#3A2B1E;"><strong>${w.name}</strong> (${w.status})<br>${w.wish}</div>`).join('')
        : '<div class="wish-item" style="background:rgba(58,43,30,0.06);color:#3A2B1E;">Jadilah yang pertama menuliskan doa restu untuk Dina &amp; Zulfan.</div>';
    };
    renderFbWishes();
    if (fbForm) {
      fbForm.addEventListener('submit', e => {
        e.preventDefault();
        const name = (document.getElementById('fb-rsvp-name')?.value || '').trim();
        const status = document.getElementById('fb-rsvp-status')?.value || 'Hadir';
        const wish = (document.getElementById('fb-rsvp-wish')?.value || '').trim();
        if (!name || !wish) return;
        let items = [];
        try { items = JSON.parse(localStorage.getItem(WISHES_KEY) || '[]'); } catch (_) {}
        items.unshift({ id: `fb_${Date.now()}`, ownerId: myOwnerId, name, status, wish, ts: Date.now() });
        try { localStorage.setItem(WISHES_KEY, JSON.stringify(items)); } catch (_) {}
        document.getElementById('fb-rsvp-wish').value = '';
        renderFbWishes();
      });
    }
  }

  let hasWebGLContext = false;
  try {
    const probe = document.createElement('canvas');
    hasWebGLContext = Boolean(window.WebGLRenderingContext && (probe.getContext('webgl2') || probe.getContext('webgl') || probe.getContext('experimental-webgl')));
  } catch (_) {
    hasWebGLContext = false;
  }
  if (!hasWebGLContext) {
    activateStaticFallback();
    return;
  }

  // rev(p0-ws2): mobile GPUs get no MSAA + DPR cap 1.5 (was: antialias +
  // DPR cap 2 on every device). Desktop keeps AA + cap 2. 'pointer:
  // coarse' catches phones/tablets; the width check catches small
  // desktop windows and narrow devtools viewports.
  const isMobileGPU = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 768;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobileGPU, powerPreference: 'high-performance' });
  } catch (_) {
    activateStaticFallback();
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileGPU ? 1.5 : 2));
  // rev(p0-ws2): context loss (GPU crash / tab discarded). preventDefault
  // lets the context be restored; while lost the main loop is paused
  // (ws2PauseLoop, defined near animate) so render() is never called on
  // a dead context. On restore the loop resumes — three.js re-uploads
  // textures; if the scene still looks broken the toast tells the user
  // to reload, and the static fallback remains the safety net.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ws2PauseLoop(); showToast('Grafis dijeda \u2014 mencoba memulihkan\u2026'); });
  canvas.addEventListener('webglcontextrestored', () => { ws2ResumeLoop(); showToast('Grafis dipulihkan'); });
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xEDE4D3);
  scene.fog = new THREE.Fog(0xEDE4D3, 14, 42);

  const camera = new THREE.PerspectiveCamera(54, 9 / 16, 0.1, 180);
  camera.position.set(0, 0, 14.2);

  function resize() {
    const rect = stageWrap.getBoundingClientRect();
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const texLoader = new THREE.TextureLoader();
  // rev(p0-ws2): TEXTURE CACHE + CRITICAL/DEFERRED SPLIT.
  // (a) CACHE — one URL loads once, ever. The 5 mirrored-pair duplicates
  // (momen1_akad, botanical_altar_white, lamps-red, mandiri_frame_clear,
  // r2_orn_sconce) used to download + GPU-upload twice; now the second
  // call returns the same Texture object. Callers that mutate the
  // returned texture (wrapS/repeat) are safe: no shared URL is mutated
  // by more than one call site in this file (verified at patch time).
  // (b) CRITICAL vs DEFERRED — loadTex(src, onLoad, onError, opts):
  // opts.defer (default false) + opts.prio (tour second) + opts.fallback
  // (null = transparent placeholder, or a hex palette colour for opaque
  // walls/floors/ceilings). Critical textures keep the old behaviour and
  // still gate the envelope button (texCritTotal/texCritLoaded). Deferred
  // textures return a placeholder texture IMMEDIATELY (a real 2x2 canvas
  // — transparent, or a flat palette colour — so the material never
  // samples an incomplete texture and no black quad can appear) and queue
  // the network load; pumpDeferredQueue() (from finishEnvelope) loads
  // them 3-parallel, lowest prio first, and fills the placeholder's
  // .image in place — every material already references that object, so
  // no map swap is needed at the call sites. The R49 onLoad-swap
  // callbacks (ornaments, gallery frames, finale backdrop) still fire
  // with the (now filled) placeholder texture. A failed deferred load
  // keeps its placeholder (transparent or palette colour) and never
  // blocks anything.
  const texCache = new Map(); // src -> { tex, loaded, failed, waiters: [{onLoad, onError}] }
  const deferredQueue = []; // { src, prio } — sorted at pump time
  let deferredPumping = false;
  let ws2DeferredInFlight = 0;
  const WS2_DEFER_CONCURRENCY = 3;
  // One tiny canvas per placeholder colour ('t' = transparent). Shared
  // across textures of the same colour; each Texture object is still its
  // own (callers set wrap/repeat per texture).
  const ws2PlaceholderCanvases = new Map();
  function ws2PlaceholderTex(fallback) {
    const key = fallback == null ? 't' : ('c' + fallback.toString(16));
    let cv = ws2PlaceholderCanvases.get(key);
    if (!cv) {
      cv = document.createElement('canvas'); cv.width = 2; cv.height = 2;
      const cx = cv.getContext('2d');
      if (fallback == null) cx.clearRect(0, 0, 2, 2);
      else { cx.fillStyle = '#' + fallback.toString(16).padStart(6, '0'); cx.fillRect(0, 0, 2, 2); }
      ws2PlaceholderCanvases.set(key, cv);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  // rev(r38): optional onLoad / onError callbacks — the corridor-vista
  // backdrop must stay invisible when its texture file is missing (not
  // uploaded yet), instead of rendering a black quad.
  // rev(r40): LOADER tracking — every CRITICAL request counts toward
  // texCritTotal and every completion (load OR error, so a 404 never
  // blocks the door) counts toward texCritLoaded; the envelope progress
  // line + the scene-ready gate read these. The caller's own
  // onLoad/onError still run.
  function loadTex(src, onLoad, onError, opts = {}) {
    const defer = !!opts.defer, prio = opts.prio || 99;
    const cached = texCache.get(src);
    if (cached) {
      if (cached.loaded) { if (onLoad) onLoad(cached.tex); return cached.tex; }
      if (cached.failed) { if (onError) onError(new Error('ws2: texture failed earlier: ' + src)); return cached.tex; }
      // Still in flight: attach the callbacks and share the texture. A
      // critical caller of an in-flight DEFERRED texture does not promote
      // it — it stays queued (this never happens in the current call
      // order: every shared URL's critical call precedes its deferred one).
      if (onLoad || onError) cached.waiters.push({ onLoad, onError });
      return cached.tex;
    }
    if (defer) {
      const tex = ws2PlaceholderTex(opts.fallback != null ? opts.fallback : null);
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); // rev(p0-ws2): deferred = aniso 4, not 8
      const rec = { tex, loaded: false, failed: false, waiters: [] };
      if (onLoad || onError) rec.waiters.push({ onLoad, onError });
      texCache.set(src, rec);
      deferredQueue.push({ src, prio });
      return tex;
    }
    texCritTotal++;
    const _onLoad = onLoad, _onError = onError;
    const rec = { tex: null, loaded: false, failed: false, waiters: [] };
    texCache.set(src, rec);
    const wrappedLoad = (tex) => {
      texCritLoaded++; updateEnvProgress();
      rec.tex = tex; rec.loaded = true;
      if (_onLoad) _onLoad(tex);
      for (const w of rec.waiters) if (w.onLoad) w.onLoad(tex);
      rec.waiters.length = 0;
      checkSceneReady();
    };
    const wrappedError = (err) => {
      texCritLoaded++; updateEnvProgress();
      rec.failed = true;
      if (_onError) _onError(err);
      for (const w of rec.waiters) if (w.onError) w.onError(err);
      rec.waiters.length = 0;
      checkSceneReady();
    };
    const t = texLoader.load(src, wrappedLoad, undefined, wrappedError);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    rec.tex = t;
    return t;
  }
  // rev(p0-ws2): pump the deferred queue — 3 parallel, lowest prio
  // (earliest tour second) first. Called once from finishEnvelope, when
  // the door appears and the camera is still in R1, so R2 (prio 20) has
  // the whole R1 dwell to arrive before the camera gets there.
  function pumpDeferredQueue() {
    if (deferredPumping) return;
    deferredPumping = true;
    deferredQueue.sort((a, b) => a.prio - b.prio);
    const pumpNext = () => {
      while (ws2DeferredInFlight < WS2_DEFER_CONCURRENCY && deferredQueue.length) {
        const item = deferredQueue.shift();
        const rec = texCache.get(item.src);
        if (!rec || rec.loaded || rec.failed) continue;
        ws2DeferredInFlight++;
        texLoader.load(item.src, (loadedTex) => {
          ws2DeferredInFlight--;
          rec.loaded = true;
          rec.tex.image = loadedTex.image; // fill the placeholder in place — every material already references this object
          rec.tex.needsUpdate = true;
          for (const w of rec.waiters) if (w.onLoad) w.onLoad(rec.tex);
          rec.waiters.length = 0;
          pumpNext();
        }, undefined, (err) => {
          ws2DeferredInFlight--;
          // rev(p0-ws2-fix): retry a failed deferred load (max 2 retries,
          // ~0.5s apart). A single failed request — e.g. a WiFi hiccup —
          // used to leave the texture a transparent placeholder forever:
          // on 11 Dec the finale portal's RIGHT drape never appeared on
          // the user's phone (left was fine) until a page reload. The
          // retry is re-queued with backoff, so the network gets a real
          // moment to recover; only after the retries are spent is the
          // texture marked failed.
          item.attempts = (item.attempts || 0) + 1;
          if (item.attempts <= 2) {
            setTimeout(() => { deferredQueue.push(item); pumpNext(); }, 500 * item.attempts);
            pumpNext();
            return;
          }
          rec.failed = true;
          for (const w of rec.waiters) if (w.onError) w.onError(err);
          rec.waiters.length = 0;
          pumpNext();
        });
      }
    };
    pumpNext();
  }

  function makeCanvasTex(w, h, drawFn, repeatX = 1, repeatY = 1) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (repeatX > 1 || repeatY > 1) {
      tex.wrapS = THREE.MirroredRepeatWrapping;
      tex.wrapT = THREE.MirroredRepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    return tex;
  }

  // rev(p0-ws2): ONE PlaneGeometry per (size, flip, UV-crop). The R2
  // ornament loop alone built 60 near-identical geometries (plus every
  // other addPlane call). The UV crop/flip mutations are baked into the
  // cached geometry, so the key MUST include them — a flipped geometry
  // must never serve a non-flipped mesh. Materials stay per-mesh:
  // floatFades mutates material.opacity/.color per mesh, so sharing a
  // material would cross-fade siblings. (Direct `new THREE.PlaneGeometry`
  // uses elsewhere — door, walls, floors — are one-offs and untouched.)
  const planeGeoCache = new Map();
  function ws2PlaneGeometry(w, h, options) {
    const uv = options.uv;
    const key = w + '|' + h + '|' + (options.flipX ? 1 : 0) + '|' + (options.flipY ? 1 : 0) + '|' +
      (uv ? (uv.rx != null ? uv.rx : 1) + ',' + (uv.ry != null ? uv.ry : 1) + ',' + (uv.ox != null ? uv.ox : 0) + ',' + (uv.oy != null ? uv.oy : 0) : '');
    let g = planeGeoCache.get(key);
    if (!g) {
      g = new THREE.PlaneGeometry(w, h);
      // rev(r21): optional UV crop { rx, ry, ox, oy } — moved here from
      // addPlane (it mutated mesh.geometry after creation; now baked once
      // at creation so a shared geometry is never mutated twice).
      if (uv) {
        const rx = uv.rx != null ? uv.rx : 1, ry = uv.ry != null ? uv.ry : 1;
        const ox = uv.ox != null ? uv.ox : 0, oy = uv.oy != null ? uv.oy : 0;
        const uvAttr = g.attributes.uv;
        for (let i = 0; i < uvAttr.count; i++) {
          uvAttr.setXY(i, ox + uvAttr.getX(i) * rx, oy + uvAttr.getY(i) * ry);
        }
        uvAttr.needsUpdate = true;
      }
      // rev(r64) item 1: flipX mirrors a texture horizontally (u -> 1-u).
      if (options.flipX) {
        const uvAttr = g.attributes.uv;
        for (let i = 0; i < uvAttr.count; i++) uvAttr.setX(i, 1 - uvAttr.getX(i));
        uvAttr.needsUpdate = true;
      }
      // rev(r66): flipY mirrors a texture vertically (v -> 1-v).
      if (options.flipY) {
        const uvAttr = g.attributes.uv;
        for (let i = 0; i < uvAttr.count; i++) uvAttr.setY(i, 1 - uvAttr.getY(i));
        uvAttr.needsUpdate = true;
      }
      planeGeoCache.set(key, g);
    }
    return g;
  }

  function addPlane(parent, srcOrTex, w, h, x, y, z, options = {}) {
    const {
      transparent = true,
      alphaTest = transparent ? 0.12 : 0,
      depthWrite = !transparent,
      rotY = 0,
      rotX = 0,
      side = THREE.FrontSide,
      renderOrder = 2,
      color = 0xFFFFFF,
      opacity = 1.0,
      fog = true
    } = options;
    const map = typeof srcOrTex === 'string' ? loadTex(srcOrTex, undefined, undefined, { defer: !!options.defer, prio: options.prio || 99, fallback: options.fallback != null ? options.fallback : null }) : srcOrTex;
    const mat = new THREE.MeshBasicMaterial({
      map,
      color,
      transparent: transparent || opacity < 1.0,
      opacity,
      depthWrite,
      alphaTest,
      side,
      fog
    });
    // rev(p0-ws2): geometry is shared per (size, flip, UV-crop) — see
    // ws2PlaneGeometry (defined just above addPlane). The UV crop/flip
    // mutations moved INTO that helper (they run once, when the geometry
    // is first created); mutating here would double-apply them to a
    // shared geometry.
    const mesh = new THREE.Mesh(ws2PlaneGeometry(w, h, options), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.rotation.x = rotX;
    mesh.renderOrder = renderOrder;
    parent.add(mesh);
    return mesh;
  }

  // High-DPI 3D Canvas Text Plane Factory + Distance-Based Ethereal Fade Nodes
  const dynamicCanvases = [];
  const cloudFadeNodes = [];

  // rev(r3): DISTANCE fades for floating moment content (no spoilers from
  // afar). Each entry fades its materials in as the camera approaches the
  // group's dwell pose and out as it moves away, driven per frame by the
  // camera's distance to that pose: fully opaque inside dNear, fully gone
  // past dFar. The anchor is the DWELL CAMERA pose, not the element -- the
  // camera passes within ~0 of it at its moment and is 1.9-3.1 units away
  // at the nearest neighbouring station. Fade-in uses one band (0.6-2.6);
  // fade-out (rev(r4)) uses a NARROWER band (0.6-1.4), narrowed once more
  // in rev(r7) to 0.6-1.2 at the user's request -- one small step, still
  // no popping (see the direction-flip note in the loop below). rev(r10):
  // the phone still catches NEITHER fade -- fade-in too fast, fade-out
  // too slow -- so the bands move again: fade-in WIDENED to 0.6-3.6 (a
  // ~50% slower fade rate, ~1.4s at gallery approach speeds, so the
  // element is still visibly brightening as the camera arrives) and
  // fade-out NARROWED to 0.6-0.9 (a ~2x faster dissolve, ~0.14s, so the
  // element is gone while the camera still faces it). The wider in-band
  // can show a faint ghost of the NEXT element at the nearest neighbour
  // (up to ~15% at 2.9 units, dimmed) but it sits off-frame at every
  // station, so no spoiler. The fade is SEEN during the approach and the
  // departure, in frame, instead of finishing before the camera arrives
  // (the time windows it replaces). rev(r11): that r10 retune made it
  // WORSE on the phone -- the fades vanished almost entirely. A sim of
  // the real camera path (33 keyframes, portrait 9:16, FOV 54 deg)
  // measured it: the visible fade (element prominent in frame AND
  // 0.2 < op < 0.8) was 0.00-0.25s at every station (finale 0.70s) --
  // the in-band is crossed at 2-6 u/s so op goes 0.2->0.8 in ~0.2s
  // BEFORE the element is prominent, and the 0.3-wide out-band dissolves
  // in ~0.1s AFTER the camera has already turned away. The distance fade
  // therefore stays ONLY as the anti-spoiler safety net, and a dwell TIME
  // ENVELOPE does the visible work: `timeEnv` = [tIn0, tIn1, tOut0, tOut1];
  // op is multiplied by smoothstep(tIn0, tIn1, t) * (1 -
  // smoothstep(tOut0, tOut1, t)), so each group ramps 0->1 over
  // [arrive-0.3, arrive+0.7] and 1->0 over [leave-0.7, leave+0.3] -- both
  // fades happen IN FRAME, at the dwell, while the camera sits and faces
  // the element. Simulated visible fade with the envelope: 0.83s at
  // every station (0.42s in + 0.42s out). The mesh is hidden while fully faded
  // so it cannot catch raycasts or cost a draw call. Materials get
  // transparent:true so opacity takes effect (each mesh already owns its
  // material -- no cloning). `timeOut` is an optional {t0, t1} time-based
  // fade-out for a group the camera never leaves (the finale: the tour
  // ENDS there, so distance never grows again). `group` names the entry
  // so the ambience glows can ride the same value.
  const floatFades = [];
  const fadeByGroup = {};
  const DIST_FADE_NEAR = 0.6, DIST_FADE_FAR = 3.6, DIST_FADE_OUT_FAR = 0.9;
  // fix(r2): fades also DIM the element -- the darkened room only changed
  // wall/floor/ceil mood colours, but textured planes (photos, plaques) use
  // MeshBasicMaterial with maps, which the mood tint never touches, so they
  // stayed bright in a dark room. Each faded mesh's material colour is now
  // driven by the same fade value: ~0.25 grey when faded out, full white
  // (exact base colour) at full fade-in. `dim=false` opts a group out
  // (the QS mirror, M1 -- no M1 changes).
  function registerFloatFade(meshes, anchor, dim = true, opts = {}) {
    const items = [];
    for (const m of meshes) {
      if (!m || !m.material) continue;
      m.material.transparent = true;
      items.push({ mesh: m, mat: m.material, base: m.material.opacity, baseColor: m.material.color ? m.material.color.clone() : null, dim });
    }
    if (items.length) floatFades.push({ items, anchor, group: opts.group || null, timeOut: opts.timeOut || null, latchAfter: opts.latchAfter || null, timeEnv: opts.timeEnv || null, distOutFar: opts.distOutFar != null ? opts.distOutFar : null, distInFar: opts.distInFar != null ? opts.distInFar : null, op: 0, prevDist: null });
  }

  function makeTextPlane(parent, cw, ch, worldW, worldH, x, y, z, rotY, drawFn, fadeOpts = null) {
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    // rev(r23): NO mipmaps on text textures — the default trilinear
    // minification (mipmap chain) softened every glyph ~2x at the dwell
    // (the QS verse read blurry on the phone). With minFilter Linear
    // the texture minifies by plain bilinear, which stays crisp at the
    // ~2x minification the dwell cameras see (only minor aliasing while
    // the camera is moving). Applies to every text plane (QS, Kasih,
    // calendar, Kasih, Akad, copy button) — all of them are read at a
    // dwell and all benefit.

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldH), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.renderOrder = 14;
    parent.add(mesh);

    const redraw = () => {
      ctx.clearRect(0, 0, cw, ch);
      drawFn(ctx, cw, ch);
      tex.needsUpdate = true;
    };
    redraw();
    dynamicCanvases.push(redraw);

    if (fadeOpts) {
      cloudFadeNodes.push({
        mesh,
        mat,
        pos: new THREE.Vector3(x, y, z),
        fadeFull: fadeOpts.fadeFull ?? 7.0,
        fadeStart: fadeOpts.fadeStart ?? 11.2,
        timeFn: fadeOpts.timeFn || null
      });
    }
    return { mesh, redraw, mat };
  }

  // rev(r10): the optional `stroke` outline added in r8 is REMOVED
  // entirely -- the user (phone) says the black outline looks ugly. The
  // Kasih text now reads by COLOUR (dark on the light-silver plaque),
  // so drawWrapped is back to fill-only for every caller.
  function drawWrapped(ctx, text, x, y, maxW, lineH) {
    const words = text.split(' ');
    let line = '';
    let cy = y;
    const put = (s, yy) => {
      ctx.fillText(s, x, yy);
    };
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        put(line, cy);
        line = words[i];
        cy += lineH;
      } else {
        line = test;
      }
    }
    if (line) put(line, cy);
    return cy + lineH;
  }

  // Organic calligraphic pen-stroke scribble for [SCRIBBLE-ORTU-ZULFAN]
  function drawParentScribble(ctx, cx, cy, w = 440, strokeColor = '#5E4936', progress = 1.0) {
    const p = Math.max(0.05, Math.min(1.0, progress));
    const xStart = cx - w * 0.48;
    const clipW = w * 0.96 * p;
    ctx.save();
    ctx.beginPath();
    ctx.rect(xStart - 16, cy - 42, clipW + 32, 84);
    ctx.clip();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const x0 = cx - w * 0.44;
    const span = w * 0.88;
    ctx.moveTo(x0, cy + 8);
    ctx.bezierCurveTo(x0 + span * 0.05, cy - 22, x0 + span * 0.11, cy + 20, x0 + span * 0.17, cy - 4);
    ctx.bezierCurveTo(x0 + span * 0.22, cy - 20, x0 + span * 0.28, cy + 16, x0 + span * 0.34, cy - 6);
    ctx.bezierCurveTo(x0 + span * 0.40, cy - 24, x0 + span * 0.46, cy + 18, x0 + span * 0.53, cy - 3);
    ctx.bezierCurveTo(x0 + span * 0.60, cy - 18, x0 + span * 0.66, cy + 16, x0 + span * 0.74, cy - 5);
    ctx.bezierCurveTo(x0 + span * 0.82, cy - 20, x0 + span * 0.90, cy + 12, x0 + span, cy - 6);
    ctx.stroke();

    ctx.lineWidth = 2.4;
    ctx.globalAlpha = 0.58;
    ctx.beginPath();
    ctx.moveTo(x0 + span * 0.04, cy + 22);
    ctx.bezierCurveTo(x0 + span * 0.32, cy + 14, x0 + span * 0.68, cy + 21, x0 + span * 0.96, cy + 13);
    ctx.stroke();
    ctx.restore();
  }

  // Borderless dreamy semi-transparent white cloud mist
  function drawCloudAura(ctx, w, h, peakAlpha = 0.88) {
    ctx.save();
    const lobes = [
      [0.50, 0.50, 0.45, 0.44, peakAlpha],
      [0.36, 0.48, 0.28, 0.30, peakAlpha * 0.52],
      [0.64, 0.52, 0.28, 0.30, peakAlpha * 0.52],
      [0.50, 0.39, 0.30, 0.24, peakAlpha * 0.36]
    ];
    for (const [cx, cy, rx, ry, a] of lobes) {
      ctx.save();
      ctx.translate(w * cx, h * cy);
      ctx.scale(1, (ry * h) / (rx * w));
      const r = rx * w;
      const g = ctx.createRadialGradient(0, 0, r * 0.04, 0, 0, r);
      g.addColorStop(0.0, `rgba(255, 253, 248, ${a})`);
      g.addColorStop(0.28, `rgba(252, 249, 238, ${a * 0.72})`);
      g.addColorStop(0.54, `rgba(248, 244, 230, ${a * 0.32})`);
      g.addColorStop(0.78, `rgba(245, 240, 224, ${a * 0.08})`);
      g.addColorStop(1.0, 'rgba(245, 240, 224, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  const groundY = (h, sink = 0.04) => -3.80 + h * 0.5 - sink;

  function drawMirrorGlow(ctx, w, h) {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.48);
    ctx.scale(1, (h * 0.42) / (w * 0.40));
    const r = w * 0.42;
    const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    g.addColorStop(0.0, 'rgba(247, 243, 228, 0.90)');
    g.addColorStop(0.72, 'rgba(242, 236, 214, 0.64)');
    g.addColorStop(1.0, 'rgba(242, 236, 214, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Warm espresso-sepia contact shadows (NEVER #000000!)
  const shadowTex = makeCanvasTex(256, 256, (sctx) => {
    const sg = sctx.createRadialGradient(128, 128, 8, 128, 128, 126);
    sg.addColorStop(0.0, 'rgba(58, 43, 30, 0.42)');
    sg.addColorStop(0.58, 'rgba(58, 43, 30, 0.18)');
    sg.addColorStop(1.0, 'rgba(58, 43, 30, 0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 256, 256);
  });

  function addContactShadow(parent, x, z, rx, rz, y, opacity = 0.85) {
    const mat = new THREE.MeshBasicMaterial({
      map: shadowTex, transparent: true, opacity, depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.renderOrder = 1;
    parent.add(mesh);
    return mesh;
  }

  // Warm glow radial sprite texture
  const glowTex = makeCanvasTex(64, 64, (gctx) => {
    const gg = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gg.addColorStop(0.0, 'rgba(255, 248, 218, 1)');
    gg.addColorStop(0.35, 'rgba(255, 206, 130, 0.56)');
    gg.addColorStop(1.0, 'rgba(255, 178, 92, 0)');
    gctx.fillStyle = gg;
    gctx.fillRect(0, 0, 64, 64);
  });

  const coolGlowTex = makeCanvasTex(64, 64, (gctx) => {
    const gg = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gg.addColorStop(0.0, 'rgba(244, 248, 255, 0.95)');
    gg.addColorStop(0.42, 'rgba(182, 205, 228, 0.45)');
    gg.addColorStop(1.0, 'rgba(160, 188, 216, 0)');
    gctx.fillStyle = gg;
    gctx.fillRect(0, 0, 64, 64);
  });

  // 3D Crystal-Candle Chandelier Factory
  const goldMat = new THREE.MeshBasicMaterial({ color: 0xC2A265 });
  const bronzeMat = new THREE.MeshBasicMaterial({ color: 0x5C432D });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xFFF6DC });
  function makeChandelier(parent, x, bodyY, z, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, bodyY, z);
    g.scale.setScalar(scale);
    const rodLen = 9.2 - bodyY - 0.8;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, rodLen, 6), bronzeMat);
    rod.position.y = 0.8 + rodLen / 2;
    g.add(rod);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), goldMat);
    canopy.position.y = 0.8 + rodLen;
    g.add(canopy);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.3, 8), goldMat);
    column.position.y = 0.15;
    g.add(column);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), goldMat);
    finial.position.y = -0.62;
    g.add(finial);
    const drop = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 8), goldMat);
    drop.position.y = -0.82;
    drop.rotation.x = Math.PI;
    g.add(drop);
    const tiers = [
      { r: 0.42, y: 0.55, n: 6, stick: 0.22 },
      { r: 0.68, y: -0.15, n: 8, stick: 0.26 }
    ];
    for (const tier of tiers) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(tier.r, 0.035, 6, 24), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = tier.y;
      g.add(ring);
      for (let i = 0; i < tier.n; i++) {
        const a = (i / tier.n) * Math.PI * 2;
        const cx = Math.cos(a) * tier.r, cz = Math.sin(a) * tier.r;
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, tier.stick, 6), flameMat);
        stick.position.set(cx, tier.y + tier.stick / 2, cz);
        g.add(stick);
        const flame = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTex, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false
        }));
        flame.position.set(cx, tier.y + tier.stick + 0.12, cz);
        flame.scale.set(0.38, 0.38, 1);
        g.add(flame);
      }
    }
    parent.add(g);
    return g;
  }

  // Procedural Watercolor Gallery Wall, Canopy & Stone Floor Textures (Luminous!)
  const m2WallWatercolorTex = makeCanvasTex(1024, 1024, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#FFFDF8');
    grad.addColorStop(0.55, '#FAF5EA');
    grad.addColorStop(1.0, '#EFE4D0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle watercolor washes & vertical silk drapery folds
    for (let i = 0; i < 16; i++) {
      const x = (i / 16) * w;
      const wg = ctx.createLinearGradient(x, 0, x + w / 16, 0);
      wg.addColorStop(0, 'rgba(232, 218, 194, 0.0)');
      wg.addColorStop(0.5, 'rgba(218, 198, 168, 0.14)');
      wg.addColorStop(1, 'rgba(232, 218, 194, 0.0)');
      ctx.fillStyle = wg;
      ctx.fillRect(x, 0, w / 16, h);
    }

    // Architectural arch molding & antique gold wainscoting trim
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 84, w - 96, h - 190);
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.32)';
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(66, 102, w - 132, h - 226);
    ctx.setLineDash([]);

    // Wainscoting dado rail
    ctx.fillStyle = 'rgba(222, 206, 178, 0.34)';
    ctx.fillRect(0, h - 180, w, 180);
    ctx.fillStyle = 'rgba(194, 162, 101, 0.65)';
    ctx.fillRect(0, h - 184, w, 6);
  }, 5, 1);

  const m2CeilWatercolorTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, w * 0.7);
    grad.addColorStop(0, '#FFFDF9');
    grad.addColorStop(1, '#F2E9D8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, w - 48, h - 48);
  }, 2, 6);


  // =========================================================================
  // 4. MOMENT 1: BRIGHT PHOTOREALISTIC CONSERVATORY (z = +5.5 .. -15.5, w=13.8m)
  // =========================================================================
  const m1Group = new THREE.Group();
  scene.add(m1Group);

  function solidifyCard(node, order = 6, alphaCutoff = 0.35) {
    node.mat.depthWrite = true;
    node.mat.alphaTest = alphaCutoff;
    node.mesh.renderOrder = order;
    return node;
  }

  addPlane(m1Group, 'assets/m1_archway_wall.webp', 25.0, 14.8, 0, 0.55, -15.2, {
    transparent: true, alphaTest: 0.14, depthWrite: true, side: THREE.DoubleSide, renderOrder: 3
  });
  addPlane(m1Group, 'assets/momen1_akad.jpg', 24.0, 11.8, -6.9, 1.8, -4.5, { transparent: false, rotY: Math.PI / 2, renderOrder: 0 });
  addPlane(m1Group, 'assets/momen1_akad.jpg', 24.0, 11.8, 6.9, 1.8, -4.5, { transparent: false, rotY: -Math.PI / 2, renderOrder: 0 });
  addPlane(m1Group, 'assets/m1_ivory_canopy.jpg', 15.0, 22.8, 0, 7.2, -4.5, { transparent: false, rotX: Math.PI / 2, renderOrder: 0 });

  const m1FloorTex = loadTex('assets/m1_floor_stone.jpg');
  m1FloorTex.wrapS = THREE.MirroredRepeatWrapping;
  m1FloorTex.wrapT = THREE.MirroredRepeatWrapping;
  m1FloorTex.repeat.set(3, 5.33); // rev(r40): 5 -> 5.33 keeps the tile size on the longer floor
  // rev(r40): floor EXTENDED 23.0 -> 24.5 (centre z -4.5 -> -5.25) so it
  // reaches z -17.5, past the R1 wall (z -15.2) and the backdrop (z -17.0).
  // The strip of floor visible through the arch in the 1-unit gap between
  // wall and backdrop was the dark-red M2 timber ("red bits peeking
  // below"); now it is the same light stone as the rest of R1, matching
  // the backdrop's bright tiled floor. The M2 floor's near edge moves to
  // z -17.5 to match (edge-to-edge, no overlap, no z-fighting).
  const m1Floor = new THREE.Mesh(
    new THREE.PlaneGeometry(15.0, 24.5),
    new THREE.MeshBasicMaterial({ map: m1FloorTex, color: 0xF5EFE6 })
  );
  m1Floor.rotation.x = -Math.PI / 2;
  m1Floor.position.set(0, -3.80, -5.25);
  m1Group.add(m1Floor);

  // Botanicals & Silk Drapery matching kak_dina.zip Slide 2–4
  // rev(r40): OLIVE DRAPES REMOVED — the green side drapes floated
  // ("ngatung"): the fabric spans y 0-1514 of 1644 in the texture, so on
  // the 8.2-tall plane (centre y 0.4) its bottom sat at y -3.05, 0.75
  // above the floor (y -3.8). The user chose removal, no replacement.
  addPlane(m1Group, 'assets/botanical_calla_vase.png', 1.95, 3.05, -2.95, groundY(3.05), -2.0, { rotY: 0.22, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_altar_white.png', 2.20, 3.30, 3.10, groundY(3.30), -2.6, { rotY: -0.24, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_moss_arch.png', 2.80, 3.15, -5.25, groundY(3.15), -6.6, { rotY: 0.30, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  const m1OrchidL = addPlane(m1Group, 'assets/botanical_orchid_stand.png', 2.55, 3.05, -2.75, groundY(3.05), -10.5, { rotY: 0.14, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_berry_plinth.png', 2.55, 3.15, 2.85, groundY(3.15), -10.5, { rotY: -0.14, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_altar_white.png', 2.30, 3.45, 5.85, groundY(3.45), -11.0, { rotY: -0.30, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  const m1Ginkgo = addPlane(m1Group, 'assets/ginkgo.png', 1.15, 2.00, -3.75, -0.65, -10.2, { rotY: 0.12, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });

  addContactShadow(m1Group, -2.95, -2.0, 1.05, 0.65, -3.79);
  addContactShadow(m1Group, 3.10, -2.6, 1.10, 0.68, -3.79);
  addContactShadow(m1Group, -3.88, -6.8, 1.60, 0.90, -3.79);

  // Left Wing Conservatory: Sage Baroque Oval Mirror (QS. Ar-Rum : 21 — kak_dina Slide 3)
  // rev(r42): QS ZOOM — group x1.20 (mirror 3.75x5.48 -> 4.50x6.58,
  // text 2.55x3.43 -> 3.06x4.12, glow 4.6 -> 5.5 below). Combined with
  // the closer dwell camera (10.5 -> 7.9 units), the oval grows
  // 242 -> ~382px wide and the Arabic ~10 -> ~16px on the phone.
  const qsMirrorMesh = addPlane(m1Group, 'assets/mirror_sage_oval.webp', 4.50, 6.58, -3.9, 0.85, -7.1, { rotY: 0.28, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  const qsText = makeTextPlane(m1Group, 1280, 1720, 3.06, 4.12, -3.88, 0.78, -7.00, 0.28, (ctx, w, h) => {
    drawMirrorGlow(ctx, w, h);
    // rev(r23): NO shadow at all — the r3 dark halo (shadowBlur 14)
    // smudged every glyph on the phone and was the blur the user
    // reported (reproduced in a display-size render: the halo is
    // visible around every glyph, worst on the thin Arabic strokes;
    // without it the same text is crisp). The light glow wash already
    // gives the dark text a light ground, so the shadow bought no
    // contrast. shadowBlur is set to 0 explicitly so no earlier canvas
    // draw can leak a shadow in here. No wording, font or size change.
    ctx.shadowBlur = 0;
    ctx.textAlign = 'center';
    // rev(r42): QS ZOOM — the verse fonts grow ~10-15% on the canvas
    // (Arabic 79 -> ~91px, body/sub/kicker +10%). The auto-fit cap
    // (1080px) still bounds the Arabic (real Amiri ~1012px at 91px), and
    // the 1280x1720 layout still fits (the label ends ~y 1560 < 1720).
    // rev(r59) item 9: Arabic 91px -> ~83px (1.15 -> 1.05), cap 1080 -> 950
    // — the top line nearly touched the oval's gold border (see below).
    const kicker = fpx(w, 'kicker') * 1.10;
    let arabic = fpx(w, 'arabic') * 1.05; // rev(r59) item 9: was 1.15 (~91px) — the top line (real Amiri ~1014px) nearly touched the oval's gold border (inner opening only ~2.49 world at that height vs 2.42 of text); 1.05 lands ~83px (~925px canvas, ~2.21 world) with a safe margin.
    const body = fpx(w, 'body') * 1.10, sub = fpx(w, 'sub') * 1.10, bodyLH = flh(body);
    ctx.fillStyle = '#2B1700';
    ctx.font = '700 ' + kicker + 'px "Cormorant Garamond", serif';
    ctx.fillText('FIRMAN ALLAH SWT', w / 2, 230);
    ctx.fillStyle = '#2B1700';
    // rev(r23): auto-fit the Arabic — a wide fallback font made line 1
    // overflow the oval's gold border (real Amiri: 880px, fits; unshaped
    // / wide fallbacks are far wider). Measure all three lines and
    // shrink the font until the widest fits 950px (165px margin each
    // side of the 1280 canvas). rev(r59) item 9: cap was 1080px — but
    // the oval's inner opening is only ~2.49 world at the top line's
    // height, so 1080px canvas (2.58 world) could still touch the gold
    // border; 950px canvas = 2.27 world, safely inside. Real Amiri at
    // 83px is ~925px < 950px. Also ends the left-edge clipping the verse
    // showed with wide fallback fonts.
    const arLines = ['وَمِنْ اٰيٰتِهٖٓ اَنْ خَلَقَ لَكُمْ مِّنْ اَنْفُسِكُمْ',
      'اَزْوَاجًا لِّتَسْكُنُوْٓا اِلَيْهَا وَجَعَلَ بَيْنَكُمْ',
      'مَّوَدَّةً وَّرَحْمَةً'];
    ctx.font = '700 ' + arabic + 'px "Amiri", serif';
    const arWidest = Math.max(...arLines.map(s => ctx.measureText(s).width));
    if (arWidest > 950) arabic = Math.floor(arabic * 950 / arWidest); // rev(r59) item 9: cap was 1080 — see the note above.
    ctx.font = '700 ' + arabic + 'px "Amiri", serif';
    ctx.fillText(arLines[0], w / 2, 410);
    ctx.fillText(arLines[1], w / 2, 520);
    ctx.fillText(arLines[2], w / 2, 630);
    ctx.fillStyle = '#2B1700';
    ctx.font = 'italic 600 ' + body + 'px "Cormorant Garamond", serif';
    const nextY = drawWrapped(
      ctx,
      '“Dan di antara tanda-tanda kebesaran-Nya ialah Dia menciptakan pasangan-pasangan untukmu agar kamu cenderung dan merasa tenteram kepadanya, serta menjadikan di antaramu rasa kasih dan sayang.”',
      w / 2, 800, w * 0.76, bodyLH
    );
    ctx.fillStyle = '#632C2A';
    ctx.font = '700 ' + sub + 'px "Cormorant Garamond", serif';
    ctx.fillText('QS. AR-RUM : 21', w / 2, nextY + 54);
  });
  // rev(mood): warm ambience glow behind the QS mirror, riding its fade --
  // the mirror appears with its own pool of light; between moments the room
  // stays dark. Sprite faces the camera; the opaque mirror occludes its
  // centre, so only the halo ring shows around the mirror.
  const qsGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  qsGlow.position.set(-3.9, 0.9, -7.3);
  qsGlow.scale.set(5.5, 5.5, 1);
  m1Group.add(qsGlow);
  // rev(r3): QS rides the distance fade (anchor: the QS dwell camera pose).
  // It fades in as the camera approaches the mirror and out as it moves on
  // to the bride/groom -- seen in frame, instead of a time window that
  // finished before the camera arrived. No dimming (M1 -- the dimming
  // applies to Room 2 only).
  // rev(r21): QS fade-in earlier + hold longer — the verse and mirror were
  // appearing slightly too late (in-ramp finished 0.7s after the camera
  // arrived); now the in-ramp completes 0.1s after arrival and the hold
  // runs to the longer dwell end (9.2).
  // rev(r41): QS ANCHOR RESTORED -- ROOT CAUSE of the QS regression
  // (user phone, 8 Des: the QS oval + verse were completely gone).
  // R39's camera pullback moved the QS dwell camera from z -1.0 to
  // z +3.0 (+4.0), but the fade anchor was never moved with it, so at
  // the new dwell the camera sat 4.0 units from the anchor -- beyond
  // the 0.6-3.6 fade-in band -- and the distance fade yielded op = 0,
  // hiding the mirror, the text and the glow (mesh.visible = op >
  // 0.015). The group itself was intact (byte-identical R39->R40)
  // and the served build was R40, so this was a code bug, not a
  // deploy/cache issue. The anchor is now the CURRENT dwell camera
  // pose (-1.1, 0.70, 3.0), as it was in R38 (when the dwell was at
  // z -1.0 and the anchor matched). R39 retuned the couple fade for
  // the same pullback but missed this anchor; the R39/R40
  // verifications measured the QS oval's projected size / colour
  // fractions but never its opacity, so the regression slipped through.
  // rev(r42): anchor follows the new dwell pose (-1.6, 0.70, 0.5) —
  // the R41 lesson (an anchor left at the old dwell hides the QS).
  registerFloatFade([qsMirrorMesh, qsText.mesh, qsGlow], new THREE.Vector3(-1.6, 0.70, 0.5), false, { group: 'qs', timeEnv: [3.3, 4.3, 8.5, 9.5] });

  // Right Wing Conservatory: Limestone Akad Pedestal
  addPlane(m1Group, 'assets/m1_akad_pedestal.webp', 4.30, 7.70, 4.45, -0.55, -11.5, { rotY: -0.32, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  makeTextPlane(m1Group, 1024, 1400, 1.90, 2.60, 4.37, 0.45, -11.33, -0.32, (ctx, w, h) => {
    ctx.textAlign = 'center';
    // rev(r32) item 1: R1 is now a TITLE CARD (user: the Resepsi schedule in
    // Room 2 was just a repetition of the Akad in Room 1). The Akad details
    // are GONE (no 'Janji Suci', no time, no venue, no address on the
    // tablet) — only the D&Z monogram (a separate plane above, espresso on
    // the light limestone for contrast), the names and the date. Layout
    // solved from measured ink boxes (real Cormorant Garamond): names
    // 'Dina & Zulfan' italic 600 at 100px spans 544px of the 565px flat
    // panel (the panel is only x 331-541 of 864, 1.05 world wide); date
    // '14 Agustus 2027' 700 at 60px spans 369px.
    // rev(r58) item 6: the title card, REDESIGNED (user screenshot: the
    // placement read untidy, the spacing too loose, no clear separator).
    // The names CANNOT grow — at 100px they already span 544/565px of
    // the flat panel, so 112px would overflow onto the flutes. Instead:
    // the stack is TIGHTENED (gaps 100/115/145px -> 34/70/39px) and
    // re-centred (ink 396..995, centre 695 vs canvas centre 700); the
    // monogram plane grows slightly (0.85x0.56 -> 0.90x0.59, aspect kept)
    // and drops (y 0.86 -> 0.72) so its ink (396..714) sits 34px above
    // the names instead of 100px; the separator becomes a real
    // ornament — a DOUBLE gold hairline (y 890 + 904, w*0.24..0.76,
    // wider than the old single 0.30..0.70 rule) with a centre diamond
    // — drawn WITHOUT the text shadow so the lines stay crisp; the date
    // grows 60 -> 72px with 4px letter-spacing (443px + ~60px spacing
    // = ~503px, still inside the 565px panel) so it holds its own
    // against the names. Pose, dwell and fade (none — permanent R1
    // architecture) unchanged.
    ctx.shadowColor = 'rgba(255, 248, 230, 0.9)'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#3A2B1E'; ctx.font = 'italic 600 100px "Cormorant Garamond", serif';
    ctx.fillText('Dina & Zulfan', w / 2, 820); // rev(r58) item 6: 802 -> 820 (tighter stack, see note above)
    ctx.shadowBlur = 0; // rev(r58) item 6: the separator stays crisp (no halo wash on thin lines)
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w * 0.24, 890); ctx.lineTo(w * 0.76, 890); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w * 0.24, 904); ctx.lineTo(w * 0.76, 904); ctx.stroke();
    ctx.fillStyle = '#C2A265';
    ctx.beginPath(); ctx.moveTo(w / 2, 897 - 9); ctx.lineTo(w / 2 + 9, 897); ctx.lineTo(w / 2, 897 + 9); ctx.lineTo(w / 2 - 9, 897); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#632C2A'; ctx.font = '700 72px "Cormorant Garamond", serif';
    try { ctx.letterSpacing = '4px'; } catch (_) {} // rev(r58) item 6: letterspaced date (ignored where unsupported)
    ctx.fillText('14 Agustus 2027', w / 2, 995); // rev(r58) item 6: 1062 -> 995, 60px -> 72px
    try { ctx.letterSpacing = '0px'; } catch (_) {}
  });
  // rev(r32) item 1: the D&Z monogram for the title card — ESPRESSO (not
  // gold): the tablet is light limestone (RGB ~239,232,221), so the gold
  // monogram would be unreadable (~2:1) while the espresso reads 10:1.
  // Same pattern as the calendar monogram (separate plane, alphaTest, no
  // depthWrite); 0.90x0.59 keeps the 809x530 aspect (1.53:1). World y 0.72
  // puts its ink at canvas y 396 (rev(r58) item 6: was 0.85x0.56 at y
  // 0.86, ink top 330 — the stack is tighter now, see the note above).
  // No fade registration — the tablet is permanent R1 architecture.
  addPlane(m1Group, 'assets/monogram_dz_espresso.png', 0.90, 0.59, 4.37, 0.72, -11.31, { rotY: -0.32, alphaTest: 0.05, depthWrite: false, renderOrder: 12 });

  // rev(r59) item 8: the Threshold Portal Centerpiece (Couple Standing +
  // Personal Doa Cloud) is DELETED at the user's request — the couple
  // photo (coupleMesh, assets/couple_standing.webp 3.13x4.42 at z -15.55)
  // and its framing glow (coupleHalo, 4.4x5.2 at z -15.72) are gone, with
  // the render-loop fade lines below. The threshold is now just the clean
  // arch vista (R37 wall + R39 bright corridor backdrop + jamb shadow,
  // all kept). The 'Doa & Restu' bubble was already hidden (sec-thresh).
  // NOT deleted: the R2 gallery photos, the finale couple portrait, the
  // end-sheet keepsake — those are intentional content. The texture file
  // assets/couple_standing.webp stays in the repo, unused (like the
  // tapestry texture after r51).
  // rev(r38): R1->R2 PORTAL DRAPES REMOVED. The heavy parting velvet
  // curtains (r2_arch_drape_left/right, z -16.5/-16.9) are replaced by the
  // corridor-vista backdrop below (assets/m1_archway_insert.webp, GPT
  // revised vestibule). The user approved the swap: the view through the
  // arch is now a dim vestibule with tied-back maroon curtains instead of
  // a flat maroon wall, and the transition becomes a dissolve (backdrop
  // fades out as the camera approaches) rather than drapes parting.
  // The drape TEXTURES stay loaded: the FINALE entrance portal (z -52.0)
  // uses the same two files and is untouched.
  const portalVeilTexL = loadTex('assets/r2_arch_drape_left.webp', undefined, undefined, { defer: true, prio: 20 }); // rev(p0-ws2): used only at the finale portal (z -52), not at the R1 arch. rev(p0-ws2-fix): prio 64 -> 20 — the portal is visible from the R2 corridor (Kasih dwell), so it loads in the first deferred wave, not last; the 11 Dec right-drape incident was a failed last-wave load with no retry
  const portalVeilTexR = loadTex('assets/r2_arch_drape_right.webp', undefined, undefined, { defer: true, prio: 20 }); // rev(p0-ws2-fix): prio 64 -> 20, see above
  // rev(r38): corridor-vista BACKDROP behind the R1 arch. Plane 4.97 x 15.0
  // (rev(r39): regenerated BRIGHT vestibule, image aspect 500/1510 =
  // 0.331 — the old 6.06-wide plane matched the dark R38 image at 0.404;
  // resized so the new image is not distorted) centred on the arch
  // opening (R37 measured: x -1.97..1.89, y -6.83..5.05, centre
  // (-0.04, -0.89)), z -17.0 — 1.8 behind the wall (z -15.2), behind the
  // static m2 portal curtain (z -16.1, transparent centre, so it does not
  // block the vista). Sized with margin so the opening is covered from
  // every R1 camera (see verify_r38.py coverage check). fog:false (the
  // R1 fog would wash the dim vestibule to pale cream from the door,
  // same reason as the old portal drapes, rev(r12)). renderOrder 2 —
  // drawn before the wall (3), so the wall's opaque plaster occludes it
  // everywhere except through the transparent arch. Starts invisible:
  // it only appears once the texture has actually loaded (see
  // archInsertLoaded below) — if assets/m1_archway_insert.webp is not
  // uploaded yet, the arch simply shows the dark R2 entrance (the static
  // m2 portal curtain + maroon walls), exactly as before, and nothing
  // renders black or breaks.
  let archInsertLoaded = false;
  const archInsertTex = loadTex('assets/m1_archway_insert.webp',
    () => { archInsertLoaded = true; },
    () => { archInsertLoaded = false; });
  const archInsertMat = new THREE.MeshBasicMaterial({ map: archInsertTex, color: 0xFFFFFF, transparent: true, opacity: 1.0, side: THREE.FrontSide, depthWrite: true, fog: false });
  const archInsertMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.97, 15.0), archInsertMat);
  archInsertMesh.position.set(-0.04, -0.89, -17.0);
  archInsertMesh.renderOrder = 2;
  archInsertMesh.visible = false;
  m1Group.add(archInsertMesh);

  // rev(r39): ARCH JAMB SHADOW — a soft dark rim just inside the arch
  // opening so the bright vestibule blends into the bright R1 plaster
  // instead of reading as a flat picture pasted behind a hard-edged hole.
  // Plane 4.00 x 12.00 @ (-0.04, -0.89, -15.35): a touch larger than the
  // R37 opening (3.86 x 11.88) so its darkest rim tucks behind the wall;
  // the canvas gradient is a square radial (stretched by the tall plane
  // into an ellipse) — transparent in the middle, dark only at the rim,
  // so the vista stays clear in the centre and the shadow only softens
  // the edge. renderOrder 3 (same as the wall; the renderer draws the
  // further shadow before the closer wall). Rides the same fade + loaded
  // gate as the backdrop, so it never appears without the vista.
  const archJambTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0.00, 'rgba(46,22,16,0)');
    g.addColorStop(0.72, 'rgba(46,22,16,0)');
    g.addColorStop(0.88, 'rgba(46,22,16,0.30)');
    g.addColorStop(1.00, 'rgba(46,22,16,0.50)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const archJambMat = new THREE.MeshBasicMaterial({ map: archJambTex, transparent: true, opacity: 1.0, depthWrite: false, fog: false });
  const archJambMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.00, 12.00), archJambMat);
  archJambMesh.position.set(-0.04, -0.89, -15.35);
  archJambMesh.renderOrder = 3;
  archJambMesh.visible = false;
  m1Group.add(archJambMesh);

  // =========================================================================
  // 5. MOMENT 2: INTIMATE MOODY LUXURY VELVET RECEPTION HALL (z = -15.6 .. -56.0)
  // Compact 12.6m wide × 42m deep — ZERO empty corridors! Styled per kak_dina.zip
  // =========================================================================
  const m2Group = new THREE.Group();
  scene.add(m2Group);

  // Heavy Draped Velvet Entrance Archway Curtain
  // rev(r12): fog:false -- same entrance washout as the parting curtains
  // (the drape's side fabric is the same portal dressing at the same
  // distance); its lace alphaTest/opacity are unchanged.
  // rev(r63) item 4: keep a handle — the curtain fades on camera
  // distance in renderFrame, so it dissolves before the camera passes
  // through it instead of being crossed as a hard plane.
  const m2CurtainMesh = addPlane(m2Group, 'assets/m2_portal_curtains.png', 14.8, 9.6, 0, 0.1, -16.1, {
    side: THREE.DoubleSide, alphaTest: 0, color: 0xDFB89A, opacity: 0.88, renderOrder: 3, fog: false // rev(r64) item 2: alphaTest 0 (was 0.06) — the fade must be a pure alpha blend, not a dithered erosion that reads as a flicker
  });

  // Deep Espresso-Maroon Velvet Draped Side Walls (NO bare drywall!) — rev(r51): the Floral Botanical Tapestry Alcoves are deleted (see below).
  // rev(r48): the wall is now the dark red PANEL with thin gold trim +
  // spotlight from above + dark wood side strips (download__3.jpg — the
  // user's pick, image 4). The panel tile is 736x1307, so repeat 7.69x1
  // keeps it undistorted on the 52x12 walls (tile width 12*736/1307 =
  // 6.76u; 52/6.76 = 7.69). The red was G/B-lifted slightly in
  // r48/process_r48_wall.py so it reads as deep maroon under the mood
  // tint instead of near-black pure red; the gold trim is untouched.
  // Graceful fallback (same pattern as the R40 walnut floor): if the new
  // file is not uploaded yet, the plain maroon texture (already in the
  // repo) is used instead — no black wall. The onError fires async,
  // after the material exists, so the guard is safe.
  const wallMaroonTex = loadTex('assets/m2_wall_maroon.jpg', undefined, undefined, { defer: true, prio: 20, fallback: 0x3A1716 });
  wallMaroonTex.wrapS = THREE.MirroredRepeatWrapping;
  wallMaroonTex.repeat.set(3.5, 1); // rev(r22): 3 -> 3.5 keeps the maroon pattern density on the longer wall
  let m2WallMat;
  const wallGoldPanelTex = loadTex('assets/r2_wall_gold_panel.webp', undefined, () => {
    if (m2WallMat) { m2WallMat.map = wallMaroonTex; m2WallMat.needsUpdate = true; }
  }, { defer: true, prio: 20, fallback: 0x3A1716 });
  wallGoldPanelTex.wrapS = THREE.MirroredRepeatWrapping;
  wallGoldPanelTex.repeat.set(7.69, 1);
  m2WallMat = new THREE.MeshBasicMaterial({ map: wallGoldPanelTex, color: 0x7A4B42 });
  // rev(r22): walls lengthened 44.0 -> 52.0 (centre -37.0 -> -41.0) so the
  // room reaches the finale's new home at z -63 — the corridor the camera
  // journeys through is real architecture now. Near edge stays at z -15.0.
  const m2WallLeft = new THREE.Mesh(new THREE.PlaneGeometry(52.0, 12.0), m2WallMat);
  m2WallLeft.position.set(-6.3, 2.0, -41.0);
  m2WallLeft.rotation.y = Math.PI / 2;
  m2Group.add(m2WallLeft);

  const m2WallRight = new THREE.Mesh(new THREE.PlaneGeometry(52.0, 12.0), m2WallMat);
  m2WallRight.position.set(6.3, 2.0, -41.0);
  m2WallRight.rotation.y = -Math.PI / 2;
  m2Group.add(m2WallRight);

  // rev(r50): ROSE CEILING — the swirling velvet canopy (extracted clean
  // from kak_dina Slide 6) is replaced by the user's dark-maroon
  // rose-patterned velvet (download__1-613cf4fe.jpg). The rose tile is
  // 736x1308 (aspect 0.563), so repeat (2, 4) keeps the roses
  // undistorted on the 14.5x51.6 ceiling (tile 7.25u x 12.9u; tile
  // aspect 0.562 = texture aspect 0.563). The red was G/B-lifted
  // slightly in r50/process_r50.py so it reads as deep maroon under the
  // mood tint instead of near-black pure red (same lift as the R48
  // wall). Graceful fallback (same pattern as the R40 walnut floor):
  // if the new file is not uploaded yet, the swirl canopy (already in
  // the repo) is used instead — no black ceiling. The onError fires
  // async, after the material exists, so the guard is safe.
  const swirlCeilTex = loadTex('assets/m2_swirl_ceiling.webp', undefined, undefined, { defer: true, prio: 20, fallback: 0x2A0F14 });
  swirlCeilTex.wrapS = THREE.MirroredRepeatWrapping;
  swirlCeilTex.wrapT = THREE.MirroredRepeatWrapping;
  swirlCeilTex.repeat.set(1, 3.5); // rev(r22): 3 -> 3.5 keeps the swirl density on the longer ceiling
  let m2CeilMat;
  const roseCeilTex = loadTex('assets/r2_ceiling_rose.webp', undefined, () => {
    if (m2CeilMat) { m2CeilMat.map = swirlCeilTex; m2CeilMat.needsUpdate = true; }
  }, { defer: true, prio: 20, fallback: 0x2A0F14 });
  roseCeilTex.wrapS = THREE.MirroredRepeatWrapping;
  roseCeilTex.wrapT = THREE.MirroredRepeatWrapping;
  roseCeilTex.repeat.set(2, 4);
  m2CeilMat = new THREE.MeshBasicMaterial({ map: roseCeilTex, color: 0x9B8676 });
  // rev(r3): ceiling shortened 45.0 -> 43.6 (centre -37.0 -> -37.7) so it
  // starts at z -15.9, where the M1 ivory canopy ends -- the two ceilings
  // were EXACTLY coplanar (both y=7.2, both facing down) and overlapped
  // over x +-7.25 x z -15.9..-14.5, z-fighting above the threshold. Now
  // edge-to-edge: zero overlap, no gap, no appearance change.
  // rev(r22): ceiling lengthened 43.6 -> 51.6 (centre -37.7 -> -41.7) to
  // cover the longer room; near edge stays at z -15.9 (edge-to-edge with
  // the M1 canopy, no overlap, no gap).
  const m2Ceil = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 51.6), m2CeilMat);
  m2Ceil.rotation.x = Math.PI / 2;
  m2Ceil.position.set(0, 7.2, -41.7);
  m2Group.add(m2Ceil);

  // Dark Walnut Timber Flooring + Warm Golden Spotlight Pools
  // rev(r40): WALNUT FLOOR — the old timber (mean 19,12,6) read as flat
  // black in the dark R2/finale, so the user asked for a floor asset. A
  // dark-walnut image was generated on Canva (mediaId MAHdFJeL99I) but the
  // Canva media CDN refuses downloads from this VM (curl exit 52), so the
  // file is not retrievable here; the texture is procedural instead
  // (r40/make_floor.py, 1024x512, mean 66,44,28 — dark walnut planks,
  // staggered joints, periodic so it tiles cleanly under mirrored
  // repeat). It covers R2 AND the finale (one M2 floor plane spans both).
  // Graceful fallback: if the new file is not uploaded yet, the old timber
  // texture (already in the repo) is used instead — no black floor. The
  // onError fires async, after the material exists, so the guard is safe.
  let m2FloorMat;
  const m2FloorTex = loadTex('assets/m2_floor_walnut.jpg', undefined, () => {
    if (m2FloorMat) { m2FloorMat.map = loadTex('assets/m2_floor_timber.jpg', undefined, undefined, { defer: true, prio: 20, fallback: 0x3A2418 }); m2FloorMat.needsUpdate = true; }
  }, { defer: true, prio: 20, fallback: 0x3A2418 });
  m2FloorTex.wrapS = THREE.MirroredRepeatWrapping;
  m2FloorTex.wrapT = THREE.MirroredRepeatWrapping;
  m2FloorTex.repeat.set(3, 10.14); // rev(r22): 9 -> 10.4 keeps the plank density on the longer floor; rev(r40): 10.4 -> 10.14 keeps it on the shorter floor
  m2FloorMat = new THREE.MeshBasicMaterial({ map: m2FloorTex, color: 0x6F503C });
  // rev(r3): floor shortened 56.0 -> 53.0 (centre -41.5 -> -42.5) so it
  // starts at z -16.0, meeting the M1 floor edge-to-edge -- the two floors
  // overlapped 2.5 in z with only 0.01 separation (y -3.80 vs -3.81),
  // z-fighting at the threshold. No appearance change.
  // rev(r22): floor lengthened 53.0 -> 61.0 (centre -42.5 -> -46.5) to
  // cover the longer room; near edge stays at z -16.0 (edge-to-edge with
  // the M1 floor, no overlap, no z-fighting).
  // rev(r40): floor shortened 61.0 -> 59.5 (centre -46.5 -> -47.25) so its
  // near edge moves to z -17.5, meeting the EXTENDED M1 floor (which now
  // covers the wall-to-backdrop gap) edge-to-edge — same 0.01 separation,
  // no overlap, no z-fighting. The gap strip through the arch is now
  // light stone, not red timber.
  const m2Floor = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 59.5), m2FloorMat);
  m2Floor.rotation.x = -Math.PI / 2;
  m2Floor.position.set(0, -3.81, -47.25);
  m2Group.add(m2Floor);

  // rev(r51): the Alternating Botanical Tapestry Niche Panels (16 flat
  // 3.4x7.6 planes, assets/m2_tapestry_alcove.jpg, flush on both outer
  // walls) are DELETED — the user said on their phone (8 Dec ~08:08) the
  // flat panels on the wall have to go; the wall must be clean, just the
  // R48 gold-trim panel.
  // rev(r56) item 6: ALL R2 florals are DELETED too (user: R2/finale go
  // dark gold, no flowers — R1 keeps its bright florals). The floor
  // botanical clusters (orchid/berry at z -18.5, -25.0, -31.0, -49.0),
  // the espresso tables flanking Schedule/Kasih and the ginkgo sprig
  // beside Kasih are gone — the corridor is now clean dark architecture
  // + gold. The red pendant lamps and the gold chandeliers STAY: they
  // are procedural gold/candle lighting, not floral. The texture files
  // stay in the repo (unused, harmless).

  // ZONE 2A: PHOTO GALLERY WITH RED POPPY PENDANT LAMPS (kak_dina Slide 2 & 6!)
  const m2LampsRedA = addPlane(m2Group, 'assets/lamps-red.png', 2.4, 3.1, -1.5, 4.1, -21.2, { rotY: 0.12, alphaTest: 0.12, renderOrder: 7, defer: true, prio: 20 });
  const m2LampsRedB = addPlane(m2Group, 'assets/lamps-red.png', 2.5, 3.2, 1.7, 4.0, -26.8, { rotY: -0.14, alphaTest: 0.12, renderOrder: 7, defer: true, prio: 20 });

  // Antique Silver Frame Texture (Slide 4 & Slide 8 kak_dina aesthetic)
  // rev(r34) item 7: gallery frames were LIGHT silver (#E8E0D4/#C4B5A0,
  // mean luminance ~0.62) — bright rectangles floating in the dark M2
  // room, reading out of place. Now DARK antique bronze (mean ~0.05)
  // with a thin gold edge: the frame recedes into the dark room and the
  // PHOTO stays the bright element. Palette stays maroon/gold.
  const silverFrameTex = makeCanvasTex(640, 780, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#4A3E2E');
    gr.addColorStop(0.5, '#2E251A');
    gr.addColorStop(1, '#3D3226');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.roundRect(8, 8, w - 16, h - 16, 18); ctx.fill();
    ctx.strokeStyle = '#C2A265'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#1A1210';
    ctx.fillRect(42, 42, w - 84, h - 84);
    ctx.strokeStyle = '#8A744E'; ctx.lineWidth = 6;
    ctx.strokeRect(46, 46, w - 92, h - 92);
  });

  // rev(r48): gallery frames = the gold baroque frame (user pick, image 1).
  // rev(r49): the frame is the cleaned GPT cutout (gallery_frame_gold.webp,
  // RGBA 1122x1402, aspect 0.800 — matches the 2.52x3.14 plane, no
  // stretch). Its transparent opening measures 728x1025px = 1.635x2.296
  // world (aspect 0.712) — NARROWER than the R48 428x584 frame's opening,
  // because the GPT frame's ornate border is thicker.
  // rev(r51): the photo is CROPPED (r51: 40px L/R + 50px T/B off the
  // 800x1000 assets -> 720x900, aspect 0.800 kept) to remove the baked-in
  // cream mat + gold lines, and SHRUNK to 1.585x1.981 so it fits INSIDE
  // the 1.635x2.296 opening (width-limited, 0.025 side margin) — the
  // user said on their phone (8 Dec ~08:08) the photo's white frame
  // must go and the gold frame must be fully visible, not overlapped.
  // A dark #1A1210 mat (1.62x2.28, just inside the opening) sits behind
  // the photo so the top/bottom gaps read as a deliberate mat, not a
  // hole to the corridor. Upgrade-on-success: the frames start on the
  // dark-bronze canvas texture and swap to gold once the file loads;
  // until it is uploaded the gallery is exactly R34 (no black quad, no
  // missing frames). The onLoad fires async, after the meshes below exist.
  const galleryFrameMeshes = [];
  const goldFrameTex = loadTex('assets/gallery_frame_gold.webp', () => {
    for (const m of galleryFrameMeshes) { m.material.map = goldFrameTex; m.material.needsUpdate = true; }
  }, { defer: true, prio: 40 });

  // rev(r58) item 3: DARK HERITAGE GALLERY — the walls are re-laid as ONE
  // SYMMETRIC FRIEZE (the R57 per-bay placement read as ad-hoc/messy on
  // the phone). Design, from the projector (r58/project_r58.py + eval
  // scripts, 390x844, FOV 54) and the R57 optics notes:
  //   * The R2 side walls are at x +/-6.25 (52.0x12.0, centre y 2.0,
  //     z -41.0); the frames hang freestanding at x +/-3.55, 2.75 in
  //     front of the wall. In portrait each dwell camera sees ONLY its
  //     own side wall, and the frame occludes the wall behind it up to
  //     a sightline that rises with distance — so a wall ornament in
  //     a bay is visible ONLY high on the wall, in the band y 3.5-5.0.
  //     Anything at eye level is 100% occluded by the frame (the
  //     projector's occlusion probe: a gap sconce at y 1.6 is occluded
  //     by its frame; at y 3.9 it is visible). The entry bay
  //     (z -18..-20) is never in frame at any dwell.
  //   * A dwell sees the wall segment ONE BAY past its own frame
  //     (gal1 -> z -24, gal2 -> z -27, gal3 -> z -30, gal4 -> z -33),
  //     so the frieze must be translation-invariant along z: the SAME
  //     motif at the SAME relative position in every bay, IDENTICAL
  //     on the left and right walls. Any per-bay variety is invisible
  //     as a pattern (one dwell at a time) and reads as mess again.
  //   * THE FRIEZE (both walls, identical) — rev(r60) item 3: FOUR motifs,
  //     each with its own ROLE, with a soft drop shadow only (rev(r61)
  //     item 5a — the mount box is gone). The R59
  //     single-motif frieze (picture light x10) failed on the user's phone:
  //     2.9-wide lights on a 3.0 pitch = 0.1 gaps, so the wall read as ONE
  //     flat gold bar pasted on — identical, monotonous, cramped, ending
  //     at z -33 short of the deep end ("norak, bukan premium"). The R58
  //     palindrome failed the other way (a different object at every dwell,
  //     no rhythm). R60 splits the difference with ROLES: the picture
  //     light above each gallery frame's z (its real job — gallery
  //     lighting); the sconce BETWEEN the lights (wall lamp); the
  //     rococo crest ONCE per wall above the Schedule/Kasih wing (the
  //     focal terminal); the panel corner as the PORTAL end-cap at
  //     z -51.14 (its natural L shape, framing the wall/portal
  //     junction); two more sconces mark the deep transit, one per
  //     wall panel (see the layout below). The
  //     roles repeat predictably along the wall, so the composition reads
  //     as intentional architecture from every dwell — and every dwell
  //     sees a VARIED pair (light + sconce, then the crest as the
  //     destination), not a repeated stamp.
  //   * FAKE DEPTH (no Three.js lights exist): rev(r61) item 5a — the
  //     R60 bronze MOUNT plate is DELETED (on the user's phone it read
  //     as an opaque dark-BOX background behind every ornament, 'kayak
  //     ada backgroundnya bentuk kotak, ga transparan'). Depth now comes
  //     ONLY from a soft radial drop shadow (transparent, fades to
  //     nothing, no fill, no edge), 1.30x the motif, offset down + deep
  //     so it peeks out below the ornament. Sconces also get a soft
  //     additive glow (a lamp must glow; the baked-in candle glow alone
  //     was not
  //     enough at the dwell angle). Verified from the real tour cameras,
  //     not from the front (see verify_r60.py).
  //   * REACH + BREATHING ROOM (rev(r61) item 5c): lights shrink 2.9 ->
  //     2.0 wide (real gaps between bays); the composition now runs to
  //     z -51.14 (corner at the portal), past the calendar (z -37.3) and
  //     down the whole transit corridor — the R60 line stopped at -36.4,
  //     short of the deepest room ('belum nyampe ruangan terdalamnya,
  //     baru sampe kalender doang'). The deep motifs sit on the side
  //     walls (x +-6.25), clear of the Schedule/Kasih frames (z -37.3,
  //     centre-corridor). At the savedate dwell (t44) the crest sits at
  //     the frame edges: no leak into the calendar (checked at t48 like
  //     rev(r59)); the deep sconces are out of the wing dwells' FOV.
  //   * CORNER orientation: the L's elbow is at the texture's top-right.
  //     Left wall (rotY +PI/2): texture-right is world -z (deep), so the
  //     elbow frames the top-DEEP corner. Right wall: the same rotY +PI/2
  //     with DoubleSide (the normal points into the wall) gives the same
  //     elbow on that side.
  //   * PERMANENT (no fade — wall architecture, as before). The finale
  //     sconce pair + crest below are untouched (their own wall).
  //   * PERMANENT (item 3a): NONE of these meshes is registered in any
  //     floatFade — they are wall architecture, like the R2 walls
  //     themselves (which also never fade). They do not fade in/out
  //     with the photos; they are simply there from the moment the
  //     camera enters R2 until the finale. In R1 they cannot leak: the
  //     arch vista backdrop (opaque, z -17) covers the opening until
  //     the camera passes the arch, exactly as it already hides the R2
  //     walls. The finale sconces + crest likewise ride the finale WALL
  //     fade ([62.5, 64.5], with the curtain + backdrop), not the card
  //     fade — at the finale only the photo/couple fades in.
  //   * Textures: the photorealistic GPT ornaments (user-approved 8 Dec
  //     ~14:54), optimised in r55/ (2048 PNG -> cropped alpha bbox
  //     +12px, long side 1024, WebP q92; 4 files 6.90MB -> 0.46MB).
  //     Plane aspect == image aspect (light 3.141, sconce 1.102, crest
  //     3.057, corner 0.965) — no UV crop. Picture light source is the
  //     CORRECT v2 PNG (mount/bar offset 0.0px). Graceful fallback
  //     (R49 pattern): blank transparent first, real texture on load.
  const ornBlankTex = makeCanvasTex(2, 2, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); });
  // rev(r69): the R2 wall ornaments are now TWO motifs only — sconce +
  // corner (see the rev(r69) note below). The picture light + rococo
  // crest loaders are DELETED; the finale loads its own sconce/crest
  // copies below — THREE.Cache makes the second load instant, as the
  // R58 wall+finale double-load already proved. Blank-transparent
  // first, real texture on load (R49 pattern). NO fade registration
  // (permanent wall architecture — see the note above).
  const ornSconceMeshesR2 = [], ornCornerMeshesR2 = [];
  const ornSconceTexR2 = loadTex('assets/r2_orn_sconce.webp', () => {
    for (const m of ornSconceMeshesR2) { m.material.map = ornSconceTexR2; m.material.needsUpdate = true; }
  }, { defer: true, prio: 20 });
  const ornCornerTexR2 = loadTex('assets/r2_orn_panel_corner.webp', () => {
    for (const m of ornCornerMeshesR2) { m.material.map = ornCornerTexR2; m.material.needsUpdate = true; }
  }, { defer: true, prio: 20 });
  // rev(r61) item 5a: the solid bronze backplate is DELETED — it was the
  // opaque box the user saw. This canvas is now ONLY a soft radial drop
  // shadow (no ctx.filter, so it works in every browser): a dark blob
  // fading to transparent at the edges, no hard edge, no fill. The
  // shadow plane (1.30x, offset down + deep) peeks out below the
  // ornament; the ornament itself is a bare transparent cutout on the
  // wall — that is the whole depth cue.
  const ornShadowTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const sg = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.05, w * 0.5, h * 0.5, w * 0.48);
    sg.addColorStop(0, 'rgba(8, 2, 2, 0.72)'); // rev(r64) item 1: was 0.50 — stronger cast shadow for the 3D pop
    sg.addColorStop(1, 'rgba(8, 2, 2, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
  });
  // rev(r69): sconce-only shadow — stronger cast (alpha 0.85, was 0.72)
  // so the single enlarged sconce pops further off the wall. Corners
  // keep the 0.72 shadow (their pop is unchanged from rev(r64)).
  const ornShadowTexSconce = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const sg = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.05, w * 0.5, h * 0.5, w * 0.48);
    sg.addColorStop(0, 'rgba(8, 2, 2, 0.85)');
    sg.addColorStop(1, 'rgba(8, 2, 2, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
  });
  // rev(r69): "CORNER + LILIN" — simplification from the user verdict on
  // the phone (9 Des ~13:11, paused 'JEDA', beat 'Surat Jl. Opak'):
  // 'lilinnya cukup di tengah tiap segmen tembok aja, sedikit diperbesar
  // dan dibuat lebih pop out biar makin 3D; headlight (picture light)
  // dihapus semua; crown (crest) juga; cukup corner L sama lilin biar
  // nggak norak; sisanya udah bagus'. So ALL picture lights (8) and ALL
  // crests (8) are DELETED from the R2 WALL ornaments — the finale's own
  // sconces + crest load their own copies below and are NOT touched.
  // The A/B/C panel-type system from rev(r68) is GONE — every panel now
  // has the SAME composition:
  //   4x L-corner (tall frame kept from rev(r67): 6.80 x 10.55u,
  //      y -3.525..+7.025, u +/-2.70, y 6.30 / -2.80, elbows to the
  //      panel centre) +
  //   1x sconce at the panel CENTRE (u 0, y 1.78 = frame midpoint, the
  //      rev(r68) type-A single-pair height), ENLARGED 1.10x1.00 ->
  //      1.35x1.22 (~1.23x) with a STRONGER pop (shadow 1.6x / alpha
  //      0.85, offset down 0.22 + deep 0.14; glow 0.55 / 2.5x;
  //      thickness edge 0.06 + 0.06 — see the builder below).
  // Total 5/panel x 6 x 2 walls = 60 ornaments (48 corners + 12
  // sconces, was 88). Gap sconce<->corner >= 0.8u (sconce dead centre,
  // corners at the frame ends — geometrically safe). Panel centres
  // (unchanged): -17.34, -24.10, -30.86, -37.62, -44.38, -51.14.
  // Panels -57.90/-64.66 stay bare (finale). The gallery frames STAY
  // floating (x +/-3.55) — this design does NOT move the gallery onto
  // the wall (that idea is parked for a separate exploration). The
  // frame is wall architecture; the photos drift through it as the
  // camera moves.
  const PANEL_Z = [-17.34, -24.10, -30.86, -37.62, -44.38, -51.14];
  const WALL_ORNAMENTS = [];
  for (const side of [-1, 1]) {
    const x = side * 6.25;
    const rotY = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    for (let pi = 0; pi < PANEL_Z.length; pi++) {
      const zc = PANEL_Z[pi];
      // rev(r69): ONE sconce, panel centre (u 0, y 1.78 = frame
      // midpoint), ENLARGED 1.35 x 1.22 (was 1.10 x 1.00). No light,
      // no crest — corner + lilin only, per the user verdict.
      WALL_ORNAMENTS.push({ tex: 'sconce', w: 1.35, h: 1.22, x, y: 1.78, z: zc, rotY, side: THREE.FrontSide, glow: true });
      // Four L-corners: top pair (y 6.30, near the ceiling) + bottom pair
      // (y -2.80, near the floor). Elbow at the panel's outer corner,
      // arms inward — flipX/flipY rules unchanged from rev(r66).
      for (const [cu, cy, isBottom] of [[-2.70, 6.30, false], [2.70, 6.30, false], [-2.70, -2.80, true], [2.70, -2.80, true]]) {
        WALL_ORNAMENTS.push({ tex: 'corner', w: 1.40, h: 1.45, x, y: cy, z: zc + cu, rotY, side: THREE.FrontSide, flipX: (cu > 0) !== (side > 0), flipY: isBottom });
      }
    }
  }
  const wallOrnMeshes = WALL_ORNAMENTS.map(o => {
    // rev(r61) item 5a: NO mount box anymore — the shadow plane below is
    // the only thing behind the ornament (transparent, no fill, no edge).
    // rev(r64) item 1: the shadow is STRONGER (1.45x, alpha 0.72, offset
    // down 0.16 + deep 0.10) and each ornament gets a thin dark-gold
    // THICKNESS EDGE (same cutout shape, offset down 0.04 + deep 0.04,
    // renderOrder 5) — the edge is the ornament's own silhouette, not a
    // backplate, so it reads as bevel/thickness, never as a box.
    // rev(r69): the SCONCE pops harder (it is the only motif left besides
    // the corners, and the user asked it to read more 3D): shadow 1.6x,
    // alpha 0.85 (own texture, ornShadowTexSconce), offset down 0.22 +
    // deep 0.14; glow 0.55 / 2.5x; thickness edge 0.06 + 0.06. Corners
    // keep the rev(r64) values (1.45x / 0.72 / 0.16 + 0.10 / edge 0.04).
    // Still no backplate — the pop stays silhouette-based.
    // alphaTest 0: the soft shadow must blend, not cut at a threshold.
    const isSconce = o.tex === 'sconce';
    const mountX = o.x + Math.sign(o.x) * 0.02;
    addPlane(m2Group, isSconce ? ornShadowTexSconce : ornShadowTex, o.w * (isSconce ? 1.6 : 1.45), o.h * (isSconce ? 1.6 : 1.45), mountX, o.y - (isSconce ? 0.22 : 0.16), o.z - (isSconce ? 0.14 : 0.10), { rotY: o.rotY, side: o.side, transparent: true, alphaTest: 0, depthWrite: false, renderOrder: 4 });
    // Sconce glow: soft additive halo behind the sconce face (a lamp must glow).
    if (o.glow) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(o.w * 2.5, o.w * 2.5), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.position.set(o.x, o.y, o.z); g.rotation.y = o.rotY; g.renderOrder = 5; m2Group.add(g);
    }
    // Thickness edge: the ornament's own cutout, dark bronze, offset a
    // hair down + deep so it peeks out as a bevel. Same texture as the
    // motif (blank first, real on load — it is pushed into the same
    // per-type array, so the existing loadTex callback fills it too).
    const edgeX = o.x + Math.sign(o.x) * 0.01;
    const edgeOff = isSconce ? 0.06 : 0.04;
    const edge = addPlane(m2Group, ornBlankTex, o.w * 1.01, o.h * 1.01, edgeX, o.y - edgeOff, o.z - edgeOff, { rotY: o.rotY, side: o.side, flipX: !!o.flipX, flipY: !!o.flipY, alphaTest: 0.10, depthWrite: true, renderOrder: 5, color: 0x1A0F08 });
    // The ornament itself (renderOrder 6, blank first, real texture on load).
    const m = addPlane(m2Group, ornBlankTex, o.w, o.h, o.x, o.y, o.z, { rotY: o.rotY, side: o.side, flipX: !!o.flipX, flipY: !!o.flipY, alphaTest: 0.10, depthWrite: true, renderOrder: 6 });
    if (isSconce) { ornSconceMeshesR2.push(m); ornSconceMeshesR2.push(edge); }
    else { ornCornerMeshesR2.push(m); ornCornerMeshesR2.push(edge); }
    return m;
  });

  const GALLERY_FRAMES = [
    { x: -3.55, z: -21.0, rotY:  0.38, photo: 'assets/crop-gallery-1-800x1000.webp', cam: [-0.28, 0.2, -16.0] },
    { x:  3.55, z: -24.0, rotY: -0.38, photo: 'assets/crop-gallery-2-800x1000.webp', cam: [0.28, 0.2, -19.0] },
    { x: -3.55, z: -27.0, rotY:  0.38, photo: 'assets/crop-gallery-3-800x1000.webp', cam: [-0.28, 0.2, -22.0] },
    { x:  3.55, z: -30.0, rotY: -0.38, photo: 'assets/crop-gallery-4-800x1000.webp', cam: [0.28, 0.2, -25.0] }
  ];
  // rev(r3): each gallery mirror (frame + PHOTO + shadow) rides the distance
  // fade, anchored on its own dwell camera pose (gf.cam). It fades in on its
  // own approach and out as the camera moves on -- seen in frame, instead of
  // the old time windows, which each finished ~1s BEFORE the camera arrived
  // at that mirror's station (browser checks were fooled: the camera passing
  // mirrors in sequence looks identical with or without fades).
  // rev(r11): dwell time envelopes (see registerFloatFade) -- in
  // [arr-0.3, arr+0.7], out [leave-0.7, leave+0.3] per mirror.
  // rev(r12): gallery only -- fade-in 0.5s [arr-0.3, arr+0.2], fade-out
  // 0.6s [leave, leave+0.6], so each photo holds full opacity ~1.7-2.1s
  // instead of 0.4-0.8s (the phone read each photo as a fleeting flash).
  // The distance fade-out band is widened per-gallery (distOutFar 2.2)
  // so it does not choke the slower time-envelope dissolve.
  const GAL_ENVS = [[20.0, 20.5, 25.3, 25.9], [26.4, 26.9, 30.5, 31.1], [31.4, 31.9, 35.5, 36.1], [36.4, 36.9, 40.5, 41.1]]; // rev(r59) items 6+7: all -4.1 (dwell durations unchanged) // rev(r34): dwells +2.0s/photo (full opacity 4.0/3.6/3.6/3.6s) // rev(r65) item 1: gal1 fades in [20.0, 20.5] (was [20.8, 21.3]) — the first frame is already there as the camera enters R2 (the entry read as an empty dark corridor with nothing rendered yet); the distance fade still modulates it (~26% at t 20.0, 100% at t 20.5), so it appears gradually during the entry turn, not as a pop. Fade-out [25.3, 25.9] unchanged. Gal2-4 unchanged.
  // rev(r51): dark mat behind each photo (see the rev(r51) note above).
  const matTex = makeCanvasTex(8, 8, (ctx, w, h) => { ctx.fillStyle = '#1A1210'; ctx.fillRect(0, 0, w, h); });
  GALLERY_FRAMES.forEach((gf, i) => {
    const frameMesh = addPlane(m2Group, silverFrameTex, 2.52, 3.14, gf.x, 0.35, gf.z - 0.04, { rotY: gf.rotY, alphaTest: 0.10, depthWrite: true, renderOrder: 4 });
    galleryFrameMeshes.push(frameMesh); // rev(r48): gold-frame swap target
    // rev(r58) item 3: the wall frieze is NOT in this fade — the
    // ornaments are permanent wall architecture (they never fade with
    // the photo). Only the frame + mat + photo + shadow ride the
    // gallery fade now.
    registerFloatFade([
      frameMesh,
      addPlane(m2Group, matTex, 1.62, 2.28, gf.x, 0.35, gf.z - 0.02, { rotY: gf.rotY, transparent: false, renderOrder: 4 }),
      addPlane(m2Group, gf.photo, 1.585, 1.981, gf.x, 0.35, gf.z, { rotY: gf.rotY, alphaTest: 0.10, depthWrite: true, renderOrder: 5, defer: true, prio: 40 }),
      addContactShadow(m2Group, gf.x, gf.z, 1.35, 0.8, -3.79)
    ], new THREE.Vector3(...gf.cam), true, { group: 'gal' + (i + 1), timeEnv: GAL_ENVS[i], distOutFar: 2.2 });
  });

  // ZONE 2B: CEREMONIAL PAVILION — OPAQUE SAVE THE DATE MONOLITH + RESEPSI SATIN TABLE + TANDA KASIH MANDIRI
  // Round-2: the backdrop pillar behind the calendar is GONE — the calendar is
  // now fully transparent against the dark room/fog. A subtle text shadow in
  // the calendar draw function (below) keeps the white/gold glyphs readable.
  // rev(r20b): plane 1.24x1.18 -> 1.24x0.81 — the polished gold DZ image is
  // 809x530 (1.53:1 wide), so the old near-square plane would squash it.
  // y 2.38 -> 2.30 keeps its bottom just above the calendar top.
  const calMonogram = addPlane(m2Group, 'assets/monogram_dz_gold.png', 1.24, 0.81, 0.0, 2.30, -35.80, { alphaTest: 0.05, depthWrite: false, renderOrder: 12, defer: true, prio: 57 });
  let calAnimPhase = 0;
  const calendarMirrorCue = solidifyCard(makeTextPlane(m2Group, 1280, 1460, 3.32, 3.78, 0.0, -0.02, -35.90, 0, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    // Round-2: no backdrop behind the calendar anymore — a subtle text shadow
    // keeps the white/gold glyphs readable against the dark fog.
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 12;
    const kicker = fpx(w, 'kicker'), script = fpx(w, 'script'), data = fpx(w, 'data');
    // Countdown unit labels: local 40px exception (TYPE kicker 44px clipped
    // at 3x zoom — see fix(calendar)); baseline stays 1040 for clearance.
    const cdLabel = 40;
    ctx.fillStyle = '#EAD9A0'; ctx.font = '700 ' + kicker + 'px "Cormorant Garamond", serif';
    ctx.fillText('S A V E  T H E  D A T E', w / 2, 105);
    ctx.fillStyle = '#FAF6EE'; ctx.font = '400 ' + script + 'px "Alex Brush", cursive';
    ctx.fillText('August 2027', w / 2, 225);

    const cols = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const gx = 92, gw = w - 184, cellW = gw / 7;
    ctx.font = '700 ' + kicker + 'px "Cormorant Garamond", serif'; ctx.fillStyle = '#C2A265';
    cols.forEach((d, idx) => ctx.fillText(d, gx + cellW * (idx + 0.5), 315));
    ctx.strokeStyle = 'rgba(234,217,160,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(gx, 342); ctx.lineTo(w - gx, 342); ctx.stroke();

    const pulse = 0.5 + 0.5 * Math.sin(calAnimPhase * 3.0);
    const focus14 = smoothstep(35.2, 36.6, simTime) * (1 - smoothstep(47.5, 49.2, simTime));
    const popScale = 1.0 + focus14 * (0.14 + 0.06 * pulse);
    const days = [
      [1,2,3,4,5,6,7],[8,9,10,11,12,13,14],[15,16,17,18,19,20,21],[22,23,24,25,26,27,28],[29,30,31,'','','','']
    ];
    days.forEach((row, rIdx) => {
      const cy = 415 + rIdx * 92;
      row.forEach((num, cIdx) => {
        if (!num) return;
        const cx = gx + cellW * (cIdx + 0.5);
        if (num === 14) {
          ctx.save(); ctx.translate(cx, cy - 12); ctx.scale(popScale, popScale);
          // rev(r4): the 2px ring was too thin to read from the camera --
          // on the 1280-wide canvas mapped to a 3.32-unit plane, 2px is
          // ~0.6 screen px. Thicker gold ring (4px) PLUS a soft gold glow
          // behind the 14 so the highlight is unmistakable. Still no disc.
          const glow14 = ctx.createRadialGradient(0, 0, 0, 0, 0, 78);
          glow14.addColorStop(0.0, 'rgba(233, 201, 123, 0.32)');
          glow14.addColorStop(0.55, 'rgba(233, 201, 123, 0.14)');
          glow14.addColorStop(1.0, 'rgba(233, 201, 123, 0)');
          ctx.fillStyle = glow14;
          ctx.beginPath(); ctx.arc(0, 0, 78, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#E9C97B'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#FAF6EE'; ctx.font = '700 58px "Cormorant Garamond", serif';
          ctx.fillText('14', 0, 18); ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(245, 242, 232, 0.90)'; ctx.font = '600 48px "Cormorant Garamond", serif';
          ctx.fillText(String(num), cx, cy + 2);
        }
      });
    });

    const diff = Math.max(0, WEDDING_TARGET_MS - Date.now());
    const vals = [
      { n: Math.floor(diff / 86400000), l: 'HARI' },
      { n: Math.floor((diff % 86400000) / 3600000), l: 'JAM' },
      { n: Math.floor((diff % 3600000) / 60000), l: 'MENIT' },
      { n: Math.floor((diff % 60000) / 1000), l: 'DETIK' }
    ];
    ctx.strokeStyle = 'rgba(234,217,160,0.45)';
    ctx.beginPath(); ctx.moveTo(gx, 885); ctx.lineTo(w - gx, 885); ctx.stroke();
    vals.forEach((v, idx) => {
      const vx = gx + (gw / 4) * (idx + 0.5);
      ctx.fillStyle = '#FAF6EE'; ctx.font = '700 ' + data + 'px "Cormorant Garamond", serif';
      ctx.fillText(String(v.n).padStart(2, '0'), vx, 990);
      ctx.fillStyle = '#EAD9A0'; ctx.font = '700 ' + cdLabel + 'px "Cormorant Garamond", serif';
      ctx.fillText(v.l, vx, 1040);
    });
    ctx.fillStyle = '#F3EDE0'; ctx.font = '700 ' + kicker + 'px "Cormorant Garamond", serif';
    ctx.fillText('SABTU, 14 AGUSTUS 2027 · SURABAYA', w / 2, 1170);
  }), 6, 0.10); // alphaTest 0.10 (was 0.35): keep antialiased glyph edges
  // rev(r3): calendar + monogram ride the distance fade (anchor: the
  // savedate dwell camera pose).
  // rev(r10): fade-out LATCH (latchAfter 44.0) -- the Resepsi -> Kasih
  // camera path dips to ~1.48 from this anchor (t ~46.6), which flips
  // the direction flag to the wide fade-IN band and pops the calendar
  // back to ~59% opacity mid-transition (a glitch the user saw). The
  // calendar's own fade-out completes by t ~42 (dist 1.88, out-band),
  // so latching at 44.0 is invisible and the calendar can never
  // reappear afterwards. Its normal appearance at its own station
  // (t 37-41) is untouched; the glow rides the same latched value.
  registerFloatFade([calendarMirrorCue.mesh, calMonogram], new THREE.Vector3(0.0, 0.15, -30.0), true, { group: 'cal', latchAfter: 49.9, timeEnv: [41.8, 42.8, 45.8, 46.8] }); // rev(r34): +8.0
  // rev(r55): NO CREST above the calendar (deliberate). The rococo
  // crest (r2_orn_rococo_crest.webp, optimised in r55/) is NOT placed
  // above the calendar monogram: at the savedate dwell the portrait
  // frame tops out at ~27deg elevation, so a crest big enough to read
  // as a crown (1.8 at y 3.08, then 1.6 at y 3.15) has its lower part
  // hidden behind the closer DZ monogram and its central hanging motif
  // tangles with the D and Z — two renders both read as one jumbled
  // gold mass, not a crown. A crest small enough to clear the monogram
  // (1.2 at y 3.25) would be narrower than the monogram and squeezed
  // against the frame edge. rev(r56) item 6 places the crest at the
  // FINALE instead (centred above the couple card, see the finale
  // section). rev(r58) item 3 places crests on BOTH gallery walls as
  // part of the symmetric wall frieze (palindrome crest/light/sconce/
  // light/crest, y 3.9, permanent — no fade); the calendar prohibition
  // above still stands.

  // Right Ceremonial Wing (x = +3.5, z = -37.2, rotY = -0.34): Opaque Cream Resepsi Stationery Plaque
  // rev(r56) item 6: the espresso tables (both wings, z -37.8) are
  // DELETED with the other R2 florals — floral table arrangements, and
  // the wings now read clean with just the two plaques.
  // rev(r32) item 2: R2 carries the FULL schedule in the SAME ornate silver
  // baroque frame as Tanda Kasih — but with a TRANSPARENT interior (user:
  // cleaner, more immersive). The frame is a NEW image,
  // assets/mandiri_frame_clear.webp (the light champagne panel cut out of
  // mandiri_plaque_smoked.webp — region-grown on the smooth panel, edge
  // smoothed, scrollwork intact; Kasih keeps the panel version), so the
  // gold/cream text floats on the dark maroon far wall (11-17:1 contrast,
  // no scrim needed — the ground behind the text is the plain dark wall).
  // The schedule is re-stacked vertically for the portrait frame (the old
  // plaque was 2.24x1.88 landscape — this is a re-layout, not a stretch):
  // kicker, script 'Resepsi', two time lines, venue, 3-line address.
  // Baselines solved from measured ink boxes (real Cormorant/Alex Brush):
  // kicker 287, script 435, rule 510, akad 591, resepsi 676, rule 734,
  // venue 810, address first 898 (LH 63); block ink 262..1038 centred on
  // the canvas centre 650 with even gaps. Script is 150px (not the TYPE
  // 121px) for presence in the tall frame. Text plane x 3.19 (not 3.25):
  // the plane sits 0.2 in front of the frame and the dwell camera is to
  // its left, so parallax shifts it right on screen; 3.19 lands its
  // projected centre on the frame's (verified by render). Frame, text and
  // button all ride the 'res' fade.
  const resepsiFrameMesh = addPlane(m2Group, 'assets/mandiri_frame_clear.webp', 2.58, 4.59, 3.25, -0.05, -37.3, { rotY: -0.34, alphaTest: 0.14, depthWrite: true, renderOrder: 4, defer: true, prio: 57 }); // rev(r34) item 8: 3.04x5.40 -> 2.58x4.59 (0.85x, about the frame centre)
  const resepsiPlaque = solidifyCard(makeTextPlane(m2Group, 1024, 1300, 2.00, 2.53, 3.20, 0.45, -37.13, -0.34, (ctx, w, h) => { // rev(r34) item 8: 2.35x2.98 -> 2.00x2.53 (0.85x about the frame centre)
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E9C97B'; ctx.font = '700 38px "Cormorant Garamond", serif';
    ctx.fillText('W E D D I N G  S C H E D U L E', w / 2, 287);
    ctx.fillStyle = '#FAF6EE'; ctx.font = '400 150px "Alex Brush", cursive';
    ctx.fillText('Resepsi', w / 2, 435);
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w / 2 - 180, 510); ctx.lineTo(w / 2 + 180, 510); ctx.stroke();
    ctx.fillStyle = '#FAF6EE'; ctx.font = '600 47px "Cormorant Garamond", serif';
    ctx.fillText('Akad Nikah · 15.00 – 16.00 WIB', w / 2, 591);
    ctx.fillText('Resepsi · 16.30 – 18.30 WIB', w / 2, 676);
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w / 2 - 180, 734); ctx.lineTo(w / 2 + 180, 734); ctx.stroke();
    ctx.fillStyle = '#E9C97B'; ctx.font = '600 47px "Cormorant Garamond", serif';
    ctx.fillText('O L A  S P A C E', w / 2, 810);
    ctx.fillStyle = '#FAF6EE'; ctx.font = '500 47px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'The GreenLake ClubHouse, Jl. Citra Utama Lidah Kulon 1, Blok C-6, Surabaya 60213', w / 2, 898, w * 0.72, 63);
  }), 7);
  // rev(r31) item 6: FRAMELESS in-tour buttons (user: "salin rekening sama
  // lokasi ini gaperlu make frame ga sih bro? yang kontras dan ada ikon
  // salin dan lokasi aja? biar lebih clean"). No pill background/border:
  // the button is ink on its ground — a drawn line icon + bold Cormorant
  // text + a hairline underline under the text, which
  // carries the tap affordance (no frame). The plane (hit area), position,
  // fade wiring and click handling are UNCHANGED; only the canvas drawing
  // changes. The DOM end-sheet buttons are NOT touched. `icon` is 'copy'
  // (Kasih) or 'pin' (Resepsi). Font is bumped 1.15x (49 -> 56px on the
  // 760-wide canvas) so the row still reads clearly without the pill.
  function drawFramelessButton(ctx, w, h, label, icon, ink = '#2A100F') {
    ctx.clearRect(0, 0, w, h);
    const INK = ink; // dark maroon by default; cream for the Resepsi button,
    // which hangs below its plaque on the dark wall (see its call below)
    const button = Math.round(fpx(w, 'button') * 1.15);
    ctx.fillStyle = INK; ctx.strokeStyle = INK;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '700 ' + button + 'px "Cormorant Garamond", serif';
    const textW = ctx.measureText(label).width;
    const gap = 16, iconW = icon === 'pin' ? 36 : 40;
    const totalW = iconW + gap + textW;
    const x0 = (w - totalW) / 2, cy = h / 2 + 2;
    const ix = x0, tx = x0 + iconW + gap;
    ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (icon === 'copy') {
      // two overlapping pages: front rect + back corner (top/right edges
      // only — the left edge stops at the front rect's top so no stroke
      // crosses the front page).
      ctx.beginPath(); ctx.roundRect(ix, cy - 14, 30, 38, 6); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ix + 10, cy - 14); ctx.lineTo(ix + 10, cy - 24);
      ctx.lineTo(ix + 40, cy - 24); ctx.lineTo(ix + 40, cy + 4);
      ctx.stroke();
    } else {
      // location pin: circle + tip + centre dot.
      ctx.beginPath(); ctx.arc(ix + 18, cy - 13, 15, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ix + 7, cy - 3); ctx.lineTo(ix + 18, cy + 28);
      ctx.lineTo(ix + 29, cy - 3);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(ix + 18, cy - 13, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillText(label, tx, cy);
    // hairline underline under the TEXT only — the tap affordance, no frame.
    ctx.fillRect(tx, cy + 26, textW, 3);
  }

  // rev(r31): button SHRUNK 1.92x0.48 -> 1.536x0.384 (0.80x, aspect 4.0 kept,
  // canvas 760x190 unchanged so the label shrinks proportionally) to match
  // the Kasih "SALIN REKENING" button, which was shrunk by the same 0.80x
  // in r29. x 3.25, y -0.78, z -36.85 unchanged; still fully visible.
  // rev(r32) item 2: button moves INSIDE the new frame (x 3.25 -> 3.12, y
  // -0.78 -> -0.72). x 3.12 is the parallax-corrected centre (the button
  // sits 0.45 in front of the frame and the dwell camera is to its left,
  // so it shifts right on screen; 3.12 lands its projected centre on the
  // frame's, verified by render). y -0.72 puts it just below the address
  // (content bottom -0.35) with a 0.18 gap, inside the frame (bottom -0.91,
  // frame bottom -2.75). Cream ink stays right — its ground is still the
  // dark wall (the frame interior is transparent). Size, label, draw and
  // fade unchanged.
  const btnMaps3D = solidifyCard(makeTextPlane(m2Group, 760, 190, 1.31, 0.33, 3.14, -0.62, -36.92, -0.34, (ctx, w, h) => { // rev(r34) item 8: 1.536x0.384 -> 1.31x0.33 (0.85x about the frame centre)
    // rev(r31) item 6: FRAMELESS — drawn pin icon + text + underline, no
    // pill. The 📍 emoji is replaced by a drawn pin (one consistent
    // line-icon style with the copy icon). Ink is CREAM, not dark: this
    // button hangs BELOW the plaque (plaque bottom -0.32, button top
    // -0.588), so its ground is the dark corridor wall and dark text
    // would be unreadable (verified by render). It cannot move onto the
    // plaque — the address wraps to 3 lines with real Cormorant (bottom
    // 0.021), leaving only a 0.34-tall empty band for a 0.384-tall button.
    // Plane 1.536x0.384 @ -0.78 kept.
    drawFramelessButton(ctx, w, h, 'LIHAT LOKASI', 'pin', '#F3EDE0');
  }), 8);
  // rev(r3): Resepsi plaque + button ride the distance fade (anchor: the
  // resepsi dwell camera pose).
  registerFloatFade([resepsiFrameMesh, resepsiPlaque.mesh, btnMaps3D.mesh], new THREE.Vector3(1.89, 0.18, -32.61), true, { group: 'res', timeEnv: [47.6, 48.6, 51.2, 52.2] }); // rev(r34): +8.0

  // Left Ceremonial Wing (x = -3.5, z = -37.2, rotY = +0.34): Botanical Ivory Gift Backdrop + Mandiri Plaque + Clickable Copy
  // rev(r24): the plaque image is the user's NEW ornate silver frame
  // (assets/mandiri_plaque_smoked.webp, 2160x3840, ratio 0.562 — the old
  // one was 639x1061, ratio 0.602; the user deleted the old file, the
  // station has been 404 since). The new frame is already a transparent
  // cutout (corners alpha 0) with a light champagne panel. Plane aspect
  // follows the new image: 3.25x5.40 -> 3.04x5.40 (height kept, width =
  // 5.40 x 0.5625). The text plane is raised 0.10 -> 0.24 so the ink block
  // sits centred in the new panel (measured flat panel x 380-1785 /
  // y 600-2860 of the image; verified with an overlay render) and the
  // copy button rises with it (-1.25 -> -1.11, same text->button gap).
  // The halo ring narrows to the new aspect (5.6 -> 5.24 wide, height
  // 9.30 kept, still 1.723x the plaque). Text sizes, wording, colours
  // and the r23 dynamic drawWrapped positioning are unchanged.
  // rev(r33): Kasih goes TRANSPARENT like the R2 Schedule (user, phone
  // check: "Jadwal udah ok transparan, tapi Tanda Kasih masih yang awal").
  // The frame image swaps to assets/mandiri_frame_clear.webp — the SAME
  // clear frame R2 uses (light champagne panel cut out, scrollwork and
  // moulding intact; already in the repo, uploaded by the user in r32).
  // The text and button inks flip from DARK to LIGHT below (same
  // gold/cream scheme as R2) because the ground is now the dark maroon
  // far wall instead of the light panel. Size, position, rotY, fade
  // group and layout are UNCHANGED; the halo stays deleted (r31).
  const kasihPlaqueMesh = addPlane(m2Group, 'assets/mandiri_frame_clear.webp', 3.04, 5.40, -3.55, -0.05, -37.3, { rotY: 0.34, alphaTest: 0.14, depthWrite: true, renderOrder: 4, defer: true, prio: 57 });
  // rev(r56) item 6: the ginkgo sprig beside Kasih (-5.35, -35.4) is
  // DELETED with the other R2 botanicals — the Kasih wing is clean now.
  // rev(r3): the flat light-silver inner panel is GONE -- no added background
  // behind the text at all. The plaque image's own baked-in dark smoked oval
  // (spans ~x 0.15-0.85 / y 0.15-0.88 of the image) shows again, so the text
  // goes back to LIGHT, like the Room 1 mirror: gold kicker, cream body,
  // gold BANK MANDIRI, cream account number (still largest/boldest), cream
  // holder name. Every text line sits inside the oval (the text plane spans
  // image x 0.17-0.89 / y 0.16-0.71, and the widest line, the holder name,
  // spans only x 0.31-0.75). Type sizes unchanged.
  // rev(r8): BLACK OUTLINE on every Kasih glyph. The baked-in dark smoked
  // oval is being erased from mandiri_plaque_smoked.webp (delivered as a
  // file for the user to upload -- binaries cannot be pushed), so the plaque
  // face becomes uniformly light silver and the light text needs a dark
  // outline to read on it. Stroke under fill, round joins, width ~10% of
  // the font size. Safe with the OLD image too: on the dark oval the
  // near-black outline blends into the ground and the light fill still
  // reads. Colours, wording, fonts and sizes unchanged.
  // rev(r31): text plane RAISED 0.24 -> 0.54 (and the button -0.84 -> -0.51
  // below). Measured from the Kasih dwell camera the ink was centred in the
  // panel but the layout read bottom-heavy: panel top -> ink top 0.144 of
  // frame height vs button bottom -> bottom ornament only 0.026. Now top
  // 0.092 / middle 0.037 / bottom 0.086 — the ink+button block is centred
  // in the flat panel with even margins. Font sizes and wording unchanged.
  // rev(r56) item 7: Kasih re-laid-out in the SCHEDULE format (the
  // format the user likes): tracked gold kicker, Alex Brush script
  // subject, hairline rules, Schedule-style data rows. Same canvas
  // (1024x1300), plane, position, rotY, frame (mandiri_frame_clear),
  // transparent concept and gold/cream inks as before — only the
  // content layout/typography changes. Baselines mirror the Schedule's
  // (kicker/script/rule/rows/rule/closing line) with the block
  // re-centred on the canvas centre 650: kicker 357, script 505, rule
  // 580, account 670, name 755, rule 815, blessing 900/963; ink
  // 319..975, centre 647. The account number stays the hero datum
  // (84px, between Schedule's 47px rows and the old 96px) so it still
  // scans first; the old 'cashless melalui:' intro is gone (the bank
  // is the subject now) and the blessing line closes the block like
  // the Schedule's venue/address close theirs.
  const kasihText = solidifyCard(makeTextPlane(m2Group, 1024, 1300, 2.35, 2.98, -3.45, 0.54, -37.1, 0.34, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E9C97B'; ctx.font = '700 38px "Cormorant Garamond", serif';
    ctx.fillText('T A N D A  K A S I H', w / 2, 357);
    ctx.fillStyle = '#FAF6EE';
    // rev(r59) item 2: 'Bank Mandiri' overflowed the frame's inner opening
    // (real Alex Brush 150px = 853px on the 1024 canvas; the ornate border
    // bulges in to x 434..1749 of the frame image at the script band =
    // 807px of canvas, so the 853px script crossed the right border by
    // ~60px). Auto-fit like the QS Arabic: shrink until it fits 760px
    // (~23px margin each side of the 807px opening). Real Alex Brush lands
    // ~132px/751px; a fallback serif lands smaller — the fit is guaranteed
    // in whatever font actually bakes (the canvas re-bakes after fonts.ready).
    let kasihScriptPx = 150;
    ctx.font = '400 ' + kasihScriptPx + 'px "Alex Brush", cursive';
    while (ctx.measureText('Bank Mandiri').width > 760 && kasihScriptPx > 110) {
      kasihScriptPx -= 2;
      ctx.font = '400 ' + kasihScriptPx + 'px "Alex Brush", cursive';
    }
    ctx.fillText('Bank Mandiri', w / 2, 505);
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w / 2 - 180, 580); ctx.lineTo(w / 2 + 180, 580); ctx.stroke();
    ctx.fillStyle = '#FAF6EE'; ctx.font = '700 84px "Cormorant Garamond", serif';
    ctx.fillText('1410019016658', w / 2, 670);
    ctx.fillStyle = '#FAF6EE'; ctx.font = '500 47px "Cormorant Garamond", serif';
    ctx.fillText('FITRIA SURYA MADINA NASUTION', w / 2, 755);
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w / 2 - 180, 815); ctx.lineTo(w / 2 + 180, 815); ctx.stroke();
    ctx.fillStyle = '#FAF6EE'; ctx.font = 'italic 500 47px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Doa restu Anda adalah karunia berarti.', w / 2, 900, w * 0.72, 63);
  }), 6);
  let copyBtnLabel = 'SALIN REKENING';
  // rev(r4): the button plane moves -3.45 -> -3.37 (RIGHT, not left). The
  // button read off-centre because its plane sits 0.5 in front of the
  // plaque while the dwell camera sits to the plaque's right: parallax
  // shifts the nearer button ~0.1 LEFT on screen, so it sat left of the
  // text above it. Centring it on the plaque's room-space centre (-3.55)
  // would double the visible error; -3.37 lands it visually centred on
  // the text/plaque from the dwell camera. Size, label, colours and
  // behaviour unchanged.
  // rev(r25): button SHRUNK and RAISED. It was 2.15x0.54 at y -1.11 — its
  // bottom edge (image y ~2980) sat inside the plaque's bottom scroll
  // ornament (which starts ~y2800), covering the ornament's middle. Now
  // 1.76x0.44 (aspect 4.0 = the 760x190 canvas, so the label shrinks
  // proportionally, 2.15 -> 1.76 world) at y -0.84: the bottom edge clears
  // the ornament by ~0.23 world (~165 image px) and the label reads
  // proportional to the frame instead of dominating it. x -3.37 (parallax
  // centring) and z -36.8 unchanged.
  // rev(r29): button SHRUNK again — 1.76x0.44 -> 1.40x0.35 (aspect 4.0
  // kept, canvas 760x190 unchanged so the label shrinks proportionally).
  // Measured from the Kasih dwell camera: the 1.76 button spans 90% of
  // the plaque's INNER width on screen (inner 2.13 world; the oblique
  // view foreshortens the plaque more than the nearer button) — the user
  // rightly read it as "nearly as wide as the plaque's contents". At
  // 1.40 it spans 72% of the inner width on screen (0.452 of frame width
  // at 9:16, 0.550 at 390x844) — clearly narrower, label still legible
  // (0.80x). Bottom edge -0.84-0.175 = -1.015, still clears the bottom
  // scroll ornament (top ~-1.29) by ~0.28. x -3.37, y -0.84, z -36.8
  // unchanged.
  // rev(r31): button RAISED -0.84 -> -0.51 with the text above (same layout
  // fix): button bottom -> ornament is now 0.086 of frame height (was
  // 0.026) and the ink+button block is centred in the flat panel. Size
  // 1.40x0.35, x -3.37, z -36.8 unchanged.
  // rev(r56) item 7: button now the SAME size as LIHAT LOKASI
  // (1.31x0.33, was 1.40x0.35) and the same frameless cream style — the
  // two wing buttons match. x -3.37 (parallax-verified) and y -0.51
  // stay: the new ink block ends at world y -0.205, so the 0.14 gap to
  // the button top matches the Schedule button's 0.15 gap.
  const btnCopy3D = solidifyCard(makeTextPlane(m2Group, 760, 190, 1.31, 0.33, -3.37, -0.51, -36.8, 0.34, (ctx, w, h) => {
    // rev(r31) item 6: FRAMELESS — drawn copy icon + text + underline,
    // no pill. The pressed label ('✓ REKENING TERSALIN') still swaps in via
    // copyBtnLabel and re-centres (measureText). Plane 1.40x0.35 @ -0.51 kept.
    // rev(r33): ink is CREAM '#F3EDE0' now (was dark '#2A100F') — the frame
    // interior is transparent, so the button's ground is the dark maroon
    // wall (same as the R2 LIHAT LOKASI button); the pressed label inherits
    // it through the same drawFramelessButton call.
    drawFramelessButton(ctx, w, h, copyBtnLabel, 'copy', '#F3EDE0');
  }), 8);
  // rev(r3): the flat light-silver inner panel is DELETED
  // entirely -- geometry, texture and fade wiring. No background behind the
  // text. rev(r10): the text is now DARK (maroon #2A100F, bronze #4A2C12)
  // on the light-silver plaque itself -- the user uploaded the edited
  // plaque (03e0baba, oval erased), so the light text + black outline of
  // r8 are both gone; the outline looked ugly on the phone.
  // rev(r33): the panel itself is GONE now too — the frame image is the
  // clear one (transparent interior), so the text flips back to LIGHT
  // (gold kicker/BANK, cream body/account/name) on the dark maroon wall,
  // same scheme as the R2 Schedule. The r3 "light text" note above is
  // true again; the r10 "dark text" note is history.
  // rev(r31): the Kasih halo (the gold oval ring light) is DELETED
  // entirely at the user's request: it read as an ugly gold wash on the phone
  // (after two shrinks in r25/r29 it still filled the screen). The plaque
  // now stands alone with no glow behind it; frame, text and button are
  // unchanged (items 2-3 above). The ring's texture/material/mesh and its
  // registerFloatFade entry are gone.
  // rev(r3): plaque + text + button + ring ride the distance fade (anchor:
  // the kasih dwell camera pose).
  registerFloatFade([kasihPlaqueMesh, kasihText.mesh, btnCopy3D.mesh], new THREE.Vector3(-1.35, 0.15, -31.8), true, { group: 'kasih', timeEnv: [53.0, 54.0, 56.6, 57.6] }); // rev(r34): +8.0

  // rev(r56) item 8: the CLOSING station is DELETED entirely (user:
  // 'TERIMA KASIH' before the finale is out of place). The closing
  // mirror group (closing_mirror_lace.webp + 'TERIMA KASIH' + one
  // blessing line + 'Dina & Zulfan' text plane) and its floatFade are
  // gone; the full thank-you prayer stays on the end sheet ('Ucapan
  // Terima Kasih'). The tour now runs straight from the Kasih dwell
  // (ends 57.9) through the finale transit to the finale dwell — see
  // the retimed STATIONS / KEYFRAMES below (TOTAL_DURATION 71.9). The
  // far-end backdrop comment below is history (that wall/trio were
  // already deleted in r25/r26); only the chandelier line after it is
  // live, and it stays.
  // rev(r3): FAR-END BACKDROP -- with the fades, the rearmost background of
  // Room 2 read empty. Two tall draped curtain panels (the same drape fabric
  // as the entrance archway) flank the closing mirror at z -44, framing it
  // like a grand archway and filling the corridor's far end. The 6-wide
  // central gap (x -3.0..3.0) leaves the 5.2-wide mirror fully visible and
  // lets the camera pass through to the finale without crossing any
  // geometry (at z -44 the camera is at x 0.0, dead centre of the gap --
  // rev(r10) moved the t 57.8 waypoint there from x 2.95, which had
  // threaded the gap 0.33 from the right curtain). Permanent
  // architecture: unfaded, in the maroon/gold palette, subtle -- a backdrop,
  // not a new moment.
  // rev(r21): the far-end trio was mapping the WHOLE 16:9 tied-back-pair
  // texture onto every panel — each 3.3x8.5 side panel showed BOTH curtains
  // squashed 4.6x with a see-through slit down its middle, and the valance
  // showed the whole pair squashed flat: the "pasted-on" look at the
  // calendar station. Now each panel crops to the drape it is: side panels
  // show ONE curtain each (measured opaque spans 0-370px and 823-1199px of
  // 1200px: left u 0-0.31, right u 0.69-1.0). Geometry, positions, tint and
  // fog behaviour unchanged; the entrance archway (correct aspect) is untouched.
  // rev(r23): NARROWED to fit the tall-phone portrait frame at the
  // calendar station. The r22 trio (panels x +/-3.0..6.3, pelmet 12.6
  // wide) filled the desktop browser's landscape frame (HFOV ~84°) but
  // on a phone (HFOV ~26.5°) only a 0.3-wide sliver of each panel was in
  // frame — and that sliver was the tied-back curtain's gathered-up inner
  // wedge, ending at y ~+3..+4.4, ~7 units above the floor — while the
  // pelmet was cut off at both screen edges with nothing hanging from
  // it: the "kepotong" the user still saw. Now the trio is 6.0 wide
  // (panels 1.5x8.5 at x +/-2.25, pelmet 6.0x2.6), fully inside the
  // phone frame at the calendar station (half-width 3.30 at z -44, 0.30
  // margin). Each panel crops to the curtain's LONG OUTER HANG (left
  // u 0-0.11, right u 0.89-1.0 — the 132px outer slice of the 1200px
  // texture, aspect 0.196 vs panel 0.176, ~11% stretch): the outer edge
  // hangs to the floor (y -3.82) and the inner edge to y -2.35, a full
  // tied-back sweep. The gap is now x -1.5..1.5; the closing->finale
  // path crosses z -44 at x ~-0.09 (1.41 clear) and the closing mirror's
  // visible centre (+/-1.41 on a tall phone) still fits the gap. Pelmet
  // texture, scallops, z, y and the panel tops' tuck unchanged.
  // rev(r24): source texture replaced — the trio is now the tied-back
  // stage curtain photo (assets/r2_curtain_stage.webp, 735x588). Panels
  // crop to the photo's outer hangs (left u 0-0.136 = x 0-100px, right
  // u 0.864-1.0 = x 635-735px, y 20-588); the r23 UV numbers above
  // (u 0-0.11 / 0.89-1.0 of the 1200px texture) are superseded. Geometry,
  // positions, tint, fog behaviour unchanged; the pelmet is the same
  // photo's top swag (see the r24 note below). This also fixes item 1
  // (the pelmet texture mismatch — pelmet and panels are one photo now).
  // rev(r26): R2 BACK WALL REMOVED (item 1). The r25 full drape wall
  // (12.6x11.0 at z -44.0, assets/finale_curtain_wall.webp) is DELETED —
  // the user said it is SWAPPED: the drape belongs at the finale / on the
  // way to the finale, NOT in R2 (it showed behind the Lamaran gallery
  // card). The R2 far end is open corridor again: no trio (r24, still
  // unused) and no drape wall — just the plain maroon far end with the
  // existing decor (chandelier at z -43.6; rev(r56): the botanicals are
  // deleted too — rev(r51): the tapestry alcoves are deleted — the user wants the R2 walls clean).
  // The camera crosses z -44 through OPEN SPACE (there is no wall mesh
  // at z -44 — the side walls run to z -67, the floor/ceiling cover the
  // corridor, and the closing mirror has already dissolved by distance
  // fade before the camera crosses its plane at z -45.2), so no passage
  // opening is needed and r2WallOpen is deleted with the wall. The drape
  // moves to the finale entrance portal (z -52.0, see below) and the
  // finale back wall (z -67.0, unchanged).
  // rev(r22): FULL-WIDTH SCALLOPED PELMET — replaces the r4 valance. [SUPERSEDED
  // by rev(r24) below: the canvas pelmet is DELETED, the photo swag is used.]
  // The r21 UV crop fixed what each panel SHOWED, but the composition still
  // read wrong on the phone: the side curtains hung "out of thin air"
  // (their tops cut off mid-air at y 4.45, 2.75 below the ceiling, with
  // nothing above them) and the centre valance ended in a hard abrupt
  // cut. The pelmet spans the trio (x -3.0..3.0, 6.0 wide, rev(r23) —
  // was wall to wall 12.6) at
  // z -43.9, just in front of the side panels, so their tops tuck behind
  // it — the drapery now hangs FROM something. Its bottom edge is a row
  // of soft swag scallops with a gold trim (a finished edge, not a cut),
  // and its top edge fades to transparent so it melts into the dark
  // above instead of ending in a hard rectangle. Canvas-drawn maroon
  // velvet with vertical folds, in the maroon/gold palette. Permanent
  // architecture: unfaded. The chandelier still hangs in front of it.
  // rev(r24): PELMET = THE SAME PHOTO as the side panels (item 1 FIXED by
  // item 5's asset). The r22 pelmet was canvas-drawn maroon velvet (#481D26)
  // and never blended with the photographic side curtains — the user called
  // it a downgrade. The new pelmet is the stage curtain's own top swag
  // (assets/r2_curtain_stage.webp, UV crop y 0-318 of 588 = the swag's
  // U-dip plus the side drapes' tops), so pelmet + panels are one photo:
  // same fabric, same folds, same light, same darkening. The canvas
  // pelmet (makeCanvasTex 1260x260, scallops + gold trim) is DELETED.
  // The swag's hem is a natural finished edge in the centre; at the sides
  // the crop ends mid-hang and overlaps the panels' tops (pelmet bottom
  // y 4.0 vs panel tops 4.45, same overlap as r22). Same tint/opacity as
  // the panels (0xDFB89A / 0.88) so all three render identically.
  // Watermark: the asset's Adobe Stock text was inpainted out of the
  // texture before upload (diffusion fill, 6 iterations, verified clean
  // in the preview render); the white background was cut to transparency.
  // Geometry (6.0x2.6 at (0, 5.3, -43.9)), z, renderOrder unchanged.
  // (rev r25: the photo pelmet is DELETED — the full wall texture above
  // carries its own swag, so there is no separate pelmet plane any more.)
  // rev(r58) item 7: this chandelier hangs HIGHER (bodyY 5.6 -> 7.3).
  // Measured (r58/eval_r58.py + the R57 t48 render): at the savedate
  // dwell (t 46.2-50.6, DZ monogram x 106-284 y 49-165) it spanned
  // x 155-235 y 17-138 — straight through the D and Z. Both centre-axis
  // chandeliers hang behind the transparent calendar, so any line of
  // sight to them lands on the calendar; the only clean zone is ABOVE
  // the monogram (bottom edge sy < ~49). Raised: its bottom edge is at
  // sy 33.6 (15px clear of the monogram top), and it stays clear by
  // 56px+ during the approach (t 44.6-45.5). The rod still reaches the
  // ceiling (rodLen 9.2-7.3-0.8 = 1.1); the pass-under beat moves to
  // t ~64.7, x ~-0.13. The z -49 chandelier moves to z -38 (see below).
  makeChandelier(m2Group, 0.0, 7.3, -43.6, 0.95);

  // rev(r26): FINALE ENTRANCE PORTAL (item 1b) — the drape the user asked
  // for "on the way to the finale". Two parting arch drapes (the SAME
  // hole-free arch texture as the R1->R2 portal,
  // assets/r2_arch_drape_left/right.webp, re-keyed in r25) at z -52.0,
  // 8 units past the R2 far end (z -44), so they read as the corridor /
  // finale approach, NOT as R2: from the gallery/calendar stations they
  // are 22-27 units away and out of the look direction; from the Kasih
  // dwell they sit at the far end of the corridor. Same geometry and parting mechanism as the R1->R2 portal
  // (7.2x13.6 planes at x +/-2.2, z-staggered -52.0/-52.4 to avoid the
  // coplanar tie, fog:false, renderOrder 4): they slide apart + fade as
  // the camera approaches (finalePortalOpen, updated per-frame beside
  // portalOpen — see below), so the user passes THROUGH the drape into
  // the finale sanctuary, then they close behind. The mid-corridor
  // chandelier (z -43.6, rev(r58) item 7: was z -49) is the beat just
  // before it: chandelier -> portal -> finale dwell (z -55.2). The
  // finale back wall (z -67.0) is unchanged. No new binary: the arch
  // drape files are already in the repo (uploaded by the user in r25).
  const finalePortalMatL = new THREE.MeshBasicMaterial({ map: portalVeilTexL, color: 0xFFFFFF, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: true, fog: false, alphaTest: 0.06 });
  const finalePortalMatR = new THREE.MeshBasicMaterial({ map: portalVeilTexR, color: 0xFFFFFF, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: true, fog: false, alphaTest: 0.06 });
  const finalePortalL = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 13.6), finalePortalMatL);
  finalePortalL.position.set(-2.9, 0.5, -52.0); finalePortalL.renderOrder = 4; m2Group.add(finalePortalL);
  // rev(r44): DISAMARATAIN MENTOK (user: "kenapa masih di overlap sih?
  // disamaratain aja lah mentok"). R43's 4-layer opening panels read as
  // a distinct middle panel (straight folds vs the swag around them) —
  // the "aneh ga nyatu" the user sees live — so they are DELETED below.
  // But just restoring the R42 textures was NOT enough (proven by the
  // R44 renders): the 7.2-wide planes at x -/+2.2 OVERLAP by 2.8 units,
  // so the visible fabric jumps from photo col 479 to col 666 at world
  // x = +1.4 — a hard vertical seam (screen step 45-59 vs natural folds
  // ~3) plus a left/right brightness step (0.74-0.80). Fix: the planes
  // are now 5.8x13.6 @ x -/+2.9, meeting EXACTLY at x = 0 (NO overlap
  // at all), and the textures are a 1:1 split of the reconstructed
  // 960-wide photo (L = cols 0..479, R = cols 480..959 — see
  // r44/process_r44_portal.py; pending upload, same repo paths), so
  // world x maps linearly to photo columns and the drape is ONE
  // continuous photo across the whole 11.6-wide portal: no seam, no
  // jump, no double-rendered overlap. The top-centre dip (10 rows) is
  // filled and R's brightness is matched to L's, so the top is one
  // smooth dome and both halves read as one fabric (render: |dTop| 0px,
  // junction step 10-11, L/R brightness 0.87-1.03). The 0.02 z-stagger
  // is kept (harmless, avoids any tie at the exact seam line).
  const finalePortalR = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 13.6), finalePortalMatR);
  finalePortalR.position.set(2.9, 0.5, -52.02); finalePortalR.renderOrder = 4; m2Group.add(finalePortalR);
  // rev(r44): the R43 OPENING drapes (finalePortalOpenL/R) are DELETED
  // — they overlapped the overall drapes and read as a distinct inner
  // panel (different folds), the "aneh ga nyatu" the user sees live.
  // The portal is back to TWO drapes only (above), meeting flush at
  // x = 0. The R43 textures (with the doorway hole) are SUPERSEDED by
  // the R44 textures (no hole — see r44/process_r44_portal.py); do NOT
  // upload the R43 files. NOTE: until the R44 textures are uploaded,
  // the live R43 (hole) files leave a dark doorway hole in the centre
  // of the closed portal — upload promptly. loadTex errors still count
  // toward the loader, so the door is never blocked.

  // ZONE 2D: STARLIGHT FINALE SANCTUARY (z = -63.0) — Celestial Maroon Dome + Feathered Couple Arch + Full Twin Swans
  // rev(r22): finale moved -55.0 -> -63.0 — the room is 8 units longer, so
  // the Kasih -> finale gap is a forward journey through a real corridor.
  const finaleGroup = new THREE.Group();
  finaleGroup.position.set(0.0, 0.0, -63.0);
  m2Group.add(finaleGroup);

  const starryDomeTex = makeCanvasTex(2048, 1024, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#2A100F');
    grad.addColorStop(0.30, '#3A1716');
    grad.addColorStop(0.58, '#5A2430');
    grad.addColorStop(0.80, '#70303C');
    grad.addColorStop(1.0, '#7E3A45');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      const cx = (i / 8 + 0.06) * w, cy = h * (0.38 + (i % 3) * 0.12);
      const rg = ctx.createRadialGradient(cx, cy, 20, cx, cy, 240);
      rg.addColorStop(0, 'rgba(233, 201, 123, 0.24)'); rg.addColorStop(1, 'rgba(233, 201, 123, 0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, 240, 0, Math.PI * 2); ctx.fill();
    }
    for (let s = 0; s < 320; s++) {
      const sx = ((s * 97) % 1000) / 1000 * w, sy = ((s * 53) % 720) / 1000 * h;
      ctx.fillStyle = s % 3 === 0 ? 'rgba(233, 201, 123, 0.92)' : 'rgba(247, 241, 227, 0.86)';
      ctx.beginPath(); ctx.arc(sx, sy, 1.5 + (s % 4) * 1.1, 0, Math.PI * 2); ctx.fill();
    }
  });
  const starryDome = new THREE.Mesh(
    new THREE.SphereGeometry(18.0, 32, 20),
    new THREE.MeshBasicMaterial({ map: starryDomeTex, side: THREE.BackSide, fog: false, transparent: true, opacity: 1.0 })
  );
  starryDome.position.set(0, 1.0, 0);
  finaleGroup.add(starryDome);

  // Warm halo already anchored the card at ~1.5x its size; strengthened to match
  // the enlarged card below instead of adding a duplicate sprite.
  // rev(mood): 0.60 -> 0.70 -- the darkened finale needs a stronger anchor.
  const finaleHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, transparent: true, opacity: 0.70, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  finaleHalo.position.set(0.0, -0.45, -0.45);
  finaleHalo.scale.set(5.0, 5.8, 1);
  finaleGroup.add(finaleHalo);

  // Soft twilight starlight pool ground so sky dome blends into floor without horizontal brown cut line
  const finalePoolMat = new THREE.MeshBasicMaterial({ color: 0x1F0C0B, transparent: true, opacity: 0.92, depthWrite: false });
  const finalePool = new THREE.Mesh(new THREE.CircleGeometry(9.2, 48), finalePoolMat);
  finalePool.rotation.x = -Math.PI / 2;
  finalePool.position.set(0, -3.76, -1.5);
  finalePool.renderOrder = 3;
  finaleGroup.add(finalePool);

  // rev(r25): FINALE BACK WALL — the drapery IS the room's back wall
  // (item 4). The r24 backdrop (6.0x7.4 plane at local z -2.0) is DELETED
  // — it read as a picture hanging on the wall, and it was effectively
  // invisible: the mesh renders fine (visible, opacity 1, texture loaded,
  // fade op 1 — verified by a live diagnostic), but the texture's top 12%
  // is fully transparent (the curtain photo's top never reaches the
  // frame's top edge) and that top strip is the ONLY part of the plane not
  // covered by the finale group (card, gold backing, florals, swans) — so
  // the fabric-bearing middle/bottom was entirely hidden behind the group
  // and the exposed top strip was transparent. Not a z / renderOrder /
  // fade / dome / pool bug: the plane was simply too small and its
  // texture too empty at the top. The replacement is the full wall:
  // 12.6 wide x 11.0 high (x -6.3..6.3, y -3.8..7.20, floor to ceiling)
  // at local z -4.0 (world -67.0, the room's end wall), using the solid
  // wall texture (assets/finale_curtain_wall.webp, 937x818 after the r28 bottom crop + r30 side fix + r31 top fix,
  // alpha 100% — the whole rectangle is fabric, see the r28/r30 notes below). It extends far beyond
  // the group on all sides,
  // so it reads as the room's back wall, not a picture — no visible
  // picture edges in the frame; its edges meet the side walls / floor /
  // ceiling. The group stays in front of it. rev(r27): it no longer rides
  // the finale group's floatFade — it has its own early envelope
  // (registered below) so it is already visible during the transit.
  // The old asset
  // (assets/finale_curtain_backdrop.webp) is now UNUSED.
  // rev(r28): the bottom 10% of the texture (rows 736-818) was blur-fill
  // (56-92% transparent after the R25 resize, filled with a sigma-25
  // blur) and read on the phone as a blurry band at the floor. It is
  // cropped off (texture now 937x736) and the plane is re-fit to the
  // new aspect (12.6/1.2731 = 9.90) with the bottom fixed at the floor
  // (y -3.8) — no stretch; the top (6.10) stays above the frame top
  // (~5.6) at the finale dwell, so no top edge shows.
  // rev(r30): the SIDE margins (cols 0-93 left, 843-937 right) were the
  // same R25 sigma-25 blur-fill (77-98% transparent after the resize;
  // the right one also bright-washed, mean L 56 vs fabric ~27) and read
  // on the phone as blurry left/right edges while the wall came into
  // view during the transit (off-frame at the dwell — visible cols
  // 217-719 — but in-frame at the frame edges at t~63.5). Cropping them
  // would narrow the wall to 749 px (plane 10.07 wide with side gaps,
  // or 12.39 high through the ceiling), so they are instead
  // MIRROR-EXTENDED from the sharp fabric just inside (cols 93-186 /
  // 749-842) with a narrow seam-softening blend. Texture stays 937x736,
  // plane unchanged (12.6x9.90 @ y 1.15) — no stretch, full coverage.
  // rev(r31): the TOP is still empty on the phone after the r30 upload.
  // Measured: the top ~18% of the texture (rows 0-130) is a FLAT DARK
  // band — mean|dY| 0.50-1.04, mean L 11-18 vs 3.44-6.04 / L 28-37 in the
  // folds below — and at the dwell the frame-top wall pixel maps to
  // texture row v=39, so the top ~7% of the frame shows that flat band
  // (plus the DOM top scrim) and reads as empty. The wall geometry is
  // fine (top NDC 1.088 at the dwell — the edge is above the frame).
  // The folds ARE there (mean|dX| 5.6-7.7), just underexposed, so the
  // band is enhanced in place (gamma 0.72 lift + mild unsharp, feathered
  // out by row 180) instead of mirrored in: the first mirror attempt put
  // a symmetric hourglass knot at the top centre, the second a visible
  // horizontal seam (fold ridges don't line up; phase alignment barely
  // helped). The texture is also extended upward by mirroring the
  // enhanced band (exactly continuous seam) to 937x818, so the plane
  // returns to 12.6x11.0 @ y 1.70 — top exactly at the ceiling (7.20),
  // bottom at the floor (-3.80), aspect 1.1455 = texture, no stretch.
  // That also shrinks the transit's empty top (22.4% -> 17.6% at t 63.5,
  // 11.7% -> 5.1% at t 65.6); it cannot remove it entirely — from far
  // away the frame top at the wall plane is y~10.8, above any ceiling,
  // so the early-transit void is corridor geometry, not texture.
  const finaleCurtainMesh = addPlane(finaleGroup, 'assets/finale_curtain_wall.webp', 12.6, 11.0, 0.0, 1.70, -4.0, {
    transparent: true, alphaTest: 0.06, depthWrite: true, renderOrder: 4, fog: false, defer: true, prio: 64
  });

  // rev(r58) item 4: FINALE BACKDROP FULL-WALL (replaces the R57 centred
  // panel). The R57 panel (6.84 x 11.00) read as a flat poster pasted on
  // the curtain — its vertical edges showed as a seam at mid/far range
  // (r57 t67). The new file (r58/finale_backdrop_fullwall.webp, 2828 x
  // 2470, aspect 1.14494, WebP q90, 663,200 B — PENDING user upload to
  // assets/) is the same Canva wall (media MAHdIakC3aw) with the
  // baked-in floor cropped away and the wall mirror-extended 646px per
  // side into a 5-bay elevation: cornice / frieze / wainscot / baseboard
  // / skirting now run the FULL wall width, pilasters at +/-1.83 and
  // +/-5.01 (the inner pair is exactly the R57 pair, so the R56 sconce
  // positions are unchanged). It is used as a FULL WALL, not a panel:
  // 12.60 x 11.00 (12.6 / 11.0 = 1.14545 vs the image 1.14494 — 0.05%,
  // invisible), at local (0, 1.70, -3.9) — the SAME position as the R57
  // panel, 0.1 in front of the curtain (z -4.0). The curtain is a
  // separate mesh BEHIND the backdrop (same 12.6 x 11.0 footprint), so
  // the full-wall backdrop hides it completely (a nearer identical-size
  // plane always covers the farther one) — no z-order change needed,
  // and the curtain stays as the fallback layer: if the new WebP is not
  // uploaded yet, the blank-transparent panel shows the curtain, i.e.
  // exactly R56. In portrait (+/-1.80 visible) the view is IDENTICAL
  // to the R57 panel (velvet centre + frieze + wainscot + baseboard +
  // sliver of pilaster +/-1.83) — no regression; the extra width only
  // fills wider views. Do NOT stretch: the aspect matches. Caveats
  // (R57, still true): frieze 6.77-7.26, so the crest + monogram must
  // sit above ~7.5 (they do — crest local y 2.75, see below). The panel
  // rides the finaleWall fade with the curtain — same timeEnv
  // [62.5, 64.5], no pop-in. Fallback (R49 pattern): blank transparent
  // until the file is uploaded to assets/.
  const finaleBackdropWallMeshes = [];
  const finaleBackdropTex = loadTex('assets/finale_backdrop_fullwall.webp', () => {
    for (const m of finaleBackdropWallMeshes) { m.material.map = finaleBackdropTex; m.material.needsUpdate = true; }
  }, { defer: true, prio: 64 });
  const finaleBackdropWall = addPlane(finaleGroup, ornBlankTex, 12.60, 11.0, 0.0, 1.70, -3.9, {
    transparent: true, alphaTest: 0.06, depthWrite: true, renderOrder: 4, fog: false
  });
  finaleBackdropWallMeshes.push(finaleBackdropWall);

  // Feathered starlight couple card (pre-masked seamless maroon starfield glow — ZERO hard rectangle line!)
  // Round-2: enlarged 3.00x4.00 -> 3.40x4.53 (fits the 4.56-wide frame at the
  // finale station) with a thin gold frame backing behind it.
  const finaleCardMesh = addPlane(finaleGroup, 'assets/crop-finale-couple-900x1200.webp', 3.40, 4.53, 0.0, -0.38, -0.15, {
    transparent: true, alphaTest: 0.04, depthWrite: true, renderOrder: 7, defer: true, prio: 64
  });
  const finaleBacking = new THREE.Mesh(
    new THREE.PlaneGeometry(3.64, 4.77),
    new THREE.MeshBasicMaterial({ color: 0xE9C97B, transparent: true })
  );
  finaleBacking.position.set(0.0, -0.38, -0.18);
  finaleBacking.renderOrder = 6;
  finaleGroup.add(finaleBacking);
  const finaleSwansMesh = addPlane(finaleGroup, 'assets/swans_finale.png', 2.75, 1.22, 0.0, -2.02, 1.30, {
    transparent: true, alphaTest: 0.04, depthWrite: false, renderOrder: 9, defer: true, prio: 64
  });
  // rev(r56) item 6: the finale florals (altar_white / berry_plinth
  // flanking the card) are DELETED — the finale goes dark gold, no
  // flowers. Their place is taken by the Dark Heritage ornaments
  // prepared in r55/: a sconce pair flanking the card on the finale
  // wall + the rococo crest centred above it. Sconces: 1.5x1.36 (bbox
  // aspect 1.102) at local x +/-2.45 — inner edge exactly at the card
  // edge (1.70), so nothing overlaps the photo; in narrow portrait they
  // read fully during the finale approach and peek at the dwell's
  // edges. Crest: 2.6x0.83 (bbox aspect 3.134) at local y 2.75 — 0.45
  // above the card top (1.885), fully in frame at the dwell, clear of
  // the hanging chandelier above (tiers ~5.65+). Both ride the finale
  // fade (below) with a blank-transparent fallback (R49 pattern) until
  // the two WebP files are uploaded to assets/ by the user.
  const ornSconceMeshes = [], ornCrestMeshes = [];
  const ornSconceTex = loadTex('assets/r2_orn_sconce.webp', () => {
    for (const m of ornSconceMeshes) { m.material.map = ornSconceTex; m.material.needsUpdate = true; }
  }, { defer: true, prio: 64 }); // rev(p0-ws2): cache hit — same URL as the R2 sconce (prio 20), so no second download; the waiter still fires
  const ornCrestTex = loadTex('assets/r2_orn_rococo_crest.webp', () => {
    for (const m of ornCrestMeshes) { m.material.map = ornCrestTex; m.material.needsUpdate = true; }
  }, { defer: true, prio: 64 });
  const finaleSconceL = addPlane(finaleGroup, ornBlankTex, 1.5, 1.36, -2.45, 0.85, 0.15, { alphaTest: 0.10, depthWrite: true, renderOrder: 5 });
  ornSconceMeshes.push(finaleSconceL);
  const finaleSconceR = addPlane(finaleGroup, ornBlankTex, 1.5, 1.36, 2.45, 0.85, 0.15, { alphaTest: 0.10, depthWrite: true, renderOrder: 5 });
  ornSconceMeshes.push(finaleSconceR);
  const finaleCrest = addPlane(finaleGroup, ornBlankTex, 2.6, 0.83, 0.0, 2.75, 0.15, { alphaTest: 0.10, depthWrite: true, renderOrder: 5 });
  ornCrestMeshes.push(finaleCrest);
  // rev(r3): the finale group rides the distance fade in (anchor: the finale
  // dwell camera pose). The camera ENDS at the finale and never leaves,
  // so a distance fade-out never triggers. rev(r28): no time-based exit
  // either — the group stays at op 1 through the outro until the end
  // sheet appears at 76.0 (see below). The dome and pool are the
  // environment and never fade.
  // rev(r22): anchor -47.2 -> -55.2 (new finale dwell pose); in-ramp
  // 70.7-71.7 (arrive 71.0), out-window 74.5-75.5, exit 75.9-76.5 — the
  // card is still fully gone 1.5s before the tour ends, so no pop at the
  // end-sheet transition.
  // rev(r26): retime -4.0s — in-ramp 66.7-67.7 (arrive 67.0).
  // rev(r28): NO fade-out — out-window 99.0-99.5, no timeOut (the closing
  // group's pattern). The user asked the finale scene to stay until the
  // end sheet appears: the old [70.5, 71.5] + {71.9, 72.5} left ~2.5s of
  // empty maroon gradient + bokeh before t 74.0. Removing the time fade
  // alone was NOT enough: the outro rise lifts the camera 1.41 units off
  // the anchor (y -0.05 -> 1.30), and the distance fade (far 0.9 while
  // leaving, 3.6 otherwise) would still dissolve the group to 0 at ~72.5
  // and pop the wall back at 73.0. So the group also rides distInFar /
  // distOutFar 25 — the in-ramp is still time-gated by [68.3, 69.3] (r56), so
  // nothing telegraphs, and op stays ~1.0 through 76.0; the end sheet
  // covers the scene then.
  // rev(r56) item 8: retimed -6.0s with the closing deletion — in-ramp
  // [68.3, 69.3] (arrive 68.6, was [74.7, 75.7] for arrive 75.0).
  registerFloatFade([finaleCardMesh, finaleBacking, finaleSwansMesh, finaleHalo], new THREE.Vector3(0.0, -0.05, -55.2), true, { group: 'finale', timeEnv: [64.2, 65.2, 99.0, 99.5], distInFar: 25, distOutFar: 25 }); // rev(r56): was [74.7, 75.7]; florals -> sconces + crest (item 6). rev(r58) item 3: the sconces + crest are OUT of this list — at the finale only the photo/couple fades in; the ornaments ride the WALL fade below, so they are already there when the card arrives.
  // rev(r27): the drape WALL rides its OWN early floatFade, decoupled from
  // the finale group's envelope. The group fades in at [66.7, 67.7] (after
  // the camera arrives at 67.0), so with the wall in the group it was
  // invisible for the whole transit (op 0 at t 62-66.7 — and the distance
  // fade, far 3.6, was 0 until t~66.2 too) and the user saw only the plain
  // corridor wall + bokeh on the way to the finale. The wall now fades in
  // over [62.5, 64.5] — 1.1s after the Kasih dwell ends (61.4), full by the
  // time the finale portal starts parting (~64.3) — with distInFar 25 so
  // the distance fade does not choke it from afar (op 0.71 at 64.3, 0.80
  // at 64.7, 0.93 at 65.6, 1.0 at arrival). rev(r28): the out-window is
  // now [99.0, 99.5] with no timeOut (same as the group) — the wall
  // stays with the card until the end sheet at 76.0 — and distOutFar 25
  // (matching distInFar): the outro rise would otherwise dissolve the
  // wall to 0 mid-rise (leaving -> far 0.9) and pop it back at 73.0. The
  // wall is invisible at the Kasih dwell (timeEnv 0) and at every
  // earlier station, so nothing telegraphs.
  registerFloatFade([finaleCurtainMesh, finaleBackdropWall, finaleSconceL, finaleSconceR, finaleCrest], new THREE.Vector3(0.0, -0.05, -55.2), true, { group: 'finaleWall', timeEnv: [58.4, 60.4, 99.0, 99.5], distInFar: 25, distOutFar: 25 }); // rev(r56): was [70.5, 72.5] — the wall now fades in during the Kasih->finale transit ([62.5, 64.5], full ~1s before the portal starts parting ~61.5); the r27 numbers [62.5, 64.5] turn out to be right again. rev(r57) item 2: the Canva backdrop panel rides the same wall fade. rev(r58) item 3: the finale sconces + crest ride the WALL fade too (not the card fade) — they are wall dressing, present before the photo arrives; item 4: the full-wall backdrop replaces the R57 panel here.

  // Hanging Chandeliers down M2 center axis + Ambient Glows + Dust Motes
  makeChandelier(m2Group, 0.0, 5.6, -21.0, 0.92);
  makeChandelier(m2Group, 0.0, 5.6, -34.5, 0.96);
  // rev(r58) item 7: the mid-corridor chandelier MOVES z -49 -> z -38
  // (same height 5.6, same scale 0.94). At z -49 it spanned x 167-223
  // y 131-216 at the savedate dwell — crossing the monogram's foot and
  // 'SAVE THE DATE' — and raising it enough to clear would need bodyY
  // 9.7 (above the ceiling mount: impossible). At z -38 it is entirely
  // above the frame top at the dwell (bottom edge sy -58, invisible —
  // the cleanest possible outcome) and clear by 56-104px during the
  // approach. It is off-frame at the resepsi/kasih dwells, 0.7 in front
  // of the wing frames (x +/-3.25/3.55 — no overlap, it hangs at x 0
  // between them), and the transit keeps two pass-under beats (z -38
  // at t ~63.0, x ~-0.32; z -43.6 at t ~64.7, x ~-0.13 — the old -49
  // beat at t ~66.6 is gone with the move). The old rhythm note (r22:
  // -21, -34.5, -49, -63) is superseded: the corridor rhythm is now
  // -21, -34.5, -38, -43.6, -63.
  makeChandelier(m2Group, 0.0, 5.6, -38.0, 0.94);
  makeChandelier(m2Group, 0.0, 5.8, -63.0, 1.05); // rev(r22): follows the finale to z -63

  const m2GlowDefs = [
    [-3.5, 0.4, -21.0, 2.4], [3.5, 0.4, -24.0, 2.4], [-3.5, 0.4, -27.0, 2.4], [3.5, 0.4, -30.0, 2.4],
    [0.0, 1.0, -35.8, 3.2],
    // rev(r34) item 3: the 'res' glow [3.4, 0.6, -37.2, 2.8] is DELETED —
    // it sat directly behind the R2 schedule frame and throbbed yellow
    // (scale + opacity pulse ~0.88 + 0.12*sin(wc*5.4+phase)) behind the
    // text; the user found it off-putting. No static replacement (the
    // schedule text already floats on the plain dark wall at 11-17:1).
    [0.0, 1.8, -63.0, 4.8],
  ];
  // fix(r2): the kasih sprite is GONE from this list -- it never read as a
  // ring (its bright core was occluded by the plaque from the dwell
  // camera's angle). The Kasih halo (a donut ring plane parallel to
  // the plaque) was DELETED in rev(r31) at the user's request.
  // rev(mood): every M2 glow rides its moment's fade -- calendar, plaques
  // and finale glows appear with their element and die with
  // it, so the darkened room reads as pools of light instead of empty space.
  // (Gallery glows already fade per-mirror since the follow-up.)
  // rev(r3): the glows now ride their moment's DISTANCE fade (the same
  // value as the element they light) -- the old time windows are gone.
  // The group name matches the floatFade group registered for that moment.
  const GLOW_GROUPS = ['gal1', 'gal2', 'gal3', 'gal4', 'cal', 'finale']; // rev(r56) item 8: the 'closing' glow (z -45.2) is DELETED with the closing mirror; rev(r48): the 'res'/'kasih' candle glows are DELETED with the R47 candles (index-aligned with m2GlowDefs; rev(r34) removed the old 'res' glow behind the text — it must NOT return)
  const m2Glows = m2GlowDefs.map(([x, y, z, s], idx) => {
    const op = 0.42;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    sp.position.set(x, y, z); sp.scale.set(s, s, 1); m2Group.add(sp);
    // Follow-up: the first four glows sit exactly at the gallery mirrors --
    // without a fade they would telegraph the mirror positions from the
    // threshold even once the mirrors themselves fade per-mirror.
    return { sp, base: s, phase: idx * 1.1, group: GLOW_GROUPS[idx], op };
  });

  const MOTE_COUNT = 260;
  const mGeo = new THREE.BufferGeometry();
  const mPos = new Float32Array(MOTE_COUNT * 3);
  const mPhase = new Float32Array(MOTE_COUNT);
  for (let i = 0; i < MOTE_COUNT; i++) {
    mPos[i * 3 + 0] = (Math.random() - 0.5) * 13.0;
    mPos[i * 3 + 1] = (Math.random() - 0.5) * 9.5;
    mPos[i * 3 + 2] = -66.0 + Math.random() * 72.0; // rev(r22): -58..+6 -> -66..+6, motes fill the longer room
    mPhase[i] = Math.random() * Math.PI * 2;
  }
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const motes = new THREE.Points(mGeo, new THREE.PointsMaterial({
    size: 0.15, map: glowTex, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  scene.add(motes);

  // =========================================================================
  // 6. THRESHOLD: WALNUT ARCH DOUBLE DOORS & SWINGING BRASS BELL (kak_dina 1.webp)
  // =========================================================================
  const DOOR_SCALE = 8.88 / 1376;
  const doorFrame = addPlane(scene, 'assets/door_frame.webp', 4.96, 8.88, 0, 0, 6.00, { alphaTest: 0.08, depthWrite: true, renderOrder: 8 });
  const pad = 4 * DOOR_SCALE;
  const doorH = 607 * DOOR_SCALE + pad * 2;
  const doorY = (688 - (524 + 1131) / 2) * DOOR_SCALE;
  const doorWL = 173 * DOOR_SCALE + pad, doorWR = 174 * DOOR_SCALE + pad;
  const hingeLX = (215 - 384) * DOOR_SCALE - pad, hingeRX = (562 - 384) * DOOR_SCALE + pad;

  const pivotLeft = new THREE.Group(); pivotLeft.position.set(hingeLX, doorY, 5.94); scene.add(pivotLeft);
  const doorLeftMesh = new THREE.Mesh(new THREE.PlaneGeometry(doorWL, doorH), new THREE.MeshBasicMaterial({ map: loadTex('assets/door_left.png'), side: THREE.DoubleSide }));
  doorLeftMesh.position.set(doorWL / 2, 0, 0); pivotLeft.add(doorLeftMesh);

  const pivotRight = new THREE.Group(); pivotRight.position.set(hingeRX, doorY, 5.94); scene.add(pivotRight);
  const doorRightMesh = new THREE.Mesh(new THREE.PlaneGeometry(doorWR, doorH), new THREE.MeshBasicMaterial({ map: loadTex('assets/door_right.png'), side: THREE.DoubleSide }));
  doorRightMesh.position.set(-doorWR / 2, 0, 0); pivotRight.add(doorRightMesh);

  const bellW = 0.88, bellH = bellW * (600 / 401);
  const bellPivot = new THREE.Group(); bellPivot.position.set((544 - 384) * DOOR_SCALE, (688 - 462) * DOOR_SCALE, 6.08); scene.add(bellPivot);
  const bellMesh = new THREE.Mesh(new THREE.PlaneGeometry(bellW, bellH), new THREE.MeshBasicMaterial({ map: loadTex('assets/bell.png'), transparent: true, alphaTest: 0.02 }));
  bellMesh.position.set(0, -bellH * 0.44, 0); bellPivot.add(bellMesh);
  // fix(bell): anchor = the brass bell BODY's visual centre, not the plane's.
  // bell.png body spans texture rows ~335-515 of 600 (centre ~0.708 down);
  // the plane's top sits +0.06*bellH above the pivot, so the body centre is
  // (0.708-0.06) = 0.65*bellH below it. The old 0.52 put the hotspot/bubble
  // ~20px above the bell's visual centre, so the bubble's gold border nearly
  // coincided with the hotspot's own gold ring (the clash the user saw).
  const bellWorldCenter = new THREE.Vector3(bellPivot.position.x, bellPivot.position.y - bellH * 0.65, bellPivot.position.z);
  // fix(bell): half-extents of the brass bell BODY, measured from bell.png
  // (401x600): body spans x 98-306 (209px) and rows ~335-505 (170px).
  // Used to size the Tap! disc to the bell's PROJECTED size (IDLE block).
  const BELL_BODY_HW = (209 / 401) * bellW / 2;   // ~0.229 world
  const BELL_BODY_HH = (170 / 600) * bellH / 2;   // ~0.187 world

  // =========================================================================
  // 7. 76.0-SECOND ARCHITECTURAL STEADICAM S-CURVE SPLINE (ZERO ZIGZAG WHIPS!) — rev(r34): was 74.0, gallery dwells +2.0s per photo (+8.0s); rev(r26): was 78.0, closing->finale retimed -4.0s
  // =========================================================================
  const STATIONS = [
    { id: 'intro-door', tStart:  0.0, tEnd:  2.5, tDwell:  0.5, label: 'Pintu Utama',          pos: [0.0, 0.0, 14.5],      look: [0.0, 0.0, -10.0] }, // rev(r41): z 15.5 -> 14.5 (cover full-bleed — see the t 0.0 keyframe)
    { id: 'anchor-qs-arrum', tStart:  2.5, tEnd:  9.5, tDwell:  5.2, label: 'QS. Ar-Rum : 21',      pos: [-1.1, 0.70, 3.0],     look: [-3.8, 0.72, -7.0] },
    { id: 'anchor-bride-groom', tStart:  9.5, tEnd: 15.5, tDwell: 12.2, label: 'Mempelai & Akad',     pos: [0.0, 0.25, 1.0],      look: [0.0, 0.15, -9.5] },
    { id: 'anchor-threshold', tStart: 15.5, tEnd: 19.9, tDwell: 18.5, label: 'Ambang Ruang II',     pos: [0.0, -0.05, -7.6],    look: [0.0, 0.25, -15.6] },
    { id: 'gallery-1', tStart: 19.9, tEnd: 25.9, tDwell: 21.7, label: 'Galeri · Walking Drums', pos: [-0.28, 0.20, -16.0], look: [-3.4, 0.20, -21.0] },
    { id: 'gallery-2', tStart: 25.9, tEnd: 30.9, tDwell: 27.3, label: 'Galeri · Surat Jl. Opak', pos: [0.28, 0.20, -19.0], look: [3.4, 0.20, -24.0] },
    { id: 'gallery-3', tStart: 30.9, tEnd: 35.9, tDwell: 32.3, label: 'Galeri · Jaga Jarak',  pos: [-0.28, 0.20, -22.0], look: [-3.4, 0.20, -27.0] },
    { id: 'gallery-4', tStart: 35.9, tEnd: 40.9, tDwell: 37.3, label: 'Galeri · Lamaran',     pos: [0.28, 0.20, -25.0],  look: [3.4, 0.20, -30.0] },
    { id: 'wing-savedate', tStart: 40.9, tEnd: 46.9, tDwell: 42.7, label: 'Save The Date · 14 Ags', pos: [0.0, 0.15, -30.0], look: [0.0, 0.10, -35.9] },
    { id: 'wing-resepsi', tStart: 46.9, tEnd: 52.4, tDwell: 48.5, label: 'Resepsi · OLA SPACE',  pos: [1.89, 0.18, -32.61],  look: [3.25, 0.27, -37.0] }, // rev(r11): dolly in -- was 6.09 units from the plaque, now 4.6 (plaque ~63% -> ~82% of frame width); look recentred on the plaque+button group centre
    { id: 'wing-tandakasih', tStart: 52.4, tEnd: 57.9, tDwell: 54.1, label: 'Tanda Kasih Mandiri',  pos: [-1.35, 0.15, -31.8], look: [-3.45, 0.10, -37.1] },
    { id: 'finale-starry', tStart: 57.9, tEnd: 68.7, tDwell: 65.9, label: 'Starry Sanctuary',     pos: [0.0, -0.05, -55.2],  look: [0.0, -0.25, -63.0] }, // rev(r56): was 73.0-79.5 (dwell 76.0) — closing deleted, finale starts right after Kasih
    { id: 'outro-endsheet', tStart: 68.7, tEnd: 71.9, tDwell: 71.9, label: 'Folio & RSVP',         pos: [0.0, 2.20, -54.6],   look: [0.0, 1.90, -63.0] } // rev(r60) item 4: continuous rise to the sky (was 79.5-82.0 dwell 81.0 in r56; 70.9 dwell + y 1.30 hold deleted)
  ];

  const KEYFRAMES = [
    // rev(r41): INTRO CAMERA FULL-BLEED — R40 pulled it back to z 15.5 to
    // fix a 9px left/right crop at z 14.2, but the user then reported the
    // first frame "masih belum full, ada whitespace": at z 15.5 the door
    // frame is only ~90% of the width (x 19..371) with 106px top/bottom
    // margins, reading as a cream border around the door. The door is
    // 4.96w x 8.88h (aspect 0.558) vs the 390x844 phone (0.462), so it
    // cannot fill both dimensions; filling the WIDTH is the full-bleed
    // look (the header sits in the top margin, the floor in the bottom).
    // At z 14.5 (8.5 from the door at z 6.0) the visible width is ~4.91,
    // so the frame fills the width (~2px crop each side — negligible,
    // and it guarantees full-bleed on slightly wider phones). The t 1.6
    // dolly (z 7.4) is unchanged.
    { t:  0.0, x:  0.00, y:  0.00, z:  14.50, lx:  0.00, ly:  0.00, lz: -10.0, door: 0.0, stationId: 'intro-door' },
    { t:  1.6, x:  0.00, y:  0.20, z:   7.40, lx:  0.00, ly:  0.40, lz: -10.0, door: 1.0, stationId: 'intro-door' },
    // rev(r39): R1 CAMERA PULLBACK — the user asked for the camera pulled
    // back so the room reads spacious in portrait (side windows toward the
    // frame). R1 keyframes (t 2.5-22.6) moved +2.0..+4.85 in z; look targets
    // unchanged, so the view widens without reframing the subjects. The
    // pullback is largest at the straight-on pose (t 10.4/11.8: -3.85 ->
    // +1.0) and smallest at the title-card pose (t 13.0/17.0: -7.60 ->
    // -5.5, to protect the title-card legibility — the name would shrink
    // 53% at -4.0, vs 43% at -5.5). t 0.0/1.6 (intro door)
    // and t 25.2+ (R2) are untouched. Combined with the FOV 64 (see the
    // render loop). Feasibility (see verify_r39.py): BOTH side windows at
    // once in portrait at the R1 dwells is not reachable without fisheye
    // or the camera outside the room — this pullback + FOV shows the LEFT
    // window fully at the QS dwell and the RIGHT window 87% at the
    // title-card pose, and widens every R1 view ~40-100%; at straight-on
    // the RIGHT window is still just outside (visible to x +4.5, window
    // starts +4.80) — a hard portrait limit, not a tuning gap.
    { t:  2.5, x:  0.00, y:  0.55, z:   5.20, lx:  0.00, ly:  0.65, lz:  -4.0, door: 1.0, stationId: 'intro-door' },
    // rev(r42): QS ZOOM — the verse was back (R41 anchor fix) but ~10px
    // tall on the phone (Arabic 79px on the 1280 canvas, text plane 166px
    // wide on screen). The dwell camera moves closer (z 3.0 -> 0.5, x
    // -1.1 -> -1.6, looking at the same target) and the QS group grows
    // 1.2x below, so the oval fills the frame width and the Arabic reads
    // ~16-18px. The fade envelope [3.3, 4.3, 8.5, 9.5] and the dwell
    // timing are unchanged; the anchor moves with the dwell pose (as R41
    // taught us). The t 2.5 -> 4.2 push-in is 4.7 units in 1.7s, in open
    // R1 space (no wall/object in the way); the t 9.2 -> 10.4 exit is
    // unchanged in shape (z 0.5 -> 1.0).
    { t:  4.2, x: -1.60, y:  0.70, z:  0.50, lx: -3.80, ly:  0.72, lz:  -7.0, door: 1.0, stationId: 'anchor-qs-arrum' },
    // rev(r21): QS dwell 4.2-7.8 -> 4.2-9.2 (+1.4s — the pause was too fast
    // to read the verse); the glide to the bride/groom absorbs it (9.2->10.4).
    { t:  9.2, x: -1.60, y:  0.70, z:  0.50, lx: -3.80, ly:  0.72, lz:  -7.0, door: 1.0, stationId: 'anchor-qs-arrum' },
    { t: 10.4, x:  0.00, y:  0.25, z:  1.00, lx:  0.00, ly:  0.15, lz:  -9.5, door: 1.0, stationId: 'anchor-bride-groom' },
    // rev(r61) item 2: the t 11.8 duplicate of the 10.4 pose is DELETED — the post-QS straight-on dwell (1.4s hold at the centre-room pose) made the camera stall right after QS Ar-Rum. Now it glides 10.4 -> 13.0 (2.6s) through the straight-on pose without holding. No retime (TOTAL stays 71.9); no section covers 9.5-15.5, so no bubble retime either.
    { t: 13.0, x:  2.20, y:  0.30, z:  -5.50, lx:  4.20, ly:  0.35, lz: -11.3, door: 1.0, stationId: 'anchor-bride-groom' },
    { t: 15.0, x:  2.20, y:  0.30, z:  -5.50, lx:  4.20, ly:  0.35, lz: -11.3, door: 1.0, stationId: 'anchor-bride-groom' },
    { t: 16.5, x:  0.00, y: -0.05, z:  -6.40, lx:  0.00, ly:  0.25, lz: -15.6, door: 1.0, stationId: 'anchor-threshold' },
    { t: 18.5, x:  0.00, y: -0.05, z: -7.60, lx:  0.00, ly:  0.25, lz: -15.6, door: 1.0, stationId: 'anchor-threshold' },
    // rev(r40): STRAIGHT R1->R2 TRANSIT — the camera used to slant left
    // before passing the arch (lookX 0 -> -3.4 across t 22.6-25.2, heading
    // -26.7 deg while still 0.3 before the wall), so the wall edge / dark
    // void showed on the left ("bolong") and the R2 floor peeked below.
    // This waypoint holds the camera straight (x 0, lookX 0) until just
    // past the wall (z -15.2, crossed t ~20.35); the left turn into
    // gallery-1 now happens t 20.5-21.1, AFTER the arch. (rev(r59) items
    // 6+7: the old t values above were 24.45 / 24.6-25.2 before the retime;
    // the pre-retime lookX range in the first line is history too.) The look is
    // lerped linearly between keyframes, so lookX stays 0 until t 24.6.
    { t: 20.5, x:  0.00, y:  0.15, z: -15.80, lx:  0.00, ly:  0.20, lz: -21.0, door: 1.0, stationId: 'gallery-1' },
    { t: 21.1, x: -0.28, y:  0.20, z: -16.00, lx: -3.40, ly:  0.20, lz: -21.0, door: 1.0, stationId: 'gallery-1' },
    { t: 25.3, x: -0.28, y:  0.20, z: -16.00, lx: -3.40, ly:  0.20, lz: -21.0, door: 1.0, stationId: 'gallery-1' },
    { t: 26.7, x:  0.28, y:  0.20, z: -19.00, lx:  3.40, ly:  0.20, lz: -24.0, door: 1.0, stationId: 'gallery-2' },
    { t: 30.5, x:  0.28, y:  0.20, z: -19.00, lx:  3.40, ly:  0.20, lz: -24.0, door: 1.0, stationId: 'gallery-2' },
    { t: 31.7, x: -0.28, y:  0.20, z: -22.00, lx: -3.40, ly:  0.20, lz: -27.0, door: 1.0, stationId: 'gallery-3' },
    { t: 35.5, x: -0.28, y:  0.20, z: -22.00, lx: -3.40, ly:  0.20, lz: -27.0, door: 1.0, stationId: 'gallery-3' },
    { t: 36.7, x:  0.28, y:  0.20, z: -25.00, lx:  3.40, ly:  0.20, lz: -30.0, door: 1.0, stationId: 'gallery-4' },
    { t: 40.5, x:  0.28, y:  0.20, z: -25.00, lx:  3.40, ly:  0.20, lz: -30.0, door: 1.0, stationId: 'gallery-4' },
    { t: 42.1, x:  0.00, y:  0.15, z: -30.00, lx:  0.00, ly:  0.10, lz: -35.9, door: 1.0, stationId: 'wing-savedate' },
    { t: 46.5, x:  0.00, y:  0.15, z: -30.00, lx:  0.00, ly:  0.10, lz: -35.9, door: 1.0, stationId: 'wing-savedate' },
    { t: 47.9, x:  1.89, y:  0.18, z: -32.61, lx:  3.25, ly:  0.27, lz: -37.0, door: 1.0, stationId: 'wing-resepsi' },
    { t: 51.9, x:  1.89, y:  0.18, z: -32.61, lx:  3.25, ly:  0.27, lz: -37.0, door: 1.0, stationId: 'wing-resepsi' },
    { t: 53.3, x: -1.35, y:  0.15, z: -31.80, lx: -3.45, ly:  0.10, lz: -37.1, door: 1.0, stationId: 'wing-tandakasih' },
    { t: 57.3, x: -1.35, y:  0.15, z: -31.80, lx: -3.45, ly:  0.10, lz: -37.1, door: 1.0, stationId: 'wing-tandakasih' },
    // rev(r56) item 8: KASIH -> FINALE DIRECT (closing deleted). The
    // old closing dwell (63.6-70.0 at z -39.2) is gone; its approach
    // pose (58.3, r43 — centred so the portal drapes read even) and its
    // dwell pose (now a transit waypoint at 59.3) are reused, then the
    // r26/r29 S-sway transit waypoints follow 0.8-0.9s apart to the
    // finale dwell (arrive 64.5). 23.4 units in 7.2s (~3.25 u/s, the old
    // closing->finale pace); the camera crosses the portal gap at
    // x ~-0.04 (t ~63.3) and passes under the chandeliers at x ~-0.32
    // (z -38, t ~58.9) and x ~-0.13 (z -43.6, t ~60.6). rev(r58) item 7:
    // the old -49 pass-under at x ~+0.10 (t ~62.5) is gone with the
    // move to z -38. Finale dwell 64.5-68.7 (4.2s, as before), outro rise
    // 68.7-71.9 (3.2s continuous, rev(r60) item 4 — was 68.7-70.5 + 1.4s hold).
    { t: 58.3, x: -0.75, y:  0.22, z: -36.40, lx: -0.60, ly:  0.22, lz: -43.5, door: 1.0, stationId: 'finale-starry' }, // rev(r43): centred approach (was the closing approach); rev(r56): stationId finale-starry
    { t: 59.3, x:  0.00, y:  0.28, z: -39.20, lx:  0.00, ly:  0.25, lz: -45.2, door: 1.0, stationId: 'finale-starry' }, // rev(r56): old closing dwell pose, now a transit waypoint (mirror deleted — open corridor)
    { t: 60.2, x: -0.30, y:  0.40, z: -42.20, lx: -0.10, ly:  0.15, lz: -48.0, door: 1.0, stationId: 'finale-starry' }, // rev(r56): was t 71.0 (r26/r29 sway)
    { t: 61.1, x:  0.00, y:  0.25, z: -44.60, lx:  0.00, ly:  0.10, lz: -51.0, door: 1.0, stationId: 'finale-starry' }, // rev(r56): was t 71.8
    { t: 62.0, x:  0.37, y:  0.10, z: -47.60, lx:  0.13, ly: -0.05, lz: -54.0, door: 1.0, stationId: 'finale-starry' }, // rev(r56): was t 72.7
    { t: 62.9, x: -0.20, y:  0.00, z: -50.60, lx: -0.07, ly: -0.10, lz: -57.0, door: 1.0, stationId: 'finale-starry' }, // rev(r56): was t 73.6
    { t: 63.8, x:  0.13, y: -0.05, z: -53.40, lx:  0.03, ly: -0.15, lz: -60.0, door: 1.0, stationId: 'finale-starry' }, // rev(r56): was t 74.4
    { t: 64.5, x:  0.00, y: -0.05, z: -55.20, lx:  0.00, ly: -0.25, lz: -63.0, door: 1.0, stationId: 'finale-starry' }, // rev(r56): arrive finale (was t 75.0)
    { t: 68.7, x:  0.00, y: -0.05, z: -55.20, lx:  0.00, ly: -0.25, lz: -63.0, door: 1.0, stationId: 'finale-starry' }, // rev(r56): finale dwell hold ends (was t 79.2)
    // rev(r60) item 4: the outro rise is CONTINUOUS to the sky — one 3.2s
    // climb (68.7 -> 71.9, y -0.05 -> 2.20, look y -0.25 -> 1.90), NO 1.4s
    // dead hold at the top. The old 70.5/71.9 pair was the SAME pose
    // twice: the camera stopped, THEN the panel appeared (stiff — the
    // user's complaint). TOTAL_DURATION stays 71.9.
    { t: 71.9, x:  0.00, y:  2.20, z: -54.60, lx:  0.00, ly:  1.90, lz: -63.0, door: 1.0, stationId: 'outro-endsheet' } // rev(r60) item 4: was 70.5 (y 1.30) + 71.9 hold (same pose); the rise now spans the whole outro
  ];

  // rev(r43): COVER FULL-BLEED — aspect-adaptive intro camera. R41 set
  // the intro camera to z 14.5 calibrated for a 390x844 phone (aspect
  // 0.462): at FOV 64 (R1, t<=22.6) the door (4.96 wide @ z 6.0) then
  // fills the width (visible width 4.91). But the user's phone is WIDER
  // (their screenshot is 541x972, aspect 0.557): the visible width there
  // is 5.92, so the door fills only 84% and a cream border (~8% each
  // side, top/bottom) shows around it — the R42 envelope/header
  // enlargement could not fix a 3D-camera margin. Fix: compute the intro
  // z from the live canvas aspect so the door fills the width on ANY
  // portrait aspect (2% overshoot so no 1px sliver remains).
  // z = 6.0 + 4.96 / (1.02 * 2 * tan(32deg) * aspect). At aspect 0.462
  // -> z 14.42 (as R41); at 0.557 -> z 12.99. Clamped to [12.0, 16.0]
  // so a very wide or narrow viewport cannot push the camera into the
  // door or out of the room. The t 0.0 keyframe AND the intro-door
  // station pos are both overridden (the sampler reads the keyframes;
  // the station pos is the dwell pose). The t 1.6 dolly (z 7.4) is
  // untouched, so the dolly is just shorter on wide phones. This runs
  // once at init (camera.aspect is set by resize() above); a later
  // rotation cannot reopen a margin at t 0.0 because the tour has
  // already left the intro.
  const INTRO_DOOR_Z = 6.0, INTRO_DOOR_W = 4.96;
  const introAspect = camera.aspect || (9 / 16);
  const introZ = Math.max(12.0, Math.min(16.0, INTRO_DOOR_Z + INTRO_DOOR_W / (1.02 * 2 * Math.tan(32 * Math.PI / 180) * introAspect)));
  KEYFRAMES[0].z = introZ;
  const introDoorStation = STATIONS.find(s => s.id === 'intro-door');
  if (introDoorStation) introDoorStation.pos[2] = introZ;

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }
  function getReducedMotionPose(tSec) {
    const t = Math.max(0, Math.min(TOTAL_DURATION, tSec));
    let active = STATIONS[STATIONS.length - 1];
    for (let i = 0; i < STATIONS.length; i++) {
      if (t >= STATIONS[i].tStart && t <= STATIONS[i].tEnd) { active = STATIONS[i]; break; }
    }
    return { x: active.pos[0], y: active.pos[1], z: active.pos[2], lx: active.look[0], ly: active.look[1], lz: active.look[2], door: t < 1.2 ? 0 : 1, stationId: active.id, focalKey: active.id };
  }
  function sampleCamera(tSec) {
    const t = Math.max(0, Math.min(TOTAL_DURATION, tSec));
    if (prefersReducedMotion) return getReducedMotionPose(t);
    let i = 0;
    while (i < KEYFRAMES.length - 2 && t > KEYFRAMES[i + 1].t) i++;
    const k0 = KEYFRAMES[Math.max(0, i - 1)], k1 = KEYFRAMES[i], k2 = KEYFRAMES[i + 1], k3 = KEYFRAMES[Math.min(KEYFRAMES.length - 1, i + 2)];
    const u = smoothstep(0, 1, (t - k1.t) / Math.max(0.001, k2.t - k1.t));
    const isDwell = (Math.abs(k2.x - k1.x) < 1e-4 && Math.abs(k2.y - k1.y) < 1e-4 && Math.abs(k2.z - k1.z) < 1e-4);
    return {
      x: isDwell ? k1.x : catmullRom(k0.x, k1.x, k2.x, k3.x, u),
      y: isDwell ? k1.y : catmullRom(k0.y, k1.y, k2.y, k3.y, u),
      z: isDwell ? k1.z : catmullRom(k0.z, k1.z, k2.z, k3.z, u),
      lx: k1.lx + (k2.lx - k1.lx) * u,
      ly: k1.ly + (k2.ly - k1.ly) * u,
      lz: k1.lz + (k2.lz - k1.lz) * u,
      door: k1.door + (k2.door - k1.door) * u,
      stationId: k2.stationId, focalKey: k2.stationId
    };
  }

  // =========================================================================
  // 8. RAYCASTING FOR CLICKABLE 3D BUTTONS (MAPS & COPY REKENING)
  // =========================================================================
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  function setPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }
  async function handleCopyRek(btnEl) {
    const rek = '1410019016658';
    try { await navigator.clipboard.writeText(rek); } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = rek; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      ta.remove();
    }
    copyBtnLabel = '✓ REKENING TERSALIN'; btnCopy3D.redraw();
    if (btnEl) { btnEl.textContent = '✓ Tersalin (1410019016658)'; setTimeout(() => { btnEl.textContent = 'Salin Mandiri · 1410019016658'; }, 2400); }
    showToast('No. Rekening Tersalin');
    setTimeout(() => { copyBtnLabel = 'SALIN REKENING'; btnCopy3D.redraw(); }, 2500);
  }
  canvas.addEventListener('pointermove', e => {
    if (appState !== 'PLAYING' && appState !== 'PAUSED') { canvas.style.cursor = 'default'; return; }
    setPointer(e.clientX, e.clientY);
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects([btnMaps3D.mesh, btnCopy3D.mesh]);
    canvas.style.cursor = hits.length ? 'pointer' : 'default';
  });
  // =========================================================================
  // 9. AUDIO & BULLETPROOF MUTE + STATE MACHINE + SKIP FOR REPEAT VISITORS
  // =========================================================================
  let audioCtx = null;
  let ambienceAudio = null;
  let muted = false;

  function playBrassBellSound() {
    if (muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      [0, 0.34].forEach((offset, sIdx) => {
        const vol = sIdx === 0 ? 1.0 : 0.65;
        [
          { f: 690,  a: 0.16 * vol, d: 1.55 },
          { f: 1385, a: 0.11 * vol, d: 1.10 },
          { f: 2070, a: 0.06 * vol, d: 0.72 },
          { f: 3290, a: 0.03 * vol, d: 0.42 }
        ].forEach(p => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(p.f, now + offset);
          gain.gain.setValueAtTime(0.0001, now + offset);
          gain.gain.exponentialRampToValueAtTime(p.a, now + offset + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + p.d);
          osc.connect(gain); gain.connect(audioCtx.destination);
          osc.start(now + offset); osc.stop(now + offset + p.d + 0.03);
        });
      });
    } catch (_) {}
  }

  // rev(r58) item 2: TWO-TRACK audio state machine. The R56 single-track
  // hum is split back into the two tracks the invitation always had:
  //   HUM (assets/ambience_vocal.mp3 — 'Humming in F# Minor' by xkeril,
  //     Freesound #685680, CC0, humming + vox fx, no instruments):
  //     ENVELOPE + IDLE + ENDED only. It is the quiet room tone before
  //     the tour and the music that returns on the end sheet.
  //     Volume HUM_VOL 0.65 — item 2c: the R56 0.30 was barely audible
  //     on the phone (old 0.30 -> new 0.65, ~2.2x).
  //   NASHEED (assets/nasheed.mp3 — in the repo since before R56, the
  //     pre-R56 tour track): BELL_RING + PLAYING + PAUSED only, loop,
  //     max NASHEED_VOL 0.8, fade in 0.9-2.8s and out over the last
  //     3.2s — the EXACT shape of the pre-R56 wiring (baseline
  //     63a2b77d), restored. The hum crossfades out under it over the
  //     same 0.9-2.8s window (hum * (1 - fadeIn)), so there is no dip
  //     at the bell. Best-effort load for both: a missing file fires
  //     'error' and every play() is catch-guarded, so the tour never
  //     breaks. If the nasheed fails to load, the HUM covers the tour
  //     instead (same fade shape, HUM_VOL ceiling) — never silent.
  //   One constant per path, so either track is a one-line swap.
  //   CAVEAT (licence): the nasheed's source/licence is UNKNOWN — no
  //     source note in the old code, added via a user upload commit
  //     before R56; the user must listen once + confirm it is theirs
  //     to use in a public invitation. Safe alternative: the CC0 hum
  //     for the whole tour (point NASHEED_SRC at the hum file).
  const HUM_SRC = 'assets/ambience_vocal.mp3';
  const NASHEED_SRC = 'assets/nasheed.mp3';
  const HUM_VOL = 0.65; // rev(r58) item 2c: was 0.30 (R56)
  const NASHEED_VOL = 0.8; // pre-R56 nasheed max
  let ambienceAudioFailed = false;
  let nasheedAudio = null;
  let nasheedAudioFailed = false;

  function ensureAmbience() {
    if (!ambienceAudio) {
      ambienceAudio = new Audio(HUM_SRC);
      ambienceAudio.preload = 'auto';
      ambienceAudio.loop = true;
      // rev(r58) item 2 (hardening, found by the harness): a fresh Audio
      // defaults to volume 1.0, and syncAudioVolume only corrects it on
      // the next rendered frame — on a slow device the hum could blare
      // at 1.0 for a beat. Start at the envelope-state target (HUM_VOL);
      // syncAudioVolume still owns the volume from the next frame on.
      ambienceAudio.volume = HUM_VOL;
      ambienceAudio.addEventListener('error', () => { ambienceAudioFailed = true; });
    }
    ambienceAudio.muted = muted;
    return ambienceAudio;
  }

  function ensureNasheed() {
    if (!nasheedAudio) {
      nasheedAudio = new Audio(NASHEED_SRC);
      nasheedAudio.preload = 'auto';
      nasheedAudio.loop = true;
      // rev(r58) item 2 (hardening, same as the hum above): start at 0
      // — the nasheed's target at t=0 is 0 (fadeIn starts at 0.9s) and
      // syncAudioVolume raises it from there.
      nasheedAudio.volume = 0;
      nasheedAudio.addEventListener('error', () => { nasheedAudioFailed = true; });
    }
    nasheedAudio.muted = muted;
    return nasheedAudio;
  }

  // rev(r58) item 2: the track that should sound in the current state —
  // the nasheed on the tour (unless it failed to load, then the hum
  // covers), the hum everywhere else. Gesture handlers play/pause
  // through this so a state change never leaves the wrong track running.
  function activeAudio() {
    const tour = appState === 'BELL_RING' || appState === 'PLAYING' || appState === 'PAUSED';
    if (tour) return nasheedAudioFailed ? ambienceAudio : nasheedAudio;
    return ambienceAudio;
  }
  function pauseAllAudio() {
    if (ambienceAudio && !ambienceAudio.paused) ambienceAudio.pause();
    if (nasheedAudio && !nasheedAudio.paused) nasheedAudio.pause();
  }

  function syncAudioVolume(t) {
    if (ambienceAudio) ambienceAudio.muted = muted;
    if (nasheedAudio) nasheedAudio.muted = muted;
    if (muted) {
      if (ambienceAudio) ambienceAudio.volume = 0;
      if (nasheedAudio) nasheedAudio.volume = 0;
      pauseAllAudio();
      return;
    }
    const tour = appState === 'BELL_RING' || appState === 'PLAYING' || appState === 'PAUSED';
    const fadeIn = smoothstep(0.9, 2.8, t);
    const fadeOut = 1 - smoothstep(TOTAL_DURATION - 3.2, TOTAL_DURATION - 0.2, t);
    const f = Math.max(0, Math.min(1, fadeIn * fadeOut));
    let humTarget = 0, nashTarget = 0;
    if (appState === 'ENVELOPE' || appState === 'IDLE' || appState === 'ENDED') {
      humTarget = HUM_VOL;
    } else if (tour) {
      // Nasheed failed: the hum IS the tour track — it stays continuous
      // from the bell (max(1 - fadeIn, f) never dips) and fades out at
      // the end like the nasheed would have.
      if (nasheedAudioFailed) humTarget = HUM_VOL * Math.max(1 - fadeIn, f);
      else { nashTarget = f * NASHEED_VOL; humTarget = HUM_VOL * (1 - fadeIn); }
    }
    // A zero target parks the track (paused); a live target resumes it
    // if a state change left it parked (scrub-back, replay, un-mute) —
    // the resume is guarded on sticky user activation, so it can never
    // fire before the first tap (no autoplay attempt, no console error).
    // rev(r58) item 2 (fix, found by the harness): the resume must NOT
    // fire while PAUSED — otherwise the tap-pause ('Jeda') is undone
    // on the very next frame (the nasheed's target stays 0.8 while the
    // tour is paused, so sync re-played it immediately) and pausing
    // the tour would never silence the music (R56 paused the hum).
    // The 'Putar' resume handler and the scrub-back path play the
    // tracks explicitly, so they are unaffected.
    const canResume = !!(navigator.userActivation && navigator.userActivation.hasBeenActive)
      && appState !== 'PAUSED';
    if (ambienceAudio) {
      ambienceAudio.volume = humTarget;
      if (humTarget === 0) { if (!ambienceAudio.paused) ambienceAudio.pause(); }
      else if (ambienceAudio.paused && canResume) ambienceAudio.play().catch(() => {});
    }
    if (nasheedAudio) {
      nasheedAudio.volume = nashTarget;
      if (nashTarget === 0) { if (!nasheedAudio.paused) nasheedAudio.pause(); }
      else if (nasheedAudio.paused && canResume) nasheedAudio.play().catch(() => {});
    }
  }

  // rev(r58) item 2: read-only probe for the verification harness (and
  // live debugging) — volumes + paused state per track, no control.
  window.__r58audio = () => ({
    state: appState, muted,
    hum: ambienceAudio ? { vol: +ambienceAudio.volume.toFixed(3), paused: ambienceAudio.paused, failed: ambienceAudioFailed } : null,
    nasheed: nasheedAudio ? { vol: +nasheedAudio.volume.toFixed(3), paused: nasheedAudio.paused, failed: nasheedAudioFailed } : null
  });

  let bellAnimAge = 0;
  let bellTriggerElapsed = 0;
  let lastMs = performance.now();
  // rev(r56) item 2: AUTO-BELL — after the door appears (IDLE) the bell
  // rings by itself after a 1.5s beat (so the door + title card read
  // first) and the tour starts. A tap on the bell / prompt skips the
  // wait. The R52 gate is unchanged: scroll/scrub stay locked until the
  // tour actually starts (PLAYING), whether by tap or by auto-bell.
  let autoBellTimer = null;
  function clearAutoBell() {
    if (autoBellTimer !== null) { clearTimeout(autoBellTimer); autoBellTimer = null; }
  }
  function scheduleAutoBell() {
    clearAutoBell();
    autoBellTimer = setTimeout(() => {
      autoBellTimer = null;
      if (appState === 'IDLE') triggerBellAndEnter();
    }, 600); // rev(r61) item 1c: was 1500 — the door sat open 1.5s before the bell rang (the 'nungguin bel' wait). 0.6s still reads as a door moment, then the bell rings.
  }

  updateSkipVisibility();

  function finishTourToEndSheet() {
    simTime = TOTAL_DURATION;
    appState = 'ENDED';
    clearAutoBell(); // rev(r56) item 2: never auto-ring after a skip.
    markVisited();
    updateSkipVisibility();
    doorUI.classList.add('hidden');
    if (envStage) envStage.style.display = 'none'; // rev(r40): a repeat visitor can skip during the envelope — hide it too.
    ambientControls.classList.remove('visible');
    gestureHint.classList.remove('show');
    stateToast.classList.remove('show'); // rev(r14): no stale "Jeda" on the end sheet.
    clearTimeout(toastTimer);
    endSheet.classList.remove('rising'); endSheetRising = false; // rev(r60) item 4: the rise is over — the canonical 'visible' state takes over (opacity stays 1, no jump)
    endSheet.classList.add('visible');
    // rev(r58) item 2: the nasheed ends with the tour (its fade-out
    // reaches 0 just before TOTAL_DURATION); the HUM returns on the end
    // sheet at HUM_VOL. syncAudioVolume owns the volumes from here —
    // this just (re)starts the hum (it was parked once its tour target
    // hit 0) and parks the nasheed.
    if (nasheedAudio && !nasheedAudio.paused) nasheedAudio.pause();
    if (!muted) { const h = ensureAmbience(); if (h) h.play().catch(() => {}); }
  }

  btnSkip.addEventListener('click', e => {
    e.stopPropagation();
    finishTourToEndSheet();
  });

  function triggerBellAndEnter() {
    if (appState !== 'IDLE') return;
    clearAutoBell(); // rev(r56) item 2: a manual tap skips the auto wait.
    appState = 'BELL_RING';
    bellTriggerElapsed = 0;
    bellAnimAge = 0.001;
    playBrassBellSound();
    // rev(r58) item 2: pre-warm the NASHEED at the bell (the hum is
    // already playing since the envelope opened; the tour track starts
    // here). The BELL_RING->PLAYING hook below restarts it at t=0 if
    // this play() was refused.
    if (!muted) { const a = ensureNasheed(); if (a) a.play().catch(() => {}); }
    bellHotspot.style.pointerEvents = 'none';
    bellPrompt.style.pointerEvents = 'none';
  }

  bellHotspot.addEventListener('click', triggerBellAndEnter);
  bellPrompt.addEventListener('click', triggerBellAndEnter);
  bellPrompt.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerBellAndEnter();
    }
  });

  btnMute.addEventListener('click', e => {
    e.stopPropagation();
    muted = !muted;
    btnMute.textContent = muted ? '🔇' : '🔊';
    if (audioCtx) {
      try { muted ? audioCtx.suspend() : audioCtx.resume(); } catch (_) {}
    }
    // rev(r58) item 2: mute silences BOTH tracks; un-mute resumes the
    // active one for the current state (syncAudioVolume owns the
    // volumes, so resuming the active track is enough — the crossfade
    // half is resumed by the per-frame loop guard).
    ensureAmbience(); ensureNasheed();
    if (muted) {
      if (ambienceAudio) ambienceAudio.muted = true;
      if (nasheedAudio) nasheedAudio.muted = true;
      pauseAllAudio();
      showToast('Suara Dimatikan');
    } else {
      if (ambienceAudio) ambienceAudio.muted = false;
      if (nasheedAudio) nasheedAudio.muted = false;
      syncAudioVolume(simTime);
      const a = activeAudio(); if (a) a.play().catch(() => {});
      showToast('Suara Aktif');
    }
  });

  // =========================================================================
  // 10. SMOOTH KINETIC SCROLL + SWIPE + INTERACTIVE SCRUBBER
  // =========================================================================
  let touchStartY = null;
  let touchStartX = null;
  let touchLastY = null;
  let touchLastX = null;
  let touchLastMs = 0;
  let touchMoved = false;
  let scrubVelocity = 0;
  let inspectYawOffset = 0;

  function applySimDelta(deltaSec) {
    inspectYawOffset = 0;
    simTime = Math.max(1.8, Math.min(TOTAL_DURATION, simTime + deltaSec));
    // rev(r60) item 4: scrubbing back out of the outro window hides the
    // rising sheet again (it only fades in while the tour plays forward
    // into the last 1.4s).
    if (simTime < TOTAL_DURATION - 1.4 && endSheetRising) { endSheetRising = false; endSheet.classList.remove('rising'); }
    if (simTime >= TOTAL_DURATION && appState !== 'ENDED') {
      scrubVelocity = 0;
      finishTourToEndSheet();
    } else if (simTime < TOTAL_DURATION && appState === 'ENDED') {
      endSheet.classList.remove('visible');
      endSheet.classList.remove('rising'); endSheetRising = false; // rev(r60) item 4
      appState = 'PAUSED';
      // rev(r14): scrubbing back from the end sheet re-enters a pause, so
      // restore the persistent "Jeda" label. rev(r15): the gesture hint is
      // intro-only (tour start, 4.8s) and is NOT re-shown here.
      showToast('Jeda', true);
      ambientControls.classList.add('visible');
      updateSkipVisibility();
      // rev(r58) item 2: scrubbing back re-enters the tour — resume the
      // tour track (the nasheed, or the hum if it failed). A scrub is a
      // user gesture, so play() is allowed; syncAudioVolume owns the
      // volume from here.
      if (!muted) {
        const a = nasheedAudioFailed ? ensureAmbience() : ensureNasheed();
        if (a) a.play().catch(() => {});
      }
    }
  }

  stageWrap.addEventListener('wheel', e => {
    // rev(r52): the tour is LOCKED until the bell is rung — a scroll
    // before that (ENVELOPE / IDLE / BELL_RING) must do nothing. Only
    // IDLE/BELL_RING were blocked before, so a swipe during the
    // envelope opening advanced simTime behind the cover; the door then
    // appeared with the camera already deep in R1 (door + bell
    // invisible, Tap! prompt projected off the bell) and the view
    // looked stuck. PLAYING/PAUSED scrub; ENDED keeps scrub-back.
    // rev(r56) item 2: the gate is now 'the tour auto-starts after the
    // envelope' — the bell rings itself 1.5s after IDLE, so the lock
    // only ever lasts through the envelope + that short beat; the
    // allowlist itself (PLAYING|PAUSED|ENDED) is unchanged.
    if (appState !== 'PLAYING' && appState !== 'PAUSED' && appState !== 'ENDED') return;
    if (e.target.closest('.wishes-list, .end-panel')) return;
    e.preventDefault();
    const clampedDelta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120);
    applySimDelta(clampedDelta * 0.0055);
  }, { passive: false });

  stageWrap.addEventListener('touchstart', e => {
    if (appState !== 'PLAYING' && appState !== 'PAUSED' && appState !== 'ENDED') return; // rev(r52): locked until the bell (see wheel gate above)
    if (e.target.closest('.wishes-list, .end-panel, input, textarea, select, #moment-thread, button')) return;
    touchStartY = touchLastY = e.touches[0].clientY;
    touchStartX = touchLastX = e.touches[0].clientX;
    touchLastMs = performance.now();
    touchMoved = false;
    scrubVelocity = 0;
  }, { passive: true });

  stageWrap.addEventListener('touchmove', e => {
    if (touchStartY === null) return;
    if (e.target.closest('.wishes-list, .end-panel, input, textarea, select, #moment-thread')) return;
    const cy = e.touches[0].clientY;
    const cx = e.touches[0].clientX;
    const totalDy = touchStartY - cy;
    const totalDx = touchStartX - cx;
    if (!touchMoved && Math.abs(totalDy) < 10 && Math.abs(totalDx) < 10) return;
    touchMoved = true;

    const dy = touchLastY - cy;
    const dx = touchLastX - cx;
    const delta = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
    const stepSec = delta * 0.015;
    applySimDelta(stepSec);

    const now = performance.now();
    const elapsed = Math.max(0.008, (now - touchLastMs) / 1000);
    scrubVelocity = Math.max(-8.0, Math.min(8.0, (stepSec / elapsed) * 0.55));
    touchLastY = cy;
    touchLastX = cx;
    touchLastMs = now;
  }, { passive: true });

  stageWrap.addEventListener('touchend', () => {
    touchStartY = touchLastY = null;
    touchStartX = touchLastX = null;
  });

  let scrubbingThread = false;
  let snapCameraLook = false;
  function scrubFromClientY(clientY) {
    inspectYawOffset = 0;
    const rect = threadTrack.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    simTime = 1.8 + ratio * (TOTAL_DURATION - 1.8);
    scrubVelocity = 0;
    snapCameraLook = true;
  }
  if (threadTrack) {
    threadTrack.parentElement.addEventListener('pointerdown', e => {
      if (appState !== 'PLAYING' && appState !== 'PAUSED' && appState !== 'ENDED') return; // rev(r52): locked until the bell (see wheel gate above)
      e.stopPropagation();
      scrubbingThread = true;
      scrubFromClientY(e.clientY);
    });
    window.addEventListener('pointermove', e => {
      if (!scrubbingThread) return;
      scrubFromClientY(e.clientY);
    });
    window.addEventListener('pointerup', () => { scrubbingThread = false; });
  }

  stageWrap.addEventListener('click', e => {
    if (appState !== 'PLAYING' && appState !== 'PAUSED') return;
    if (touchMoved) { touchMoved = false; return; }
    if (e.target.closest('button, a, input, textarea, select, form, #door-ui, #end-sheet, #moment-thread')) return;

    setPointer(e.clientX, e.clientY);
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects([btnMaps3D.mesh, btnCopy3D.mesh]);
    if (hits.length) {
      const hitObj = hits[0].object;
      if (hitObj === btnMaps3D.mesh) {
        window.open(MAPS_URL, '_blank', 'noopener,noreferrer');
        return;
      }
      if (hitObj === btnCopy3D.mesh) {
        handleCopyRek(endCopyBtn);
        return;
      }
    }

    // rev(r58) item 2: pause/resume BOTH tracks — the per-frame
    // syncAudioVolume owns which one is audible (volumes), so pausing
    // both on 'Jeda' and resuming both on 'Putar' can never leave the
    // wrong track running (or the right one silent after a scrub).
    if (appState === 'PLAYING') {
      appState = 'PAUSED';
      showToast('Jeda', true); // rev(r14): sticky — "Jeda" stays for the whole pause.
      pauseAllAudio();
    } else {
      appState = 'PLAYING';
      showToast('Putar'); // transient 1.2s, then hides (resume feedback).
      if (!muted) {
        const h = ensureAmbience(); if (h) h.play().catch(() => {});
        const n = ensureNasheed(); if (n) n.play().catch(() => {});
      }
    }
  });

  document.getElementById('btn-replay').addEventListener('click', () => {
    endSheet.classList.remove('visible');
    endSheet.classList.remove('rising'); endSheetRising = false; // rev(r60) item 4
    doorPreSwing = 0; doorIntroDolly = 0; // rev(r60) item 2: the replay door starts closed again
    simTime = 0;
    scrubVelocity = 0;
    inspectYawOffset = 0;
    appState = 'IDLE';
    bellAnimAge = 0;
    scheduleAutoBell(); // rev(r56) item 2: replay also auto-rings the bell.
    markVisited();
    updateSkipVisibility();
    stageWrap.classList.remove('mode-dark');
    doorUI.classList.remove('hidden');
    bellHotspot.style.pointerEvents = 'auto';
    bellPrompt.style.pointerEvents = 'auto';
    ambientControls.classList.remove('visible');
    gestureHint.classList.remove('show');
    stateToast.classList.remove('show'); // rev(r14): no stale "Jeda" on replay.
    clearTimeout(toastTimer);
    // rev(r58) item 2: replay parks BOTH tracks and resets them; the
    // hum restarts for the door moment (IDLE is hum territory) and the
    // nasheed restarts at the bell (its pre-warm), exactly like a fresh
    // visit.
    pauseAllAudio();
    if (ambienceAudio) ambienceAudio.currentTime = 0;
    if (nasheedAudio) nasheedAudio.currentTime = 0;
    if (!muted) { const h = ensureAmbience(); if (h) h.play().catch(() => {}); }
  });

  const endCopyBtn = document.getElementById('end-copy-rek');
  if (endCopyBtn) {
    endCopyBtn.addEventListener('click', () => handleCopyRek(endCopyBtn));
  }

  // =========================================================================
  // 11. RSVP & WISHES + LIVE CALENDAR D-DAY REFRESH
  // =========================================================================
  const rsvpForm = document.getElementById('rsvp-form');
  const rsvpName = document.getElementById('rsvp-name');
  const rsvpStatus = document.getElementById('rsvp-status');
  const rsvpWish = document.getElementById('rsvp-wish');
  const wishesList = document.getElementById('wishes-list');

  if (guestName && guestName.trim()) rsvpName.value = guestName.trim();

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  function loadWishes() {
    try { return JSON.parse(localStorage.getItem(WISHES_KEY) || '[]'); } catch (_) { return []; }
  }

  function saveWishes(list) {
    try { localStorage.setItem(WISHES_KEY, JSON.stringify(list)); } catch (_) {}
  }

  // rev(r56) item 9: wishes pagination — 5 per page, newest first.
  // Each wish shows the sender's name + an attendance badge (Hadir /
  // Tidak Hadir, derived from the RSVP status) + the time it was sent
  // + the message, with prev/next + page numbers below. Frontend only:
  // wishes stay localStorage-based, the RSVP form + WhatsApp flow +
  // name prefill + replay are untouched.
  const WISHES_PER_PAGE = 5;
  let wishesPage = 0;
  const wishesPager = document.getElementById('wishes-pager');
  function wishBadge(status) {
    // RSVP statuses are 'Hadir (...)' / 'Berhalangan Hadir' — the badge
    // shows the attendance verdict only: Hadir (gold) / Tidak Hadir (muted).
    const hadir = String(status || '').indexOf('Hadir') === 0;
    return `<span class="wish-badge${hadir ? '' : ' absent'}">${hadir ? 'Hadir' : 'Tidak Hadir'}</span>`;
  }
  function wishTime(ts) {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' +
        d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    } catch (_) { return ''; }
  }
  function renderWishes() {
    const items = loadWishes();
    const pages = Math.max(1, Math.ceil(items.length / WISHES_PER_PAGE));
    wishesPage = Math.max(0, Math.min(wishesPage, pages - 1));
    if (!items.length) {
      wishesList.innerHTML = `<div class="wish-item" style="opacity:0.7;">Jadilah yang pertama menuliskan doa restu untuk Dina &amp; Zulfan.</div>`;
      if (wishesPager) wishesPager.innerHTML = '';
      return;
    }
    const pageItems = items.slice(wishesPage * WISHES_PER_PAGE, (wishesPage + 1) * WISHES_PER_PAGE);
    wishesList.innerHTML = pageItems.map((w, idx) => {
      const canDelete = Boolean(w.ownerId && w.ownerId === myOwnerId);
      const wid = w.id || `${w.ts || idx}`;
      const when = wishTime(w.ts);
      return `
        <div class="wish-item">
          <div class="wish-head">
            <div class="wish-name">${escapeHtml(w.name)} ${wishBadge(w.status)}</div>
            ${canDelete ? `<button type="button" class="wish-del-btn" data-del-id="${escapeHtml(wid)}" aria-label="Hapus ucapan">Hapus</button>` : ''}
          </div>
          <div class="wish-time">${when ? escapeHtml(when) + ' · ' : ''}${escapeHtml(w.status)}</div>
          <div class="wish-msg">${escapeHtml(w.wish)}</div>
        </div>
      `;
    }).join('');
    if (wishesPager) {
      wishesPager.innerHTML = `
        <button type="button" class="wishes-page-btn" data-page-prev ${wishesPage === 0 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹ Sebelumnya</button>
        <span class="wishes-page-num">Hal ${wishesPage + 1} dari ${pages}</span>
        <button type="button" class="wishes-page-btn" data-page-next ${wishesPage >= pages - 1 ? 'disabled' : ''} aria-label="Halaman berikutnya">Berikutnya ›</button>`;
    }
  }
  renderWishes();

  if (wishesPager) {
    wishesPager.addEventListener('click', e => {
      const btn = e.target.closest('.wishes-page-btn');
      if (!btn || btn.disabled) return;
      if (btn.hasAttribute('data-page-prev')) wishesPage = Math.max(0, wishesPage - 1);
      if (btn.hasAttribute('data-page-next')) wishesPage = wishesPage + 1;
      renderWishes();
    });
  }

  wishesList.addEventListener('click', e => {
    const delBtn = e.target.closest('.wish-del-btn');
    if (!delBtn) return;
    const delId = delBtn.getAttribute('data-del-id');
    const updated = loadWishes().filter((w, idx) => {
      const wid = w.id || `${w.ts || idx}`;
      const isMine = w.ownerId && w.ownerId === myOwnerId;
      return !(isMine && String(wid) === delId);
    });
    saveWishes(updated);
    renderWishes();
    showToast('Ucapan Dihapus');
  });

  rsvpForm.addEventListener('submit', e => {
    e.preventDefault();
    const name = rsvpName.value.trim();
    const status = rsvpStatus.value;
    const wish = rsvpWish.value.trim();
    if (!name || !wish) return;
    const list = loadWishes();
    const id = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    list.unshift({ id, ownerId: myOwnerId, name, status, wish, ts: Date.now() });
    saveWishes(list);
    rsvpWish.value = '';
    wishesPage = 0; // rev(r56) item 9: a new wish lands on page 1 (newest first).
    renderWishes();
    showToast('Ucapan Tersimpan');
  });

  document.getElementById('btn-wa-rsvp').addEventListener('click', () => {
    const name = rsvpName.value.trim() || 'Tamu Undangan';
    const status = rsvpStatus.value;
    const wish = rsvpWish.value.trim() || 'Selamat menempuh hidup baru Dina & Zulfan, semoga sakinah mawaddah warahmah.';
    const text = `Assalamu'alaikum Dina & Zulfan,\nSaya ${name} (${status}).\nDoa & ucapan: ${wish}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  });
  // =========================================================================
  // rev(r16): end-card countdown + detail toggle + RSVP CTA.
  // =========================================================================
  const endCountdownEl = document.getElementById('end-countdown-numbers');
  function updateEndCountdown() {
    if (!endCountdownEl) return;
    const diff = Math.max(0, WEDDING_TARGET_MS - Date.now());
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    endCountdownEl.textContent =
      `${d} HARI · ${String(h).padStart(2, '0')} JAM · ${String(m).padStart(2, '0')} MENIT · ${String(s).padStart(2, '0')} DETIK`;
  }
  updateEndCountdown();
  setInterval(updateEndCountdown, 1000);

  // =========================================================================
  // rev(r19): INERTIAL SMOOTH SCROLL ("agak berat") — end sheet + fallback.
  // Wheel/trackpad input glides toward its target with exponential
  // smoothing (time constant ~90 ms), so scrolling feels weighty instead
  // of stepping. Touch scrolling is NEVER intercepted: there are no touch
  // listeners that preventDefault — native touch momentum runs untouched,
  // and a touchstart only cancels an in-flight wheel glide so the two
  // never fight. Keyboard scrolling also cancels a glide. One shared rAF
  // loop drives every registered container and stops when idle.
  // Programmatic scrolls go through the same loop (one animation
  // authority) instead of native scrollIntoView({smooth}).
  // =========================================================================
  const INERTIAL_TAU_MS = 90;        // easing time constant — the "weight"
  const INERTIAL_SNAP_PX = 0.5;      // settle threshold
  const INERTIAL_WHEEL_MAX_PX = 240; // per-event wheel-delta clamp
  // Users who prefer reduced motion get native scrolling, no glide.
  const INERTIAL_ENABLED = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const inertialState = new Map(); // el -> { target, current, active }
  let inertialRafId = 0;
  let inertialLastNow = 0;

  function inertialMaxScroll(el) {
    return Math.max(0, el.scrollHeight - el.clientHeight);
  }

  function inertialTick(now) {
    const dt = Math.min(50, Math.max(1, now - inertialLastNow)); // ms, clamped
    inertialLastNow = now;
    const k = 1 - Math.exp(-dt / INERTIAL_TAU_MS);
    let anyActive = false;
    inertialState.forEach((st, el) => {
      if (!st.active) return;
      if (Math.abs(el.scrollTop - st.current) > 1) {
        // Something else moved the scroll position mid-glide (touch
        // momentum, keyboard, layout clamp) — yield: cancel the glide
        // and re-sync to the live position instead of fighting it.
        st.active = false;
        st.target = st.current = el.scrollTop;
        return;
      }
      st.target = Math.max(0, Math.min(inertialMaxScroll(el), st.target)); // re-clamp (layout may have changed)
      st.current += (st.target - st.current) * k;
      if (Math.abs(st.target - st.current) < INERTIAL_SNAP_PX) {
        st.current = st.target;
        st.active = false;
      }
      el.scrollTop = st.current;
      st.current = el.scrollTop; // adopt the browser-clamped value
      if (st.active) anyActive = true;
    });
    if (anyActive) {
      inertialRafId = requestAnimationFrame(inertialTick);
    } else {
      inertialRafId = 0;
    }
  }

  function inertialEnsureLoop() {
    if (!inertialRafId) {
      inertialLastNow = performance.now();
      inertialRafId = requestAnimationFrame(inertialTick);
    }
  }

  // Yield to native scrolling (touch / keyboard): stop the glide and
  // re-sync the target to the live scroll position.
  function inertialCancel(el) {
    const st = inertialState.get(el);
    if (!st) return;
    st.active = false;
    st.target = st.current = el.scrollTop;
  }

  // Programmatic smooth scroll through the same inertial loop.
  function inertialGlideTo(el, targetTop) {
    const st = inertialState.get(el);
    if (!st || !INERTIAL_ENABLED) { el.scrollTop = targetTop; return; } // not registered / reduced motion: direct set
    st.target = Math.max(0, Math.min(inertialMaxScroll(el), targetTop));
    st.current = el.scrollTop;
    st.active = true;
    inertialEnsureLoop();
  }

  function attachInertialScroll(el) {
    if (!el || inertialState.has(el) || !INERTIAL_ENABLED) return;
    inertialState.set(el, { target: 0, current: 0, active: false });
    el.addEventListener('wheel', e => {
      const st = inertialState.get(el);
      // A nested inertial scroller that already handled this event stopped
      // propagation, so reaching here means it is ours — or it bubbled up
      // from a nested scroller that was at its limit (native chaining).
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;                    // lines -> px
      else if (e.deltaMode === 2) dy *= el.clientHeight;  // pages -> px
      dy = Math.max(-INERTIAL_WHEEL_MAX_PX, Math.min(INERTIAL_WHEEL_MAX_PX, dy));
      const max = inertialMaxScroll(el);
      const canScroll = (dy < 0 && el.scrollTop > 0) || (dy > 0 && el.scrollTop < max);
      if (!canScroll) return; // at the limit: let it bubble (native chaining)
      e.preventDefault();
      e.stopPropagation();
      if (!st.active) { st.target = el.scrollTop; st.current = el.scrollTop; }
      st.target = Math.max(0, Math.min(max, st.target + dy));
      st.active = true;
      inertialEnsureLoop();
    }, { passive: false });
    // Touch: never intercepted — just cancel any in-flight wheel glide so
    // native touch momentum takes over cleanly.
    el.addEventListener('touchstart', () => inertialCancel(el), { passive: true });
    // Keyboard scroll keys: same — cancel the glide, let native take over.
    el.addEventListener('keydown', e => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) inertialCancel(el);
    });
  }

  // Attach the inertial treatment to every scrollable surface.
  attachInertialScroll(document.getElementById('end-card-scroll'));
  document.querySelectorAll('.wishes-list').forEach(attachInertialScroll);
  attachInertialScroll(document.getElementById('webgl-fallback'));

  // "Lihat Detail Acara" toggles the detail section below the summary card.
  // Default expanded (aria-expanded=true): everything that used to be visible
  // stays visible; collapsing is the guest's choice.
  const endDetail = document.getElementById('end-detail');
  const detailsToggle = document.getElementById('btn-details');
  function setDetailOpen(open) {
    if (!endDetail || !detailsToggle) return;
    endDetail.classList.toggle('is-collapsed', !open);
    detailsToggle.classList.toggle('is-collapsed', !open);
    detailsToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (detailsToggle) {
    detailsToggle.addEventListener('click', () => {
      if (!endDetail) return;
      setDetailOpen(endDetail.classList.contains('is-collapsed'));
    });
  }

  // "Konfirmasi Kehadiran" opens the RSVP form: expand the detail section
  // if collapsed, scroll the pinned card's inner container to the form,
  // focus the name field.
  const rsvpCta = document.getElementById('btn-rsvp-cta');
  if (rsvpCta) {
    rsvpCta.addEventListener('click', () => {
      setDetailOpen(true);
      // rev(r19): glide via the inertial loop (one animation authority) —
      // replaces scrollIntoView({smooth}), which would fight the loop.
      const scroller = document.getElementById('end-card-scroll');
      if (scroller && rsvpForm) {
        const c = scroller.getBoundingClientRect();
        const r = rsvpForm.getBoundingClientRect();
        inertialGlideTo(scroller, scroller.scrollTop + (r.top - c.top));
      }
      rsvpName.focus({ preventScroll: true });
    });
  }



  // =========================================================================
  // 11B. ARCHITECTURAL SECTION HUD + QUICK SECTION JUMP MENU (HYBRID V4)
  // =========================================================================
  const VENUE_SECTIONS = [
    { key: 'sec-arrum', tStart:  2.5, tEnd:  9.5,  kicker: 'Ruang I · Conservatory Terang', title: 'QS. Ar-Rum : 21', body: 'Pondasi ketenteraman, cinta & kasih sayang.', dark: false },
    // rev(r56) item 5: the 'The Bride & Groom' / 'Sabtu, 14 Agustus 2027
    // · OLA SPACE.' bubble (sec-akad, 9.5-17.5) is DELETED entirely at
    // the user's request — no bubble shows at the bride/groom station
    // anymore (like sec-thresh / sec-kasih, which already hide it). The
    // 3D title card (couple names in the room) and the camera station
    // are untouched — only the floating bubble text goes.
    { key: 'sec-thresh', tStart: 15.5, tEnd: 19.9,  kicker: 'Ambang Pintu',                 title: 'Doa & Restu', body: 'Kehadiran dan doa restu Anda adalah karunia terbaik.', dark: false },
    { key: 'sec-gal1', tStart: 19.9, tEnd: 25.9,  kicker: 'Ruang II · Our Moments (1/4)', title: 'Walking Drums', body: 'Dari perkenalan sederhana hingga bukber pertama berenam.', dark: true },
    { key: 'sec-gal2', tStart: 25.9, tEnd: 30.9,  kicker: 'Ruang II · Our Moments (2/4)', title: 'Surat Jl. Opak', body: 'Plot twist: dari kampus UC & Tunjungan ke pesan pertama Jopi.', dark: true },
    { key: 'sec-gal3', tStart: 30.9, tEnd: 35.9,  kicker: 'Ruang II · Our Moments (3/4)', title: 'Jaga Jarak', body: 'Menjaga jarak dalam doa, belajar bertumbuh bersama waktu.', dark: true },
    { key: 'sec-gal4', tStart: 35.9, tEnd: 40.9,  kicker: 'Ruang II · Our Moments (4/4)', title: 'Lamaran · 25 Okt 2026', body: 'Plot twist: pulang haji membawa restu hingga mengikat niat.', dark: true },
    { key: 'sec-savedate', tStart: 40.9, tEnd: 46.9,  kicker: 'Ruang II · Paviliun Utama',    title: 'Save The Date', body: 'Sabtu, 14 Agustus 2027 · Menuju hari bahagia.', dark: true },
    { key: 'sec-resepsi', tStart: 46.9, tEnd: 52.4,  kicker: 'Ruang II · Sayap Resepsi',     title: 'OLA SPACE Surabaya', body: 'The GreenLake ClubHouse · 16.30–18.30 WIB.', dark: true },
    { key: 'sec-kasih', tStart: 52.4, tEnd: 57.9,  kicker: 'Ruang II · Tanda Kasih',       title: 'Bank Mandiri', body: '1410019016658 a.n. Fitria Surya Madina Nasution.', dark: true },
    // rev(r56) item 8: sec-closing (62.0-73.0, 'Terima Kasih') DELETED
    // with the closing station — the tour goes Kasih -> finale directly.
    { key: 'sec-finale', tStart: 64.0, tEnd: 68.7,  kicker: 'Finale · Langit Bintang',      title: 'Dina & Zulfan', body: 'Melangkah bersama menuju sakinah, mawaddah, dan rahmah.', dark: true } // rev(r61) item 6: was 57.9 — the bubble showed for ~5.4s of corridor transit before the portal (crossed ~63.3, dwell 64.5). Now it starts inside the finale, just as the finale card fades in [64.2, 65.2]. 57.9-64.0 shows no bubble (the transit).
  ];

  let activeBubbleKey = '';
  // rev(r56) item 3: scrims ON for the WHOLE tour (PLAYING/PAUSED), from
  // start to finish — driven ONLY by appState, never toggled per moment,
  // per section or per bubble, and with NO exception for the R1 photo or
  // the finale (the user asked those exceptions NOT to be used). This
  // runs every frame from renderFrame so the scrims cannot be left in a
  // stale state by any bubble/section transition.
  function syncScrims() {
    const on = appState === 'PLAYING' || appState === 'PAUSED';
    if (bubbleScrim) bubbleScrim.classList.toggle('is-visible', on);
    if (topScrim) topScrim.classList.toggle('is-visible', on);
  }
  function updateStoryBubble(tSec) {
    if (!storyBubble) return;
    if (appState === 'IDLE' || appState === 'BELL_RING' || appState === 'ENDED') {
      activeBubbleKey = '';
      storyBubble.classList.add('is-hidden'); storyBubble.classList.remove('is-active');
      storyBubble.style.opacity = '0'; return;
    }
    const sec = VENUE_SECTIONS.find(s => tSec >= s.tStart && tSec < s.tEnd);
    // rev(r59) item 1: sec-resepsi hides its bubble too — the bubble
    // ('OLA SPACE Surabaya' + the address) duplicates the Schedule
    // frame's own content and hangs below the frame; Kasih already hides
    // its bubble, so Schedule now matches (no text below either frame).
    if (!sec || sec.key === 'sec-thresh' || sec.key === 'sec-kasih' || sec.key === 'sec-resepsi') {
      activeBubbleKey = '';
      storyBubble.classList.add('is-hidden'); storyBubble.classList.remove('is-active');
      storyBubble.style.opacity = '0'; return;
    }
    if (activeBubbleKey !== sec.key) {
      activeBubbleKey = sec.key;
      storyBubble.dataset.chapter = sec.key;
      // rev(legibility): bubble text is cream in EVERY chapter. In M1 it was dark
      // espresso (#3A2B1E) with a cream halo that dissolved the glyphs into the
      // light walls/flowers — the user reported it almost invisible. The dark
      // scrim + dark shadow only work with light text, so M1 now matches M2.
      storyBubble.classList.toggle('is-dark-chapter', true);
      storyBubble.style.setProperty('--bubble-fg', '#FAF6EE');
      storyBubble.style.setProperty('--bubble-accent', '#E9C97B');
      bubbleTitle.textContent = sec.title;
      bubbleBody.textContent = sec.body;
      bubbleMonogram.src = 'assets/monogram_dz_gold.png';
    }
    const rm = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
    const fadeIn = smoothstep(sec.tStart, sec.tStart + 0.40, tSec);
    const fadeOut = 1 - smoothstep(sec.tEnd - 0.35, sec.tEnd, tSec);
    const op = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
    storyBubble.classList.remove('is-hidden'); storyBubble.classList.add('is-active');
    storyBubble.style.opacity = op.toFixed(3);
    storyBubble.style.transform = rm ? 'none' : 'none';
  }

  // rev(r31): the font mix is BY DESIGN — the whole build uses exactly three
  // families (Cormorant Garamond for body/data, Alex Brush for script display
  // names, Amiri for the Arabic verse; the DOM uses the same three) and every
  // canvas text plane is re-baked after document.fonts.ready (dynamicCanvases).
  // The user asked whether the different styles mean the fonts had not rendered
  // yet: no — the Kasih screenshot shows real Cormorant (old-style figures,
  // italic body). The one real gap was the preload list: the italic 500/600
  // and upright 500 Cormorant faces used by the Kasih intro and the QS verse
  // were never explicitly loaded (they load lazily on first
  // canvas use), so the fonts.ready redraw could in principle bake before
  // they arrived. They are now preloaded like the other faces.
  // rev(r58) item 5: the fonts gate, HARDENED. The old code loaded the
  // faces and re-baked on document.fonts.ready — but the Google Fonts
  // stylesheet loads ASYNC (media=print -> all, see index.html), so
  // the load() calls could run BEFORE the @font-face rules existed and
  // resolve empty; fonts.ready then resolved with FALLBACK faces and
  // the Kasih/Schedule canvases stayed fallback-baked (the calendar
  // self-healed via its 1s redraw; Kasih/Schedule never re-baked —
  // that is the bug as the user saw it). Now: (1) the needed faces are
  // verified with document.fonts.check() before the gate opens; (2) if
  // any face is missing, the loads are RETRIED (up to 3x, 800ms apart
  // — a retry after the stylesheet lands finds the rules and fetches);
  // (3) a hard 6s deadline still opens the gate (graceful offline
  // fallback — a slow/blocked font fetch must never brick the
  // invitation) with a final re-bake attempt; (4) a one-time late
  // re-bake on window 'load' (+1s) covers a stylesheet that lands
  // after the gate opened — but ONLY while the tour is still before
  // the wing stations (simTime < 36), so no texture ever swaps on
  // screen (a re-bake after the tour starts would visibly pop the
  // Kasih/Schedule glyphs mid-dwell). Also fixed: the Kasih italic
  // line uses italic 500, but the Google Fonts URL never requested
  // the italic-500 face (only 1,400 and 1,600) — the browser
  // synthesised oblique instead of the true italic. index.html now
  // requests 1,500 as well.
  const FONT_FACES = [
    '400 84px "Alex Brush"',
    '500 44px "Cormorant Garamond"',
    '500 italic 44px "Cormorant Garamond"',
    '600 44px "Cormorant Garamond"',
    '600 italic 44px "Cormorant Garamond"',
    '700 44px "Cormorant Garamond"',
    '700 76px "Amiri"'
  ];
  function fontsCheckAll() {
    try { return FONT_FACES.every(f => document.fonts.check(f)); } catch (_) { return true; }
  }
  // rev(r58) item 5 (hardening, found by the harness): check() alone
  // CANNOT be trusted — when the Google Fonts stylesheet has not
  // arrived at all there is no @font-face rule for the family, and
  // check() returns TRUE for a missing family (it falls back to the
  // system serif, which is "available"). The gate must ALSO see the
  // families actually present in the FontFaceSet before it believes
  // the fonts are ready; otherwise a slow/failed stylesheet opens the
  // gate instantly and the canvases bake with fallback glyphs. (The
  // lace fonts 'GV'/'CG' are local files and do NOT count — they are
  // different families.) If the families never appear, the 6s deadline
  // below still opens the gate (graceful offline fallback).
  function fontsFamiliesPresent() {
    try {
      const fams = new Set([...document.fonts].map(f => f.family));
      return ['Cormorant Garamond', 'Alex Brush', 'Amiri'].every(f => fams.has(f));
    } catch (_) { return true; }
  }
  function rebakeFonts() { dynamicCanvases.forEach(fn => fn()); }
  function settleFonts() {
    rebakeFonts();
    if (!fontsReady) { fontsReady = true; checkSceneReady(); }
  }
  function tryFonts(attempt) {
    Promise.allSettled(FONT_FACES.map(f => document.fonts.load(f)))
      .then(() => document.fonts.ready)
      .then(() => {
        // Retry until the 6s deadline, not just 3 attempts: a stylesheet
        // arriving at 3-5s (slow connection) must still be waited for —
        // stopping at attempt 3 (~2.4s) would open the gate with
        // fallback glyphs while the fonts were still on their way.
        if ((fontsCheckAll() && fontsFamiliesPresent()) || performance.now() - fontsT0 > 6000) { settleFonts(); return; }
        setTimeout(() => tryFonts(attempt + 1), 800);
      })
      .catch(() => settleFonts());
  }
  const fontsT0 = performance.now();
  if (document.fonts) {
    tryFonts(0);
    // Hard deadline: never brick the invitation on a slow/blocked font
    // fetch — open the gate with whatever faces arrived (fallback glyphs).
    setTimeout(() => { if (!fontsReady) settleFonts(); }, 6000);
    // Late-arrival safety net (see the note above for the simTime guard).
    window.addEventListener('load', () => {
      setTimeout(() => { if (fontsCheckAll() && fontsFamiliesPresent() && simTime < 36) rebakeFonts(); }, 1000);
    });
  }
  setInterval(() => { if (m2Group.visible) calendarMirrorCue.redraw(); }, 1000);

  // =========================================================================
  // 13. RENDER & ANIMATION LOOP
  // =========================================================================
  const bellProjVec = new THREE.Vector3();
  const bellSizeVec = new THREE.Vector3(); // fix(bell): temp for body projection
  const smoothLookVec = new THREE.Vector3(0, 0, -10);
  const rotatedLookVec = new THREE.Vector3();
  let lastDdayRedrawMs = 0;
  let lastScribbleRedrawMs = 0;

  function renderFrame(nowMs, dt) {
    const wc = nowMs * 0.001;
    calAnimPhase = wc;

    let bellAngle = prefersReducedMotion ? 0 : Math.sin(wc * 1.4) * 0.025;
    if (bellAnimAge > 0 && bellAnimAge < 3.8) {
      bellAnimAge += dt;
      if (!prefersReducedMotion) bellAngle += Math.sin(bellAnimAge * 11.2) * Math.exp(-bellAnimAge * 1.05) * 0.46;
    }
    bellPivot.rotation.z = bellAngle;

    const pose = sampleCamera(simTime);
    const temp = sampleChapterTemp(simTime);
    if (prefersReducedMotion && pose.focalKey && pose.focalKey !== lastReducedFocalKey) {
      if (lastReducedFocalKey !== '') triggerReducedMotionCrossfade(temp.bg);
      lastReducedFocalKey = pose.focalKey;
    } else if (!prefersReducedMotion) {
      lastReducedFocalKey = '';
    }

    camera.position.set(pose.x, pose.y, pose.z + doorIntroDolly); // rev(r60) item 2: letter-phase dolly-in (2.5 -> 0; exactly 0 outside the transition)
    // rev(r39): R1 WIDE VIEW — FOV 64 deg while in R1 (t <= 22.6), easing
    // to the tuned 54 deg by gallery-1 (t 25.2) so R2 keeps its framing.
    // The ease happens during the wall transit + backdrop dissolve, when
    // the forward dolly masks the zoom. FOV 64 is a moderate wide angle,
    // not fisheye (see verify_r39.py). Combined with the pulled-back R1
    // keyframes above. The camera is created at 54; this overrides it
    // every frame (updateProjectionMatrix only when the value changes).
    const fovNow = 54.0 + 10.0 * (1 - smoothstep(18.5, 21.1, simTime));
    if (Math.abs(camera.fov - fovNow) > 0.01) { camera.fov = fovNow; camera.updateProjectionMatrix(); }
    if (appState === 'PLAYING' && !snapCameraLook && !prefersReducedMotion) {
      const alphaLook = 1 - Math.exp(-dt * 8.0);
      smoothLookVec.lerp({ x: pose.lx, y: pose.ly, z: pose.lz }, alphaLook);
    } else {
      snapCameraLook = false;
      smoothLookVec.set(pose.lx, pose.ly, pose.lz);
    }
    camera.lookAt(smoothLookVec);

    // rev(r63) item 1: the door stays CLOSED until the bell rings.
    // pose.door is the keyframe door (0 at t=0 -> 1 at t=1.6), but the
    // R62 drift advances simTime during IDLE — without this gate the
    // door would creep open (~9% by bell time) before the bell, the
    // exact 'pintu kebuka duluan' the user called fatal. (R60-R62 swung
    // doorPreSwing 0->1 during the letter phase, so the door was fully
    // open at IDLE.) The gate holds the keyframe door at 0 while IDLE;
    // from BELL_RING on the keyframe door runs, so the door swings
    // WHILE the bell rings and keeps swinging into PLAYING (fully open
    // at simTime 1.6, well before the camera crosses the door plane
    // ~2.17 — no clipping). doorPreSwing stays 0 through the letter
    // phase + IDLE (see finishEnvelope) and only rides the max here.
    const doorFromPose = (appState === 'IDLE') ? 0 : pose.door;
    const doorOpen = Math.max(doorFromPose, doorPreSwing);
    const swingAngle = doorOpen * 1.50;
    pivotLeft.rotation.y = swingAngle; pivotRight.rotation.y = -swingAngle;
    const doorAlpha = smoothstep(5.8, 8.6, pose.z);
    const doorVisible = doorAlpha > 0.01;
    doorFrame.visible = pivotLeft.visible = pivotRight.visible = bellPivot.visible = doorVisible;
    doorFrame.material.opacity = doorLeftMesh.material.opacity = doorRightMesh.material.opacity = bellMesh.material.opacity = doorAlpha;
    doorLeftMesh.material.transparent = doorRightMesh.material.transparent = doorAlpha < 0.99;

    if (appState === 'IDLE') {
      bellProjVec.copy(bellWorldCenter).project(camera);
      bellHotspot.style.left = `${((bellProjVec.x * 0.5 + 0.5) * stageWrap.clientWidth).toFixed(1)}px`;
      bellHotspot.style.top = `${((-bellProjVec.y * 0.5 + 0.5) * stageWrap.clientHeight).toFixed(1)}px`;
      bellPrompt.style.left = `${((bellProjVec.x * 0.5 + 0.5) * stageWrap.clientWidth).toFixed(1)}px`;
      bellPrompt.style.top = `${((-bellProjVec.y * 0.5 + 0.5) * stageWrap.clientHeight).toFixed(1)}px`; // fix(bell): bubble centred ON the bell (was +62 below)
      // fix(bell): size the disc to the bell's PROJECTED body, so it sits ON
      // the bell on any viewport instead of spilling past it (fixed 72px disc
      // vs ~47x38px body on a 390px phone = ~13px/~17px overflow). Project
      // the body half-extents with the same camera/stage as the position.
      // D = min(bodyW, bodyH) x 1.05, clamped to a readable/tappable 36-60px;
      // font scales with the disc; the hotspot stays larger than the disc so
      // the tap area never shrinks below it. Anchor (0.65) unchanged.
      bellSizeVec.copy(bellWorldCenter); bellSizeVec.x += BELL_BODY_HW; bellSizeVec.project(camera);
      const bodyWPx = Math.abs(bellSizeVec.x - bellProjVec.x) * stageWrap.clientWidth;
      bellSizeVec.copy(bellWorldCenter); bellSizeVec.y += BELL_BODY_HH; bellSizeVec.project(camera);
      const bodyHPx = Math.abs(bellSizeVec.y - bellProjVec.y) * stageWrap.clientHeight;
      const discD = Math.max(36, Math.min(60, Math.min(bodyWPx, bodyHPx) * 1.05));
      bellPrompt.style.width = bellPrompt.style.height = discD.toFixed(1) + 'px';
      bellPrompt.style.fontSize = (discD * 0.28).toFixed(1) + 'px';
      bellHotspot.style.width = (discD * 1.3).toFixed(1) + 'px';
      bellHotspot.style.height = (discD * 1.45).toFixed(1) + 'px';
    }

    // rev(r62): 'closed' must match the VISUAL door — the swing angle
    // and this flag use the same doorOpen value. rev(r63) item 1: the
    // visual door is now CLOSED at IDLE (doorFromPose gated to 0,
    // doorPreSwing 0), so the rooms stay hidden behind the closed door
    // until the bell rings and the keyframe door starts opening — the
    // reveal is the door swinging, not a pop. Replay keeps doorPreSwing
    // = 0 (rev(r60) item 2, deliberate), so replay behaves the same.
    const doorsClosed = doorOpen < 0.02 && pose.z > 12.2;
    m1Group.visible = !doorsClosed && pose.z > -16.8;
    m2Group.visible = !doorsClosed;

    scene.background.copy(temp.bg);
    scene.fog.color.copy(temp.fog);
    scene.fog.near = 14.0 + 4.0 * temp.dark;
    scene.fog.far = 36.0 + 10.0 * temp.dark;
    m2WallMat.color.copy(temp.wall);
    m2FloorMat.color.copy(temp.floor);
    m2CeilMat.color.copy(temp.ceil);

    // rev(r59) item 8: the threshold-couple fade lines are DELETED with the
    // couple (see the creation note above) — the arch vista fade below is
    // untouched and still rides camera distance.
    // rev(r38): the R1->R2 portal drapes are gone (see the r38 note by the
    // backdrop); the vista fades out on CAMERA DISTANCE instead, mirroring
    // the old portalOpen ramp and the threshold-photo fade. Fully visible
    // while the camera is in R1 (z > -13.5: QS dwell, title card,
    // threshold dwell), dissolving over z -13.5..-15.0 so it is gone just
    // before the camera crosses the wall plane (z -15.2) — no pop, no
    // clipping, and the camera passes through clean into R2. Position
    // based, so scrubbing back to R1 restores the vista. The mesh also
    // stays hidden until its texture has loaded (missing upload = the
    // arch shows the dark R2 entrance, as before).
    // rev(r40): fade band tightened -13.5..-15.0 -> -13.8..-15.15 — with the
    // straight transit (t 24.6 waypoint) the fade now completes t ~24.44,
    // just before the camera crosses the wall (t ~24.45), so the "hole"
    // window between the backdrop dissolving and the wall passing is gone.
    // (rev(r59) items 6+7: those t values are now ~20.34 / ~20.35.)
    // rev(r61) item 4: the fade starts at z -12.8 (was -13.8) — the R2 corridor is revealed through the arch ~0.4s / ~1 unit earlier, over a longer approach, so the R1->R2 reveal is a gradual crossfade instead of a 0.5s swap that read as a render pop at entry.
    const archInsertOp = 1 - smoothstep(-12.8, -15.15, pose.z);
    archInsertMat.opacity = archInsertOp;
    archInsertMesh.visible = archInsertLoaded && archInsertOp > 0.015;
    // rev(r39): the arch jamb shadow rides the same fade + loaded gate.
    archJambMat.opacity = archInsertOp;
    archJambMesh.visible = archInsertLoaded && archInsertOp > 0.015;
    // rev(r63) item 4: the R2 portal curtain dissolves on CAMERA
    // DISTANCE (like the arch backdrop above) instead of being crossed
    // as a hard opaque plane. The phone video showed a pop + two
    // near-frozen frames right at the R1->R2 entry (tour t ~18.7-20.5)
    // where the backdrop fade + wall crossing + curtain crossing +
    // gallery fade-in all stacked within ~1s. The curtain now starts
    // rev(r64) item 2: the R63 window (fade z -13.5->-15.8) was too late
    // and too steep — the side drapes were still 88% opaque when they
    // already filled the view through the arch, and the alphaTest cut
    // made the dissolve read as a flicker. R64 moved the window to
    // z -8.0->-12.0, but that OVERCORRECTED: the curtain was already
    // gone before the user ever saw it through the arch, so the entry
    // read as a dark empty corridor ("tirai r2 ... belum kerender,
    // padahal harusnya dari awal ada", phone 9 Des ~07:02).
    // rev(r65) item 1: the window is now z -10.0->-15.0 — the curtain
    // stays FULLY visible (0.88) through the approach (camera z -7.6
    // at t 18.5 to z -10 at t ~19.3), then dissolves over ~0.75s /
    // ~22 frames (max ~0.073 opacity per 1/30s frame — gentler than
    // R63's 0.094 and R64's 0.084) and is gone by z -15.0 (t ~20.05),
    // 1.0u before the curtain plane (z -16.1) and just before the wall
    // (z -15.2, crossed t ~20.1) — so it never fills the view while
    // semi-transparent and never pops at the crossing. (The first
    // candidate, -12.0->-14.5, was REJECTED by the analytic curve: the
    // camera peaks at ~6 u/s here, so that 2.5u window spanned only
    // 0.40s / 12 frames at max 0.135/frame — steeper than R63. The
    // window must be ~5u wide to stay gentle at this speed.)
    // alphaTest stays 0 (pure alpha blend). Position-based, so
    // scrubbing back into R1 restores the curtain.
    const m2CurtainOp = 1 - smoothstep(-10.0, -15.0, pose.z);
    m2CurtainMesh.material.opacity = 0.88 * m2CurtainOp;
    m2CurtainMesh.visible = m2CurtainOp > 0.015;
    // rev(r26): FINALE ENTRANCE PORTAL parts like the R1->R2 portal so
    // the camera can pass through the drape into the finale (the portal
    // is at z -52.0; the new retimed path crosses it at t ~66.0, arriving
    // at the finale dwell at 67.0). Closed (open 0) until the camera is
    // 6 units away (z -46.0) — from the Kasih dwell the closed portal
    // reads as the draped end of the corridor; fully parted + faded once
    // past it, and the camera never looks back, so the halves stay hidden
    // behind the side walls. (The r25 R2 wall parting, r2WallOpen, is
    // DELETED with the wall — the camera crosses z -44 through open
    // space now.)
    const finalePortalOpen = smoothstep(-46.0, -52.0, pose.z);
    // rev(r44): TWO drapes only (the R43 opening layers are deleted).
    // They slide apart + fade exactly as before (R25/R40 behaviour);
    // the slide base is now 2.9 (planes 5.8 wide @ x -/+2.9, meeting
    // flush at x = 0 when closed). When closed (open = 0) nothing
    // moves, so the top is the one even arch.
    finalePortalL.position.x = -(2.9 + finalePortalOpen * 5.6);
    finalePortalR.position.x =  (2.9 + finalePortalOpen * 5.6);
    finalePortalMatL.opacity = finalePortalMatR.opacity = Math.max(0.0, 0.96 * (1 - finalePortalOpen));
    finalePortalL.visible = finalePortalR.visible = finalePortalOpen < 0.99;
    starryDome.material.opacity = smoothstep(-44.0, -50.0, pose.z);
    starryDome.visible = starryDome.material.opacity > 0.01;
    finalePoolMat.opacity = 0.92 * starryDome.material.opacity;
    finalePool.visible = starryDome.visible;

    for (const node of cloudFadeNodes) {
      node.mesh.getWorldPosition(rotatedLookVec);
      const dist = camera.position.distanceTo(rotatedLookVec);
      let op = 1 - smoothstep(node.fadeFull, node.fadeStart, dist);
      if (node.timeFn) op *= node.timeFn(simTime);
      node.mat.opacity = Math.max(0, Math.min(1, op));
      node.mesh.visible = node.mat.opacity > 0.015;
    }

    // rev(r3): distance fades for floating moment content -- opacity (and
    // the dimming, via the same value) follows the camera's distance to
    // each group's dwell pose, so an element is dark while far away and
    // blooms to full brightness as the camera arrives (see
    // registerFloatFade). The per-group value is also published for the
    // ambience glows (fadeByGroup).
    for (const f of floatFades) {
      const dist = camera.position.distanceTo(f.anchor);
      // rev(r4): ASYMMETRIC fade bands -- fade-in keeps 0.6-2.6, fade-out
      // uses the narrower 0.6-1.2 band (rev(r7), was 0.6-1.4) so an element
      // dissolves quickly once the camera moves away instead of lingering
      // semi-transparent. rev(r10): fade-in widened to 0.6-3.6 and
      // fade-out narrowed to 0.6-0.9 -- the phone caught neither fade
      // (fade-in too fast, fade-out too slow); see the note above
      // registerFloatFade for the rates. rev(r11): the bands stay, but
      // they are now only the anti-spoiler safety net -- the visible
      // fade is the dwell TIME ENVELOPE below (f.timeEnv).
      // Direction flips only at dwells (dist ~ 0, op = 1 under either
      // band), so the switch is continuous -- no pop on turnaround.
      const leaving = f.prevDist !== null && dist > f.prevDist;
      f.prevDist = dist;
      // rev(r12): a group may widen its own fade-out band (gallery uses
      // distOutFar 2.2 so the distance fade does not choke the slower
      // time-envelope dissolve); the global bands are untouched.
      // rev(r27): an entry may widen its own fade-IN band (the finale drape
      // wall uses distInFar 25 so it is visible from far down the corridor
      // during the transit, not only within 3.6 units of the dwell); the
      // global bands are untouched.
      const far = leaving ? (f.distOutFar != null ? f.distOutFar : DIST_FADE_OUT_FAR) : (f.distInFar != null ? f.distInFar : DIST_FADE_FAR);
      let op = 1 - smoothstep(DIST_FADE_NEAR, far, dist);
      if (f.timeOut) op *= 1 - smoothstep(f.timeOut.t0, f.timeOut.t1, simTime);
      // rev(r11): dwell TIME ENVELOPE -- ramps the group in over
      // [tIn0, tIn1] and out over [tOut0, tOut1] (see registerFloatFade).
      if (f.timeEnv) op *= smoothstep(f.timeEnv[0], f.timeEnv[1], simTime) * (1 - smoothstep(f.timeEnv[2], f.timeEnv[3], simTime));
      // rev(r10): optional fade-out LATCH -- once simTime passes
      // f.latchAfter the group stays gone even if the camera's path
      // later dips back inside its fade-in band (see the calendar).
      if (f.latchAfter != null && simTime > f.latchAfter) op = 0;
      f.op = op;
      if (f.group) fadeByGroup[f.group] = op;
      const dimF = 0.25 + 0.75 * op;
      for (const it of f.items) {
        it.mat.opacity = it.base * op;
        if (it.dim && it.baseColor) it.mat.color.copy(it.baseColor).multiplyScalar(dimF);
        it.mesh.visible = op > 0.015;
      }
    }

    if (simTime >= 39.4 && simTime <= 52.9 && (nowMs - lastDdayRedrawMs > 90)) { // rev(r34): +8.0 (calendar window)
      lastDdayRedrawMs = nowMs; calendarMirrorCue.redraw();
    }

    updateStoryBubble(simTime);
    syncScrims(); // rev(r56) item 3: scrims on for the whole tour.

    const inMoment2 = pose.z < -15.4;
    stageWrap.classList.toggle('mode-dark', temp.dark > 0.45);

    const motionAmp = prefersReducedMotion ? 0 : 1;
    m1Ginkgo.rotation.z = motionAmp * Math.sin(wc * 0.95) * 0.03;
    m1OrchidL.rotation.z = motionAmp * Math.sin(wc * 0.65) * 0.012;
    m2LampsRedA.rotation.z = motionAmp * Math.sin(wc * 0.6) * 0.015;
    m2LampsRedB.rotation.z = motionAmp * Math.cos(wc * 0.55) * 0.015;

    m2Glows.forEach(g => {
      const f = prefersReducedMotion ? 0.94 : (0.88 + 0.12 * Math.sin(wc * 5.4 + g.phase));
      g.sp.scale.set(g.base * f, g.base * f, 1);
      g.sp.material.color.copy(temp.glow);
      // rev(mood): every glow rides its moment's fade (gallery glows
      // per-mirror since the follow-up); no M2 glow stays always-on, so
      // nothing telegraphs a moment from afar.
      // rev(r3): the fade is the moment's DISTANCE fade value (fadeByGroup),
      // computed in the floatFades loop above -- no time windows left.
      const fo = g.group ? (fadeByGroup[g.group] ?? 1) : 1;
      g.sp.material.opacity = g.op * f * fo;
      g.sp.visible = fo > 0.015;
    });
    if (!prefersReducedMotion) {
      const posAttr = mGeo.attributes.position;
      for (let i = 0; i < MOTE_COUNT; i++) posAttr.array[i * 3 + 1] += Math.sin(wc * 0.75 + mPhase[i]) * 0.0014;
      posAttr.needsUpdate = true;
    }

    syncAudioVolume(simTime);

    const progressPct = Math.max(0, Math.min(100, ((simTime - 1.8) / (TOTAL_DURATION - 1.8)) * 100));
    threadFill.style.height = `${progressPct.toFixed(1)}%`;
    lblM1.classList.toggle('active', !inMoment2);
    lblM2.classList.toggle('active', inMoment2);

    renderer.render(scene, camera);
  }

  // rev(p0-ws2): pause/resume for the main loop (hidden tab + context
  // loss). Pausing cancels the queued frame; resuming resets lastMs so
  // dt never spikes after the gap (dt is clamped to 0.14s anyway — belt
  // and braces). The tour effectively pauses while hidden: rAF does not
  // fire in a hidden tab today either, so this changes no tour timing.
  let ws2RafId = 0, ws2LoopRunning = false;
  function ws2PauseLoop() { if (ws2LoopRunning) { ws2LoopRunning = false; if (ws2RafId) cancelAnimationFrame(ws2RafId); ws2RafId = 0; } }
  function ws2ResumeLoop() { if (!ws2LoopRunning) { ws2LoopRunning = true; lastMs = performance.now(); ws2RafId = requestAnimationFrame(animate); } }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      ws2PauseLoop();
      if (envIdleRaf) { cancelAnimationFrame(envIdleRaf); envIdleRaf = 0; } // the envelope idle sway rests too
    } else {
      ws2ResumeLoop();
      if (appState === 'ENVELOPE') startEnvIdleFlowers();
    }
  });
  function animate(nowMs) {
    ws2RafId = requestAnimationFrame(animate);
    const dt = Math.min(0.14, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    // rev(r62): ONE OVERLAPPING FLOW — the camera never sits still between
    // the letter and the room. R61 left a 0.95s fully-static door stare
    // (IDLE 0.6s + BELL_RING 0.35s, simTime pinned at 0) plus a slow
    // smoothstep crawl (~0.3s before the dolly visibly moves) — ~1.25s
    // of perceived stillness, which is what the user kept reporting as
    // 'jeda'. The bell still rings first (triggerBellAndEnter, R61), but
    // the camera moves WITH it now: a slow drift during the auto-bell
    // wait (0.5x), a full-rate dolly while the bell rings, and PLAYING
    // continues from the simTime already reached — no simTime = 0 reset
    // (resetting would snap the camera back to the intro pose, the R61
    // 'maju-mundur'). rev(r63) item 1: the door is NOT pre-opened
    // anymore — it swings from the bell trigger via the keyframe door
    // (gated to 0 during IDLE in renderFrame), fully open at simTime
    // 1.6, so there is no clipping risk: the camera passes the doorway
    // at simTime ~2.0-2.2, as before.
    if (appState === 'IDLE') {
      simTime += dt * 0.5; // rev(r62): slow dolly toward the door during the auto-bell wait — no static door-stare.
    } else if (appState === 'BELL_RING') {
      bellTriggerElapsed += dt;
      simTime += dt; // rev(r62): the camera dollies in WHILE the bell rings — it no longer waits out the ring.
      if (bellTriggerElapsed >= 0.35) { // rev(r61) item 1c: was 0.92.
        appState = 'PLAYING'; // rev(r62): no simTime = 0 reset — it already advanced through IDLE + BELL_RING (see above).
        doorUI.classList.add('hidden'); ambientControls.classList.add('visible'); updateSkipVisibility();
        gestureHint.classList.add('show'); // rev(r15): hint is intro-only again — brief instruction, hides after 4.8s.
        setTimeout(() => gestureHint.classList.remove('show'), 4800);
        // rev(r58) item 2: the NASHEED restarts at t=0 with the tour
        // (the hum keeps crossfading out under it via syncAudioVolume).
        const audio = ensureNasheed(); if (audio && !muted) { audio.currentTime = 0; audio.play().catch(() => {}); }
      }
    } else if (appState === 'PLAYING') {
      simTime += dt;
      // rev(r60) item 4: the end sheet fades in DURING the outro rise
      // (last 1.4s, while the camera still climbs) — not after a dead
      // stop. finishTourToEndSheet below still ends the tour at 71.9.
      if (simTime >= TOTAL_DURATION - 1.4 && !endSheetRising) {
        endSheetRising = true;
        endSheet.classList.add('rising');
      }
      if (simTime >= TOTAL_DURATION) finishTourToEndSheet();
    }
    if (Math.abs(scrubVelocity) > 0.02 && touchStartY === null && (appState === 'PLAYING' || appState === 'PAUSED')) {
      applySimDelta(scrubVelocity * dt); scrubVelocity *= Math.exp(-dt * 6.5);
    }
    renderFrame(nowMs, dt);
  }

  ws2LoopRunning = true;
  ws2RafId = requestAnimationFrame(animate);
})();
