(() => {
  'use strict';

  const TOTAL_DURATION = 76.0;
  const WEDDING_TARGET_MS = new Date('2027-08-14T15:00:00+07:00').getTime();
  const VISIT_KEY = 'dina_zulfan_visited_v1';
  const WISHES_KEY = 'dina_zulfan_wishes_v1';
  const OWNER_KEY = 'dina_zulfan_owner_v1';
  const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=OLA+SPACE+The+GreenLake+ClubHouse+Lidah+Kulon+Surabaya';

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
  const bubbleKicker = document.getElementById('bubble-kicker');
  const bubbleTwist = document.getElementById('bubble-twist');
  const bubbleTitle = document.getElementById('bubble-title');
  const bubbleBody = document.getElementById('bubble-body');
  const bubbleRoleText = document.getElementById('bubble-role-text');
  const bubbleMonogram = document.getElementById('bubble-monogram');
  const webglFallback = document.getElementById('webgl-fallback');
  const stageWipeVeil = document.getElementById('stage-wipe-veil');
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
  if (guestName && guestName.trim()) {
    guestBadge.hidden = false;
    guestBadge.textContent = `Kepada Yth. ${guestName.trim()}`;
  }

  let appState = 'IDLE'; // 'IDLE' | 'BELL_RING' | 'PLAYING' | 'PAUSED' | 'ENDED'
  let simTime = 0;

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
    btnSkip.hidden = !(hasVisitedBefore && appState !== 'ENDED');
  }

  function markVisited() {
    hasVisitedBefore = true;
    try { localStorage.setItem(VISIT_KEY, '1'); } catch (_) {}
  }

  let toastTimer = null;
  function showToast(msg) {
    stateToast.textContent = msg;
    stateToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => stateToast.classList.remove('show'), 1200);
  }

  // =========================================================================
  // 2. CHAPTER TEMPERATURE PALETTE (FROM palette.json — NO #000000 ANYWHERE!)
  // =========================================================================
  const CHAPTER_TEMPS = [
    { t: 0.0,  fog: '#EDE4D3', bg: '#FAF6EE', wall: '#F8F3EA', floor: '#EFE5D4', ceil: '#FAF6EE', glow: '#FFE7BD', dark: 0.0 },
    { t: 6.2,  fog: '#EDE4D3', bg: '#FAF6EE', wall: '#F5EFE6', floor: '#EDE2CF', ceil: '#F8F2E7', glow: '#FFE6B8', dark: 0.0 },
    { t: 11.4, fog: '#E8CEB6', bg: '#F7EEDF', wall: '#F4E1CE', floor: '#E8CEB3', ceil: '#F7EAE0', glow: '#FFD29E', dark: 0.0 },
    { t: 16.6, fog: '#E5DFC5', bg: '#FAF4E6', wall: '#F1F0DF', floor: '#E2DEC4', ceil: '#F7F4E6', glow: '#FFE4A8', dark: 0.0 },
    { t: 21.8, fog: '#DFC7A7', bg: '#F4E9D6', wall: '#EED9BC', floor: '#E0C6A3', ceil: '#F4E6D0', glow: '#FFD180', dark: 0.0 },
    { t: 27.0, fog: '#F2D6BF', bg: '#FDF6EB', wall: '#FCE7D6', floor: '#EED3BE', ceil: '#FCF2E8', glow: '#FFE0AE', dark: 0.0 },
    { t: 32.5, fog: '#E3CEAE', bg: '#F8EFE0', wall: '#F0DFC6', floor: '#E2CCA9', ceil: '#F6EBD8', glow: '#FFD594', dark: 0.0 },
    { t: 38.2, fog: '#D5C3B8', bg: '#EFE5DA', wall: '#E7D6CB', floor: '#D9C5B5', ceil: '#EFE3D9', glow: '#F7C6A3', dark: 0.0 },
    { t: 43.7, fog: '#C7D4E0', bg: '#EEF2F6', wall: '#E0E9F2', floor: '#CEDAE6', ceil: '#ECF2F8', glow: '#D8EAFC', dark: 0.0 },
    { t: 49.4, fog: '#F2DCBA', bg: '#FCF5E8', wall: '#FAEBCE', floor: '#EDD9B8', ceil: '#FCF3E2', glow: '#FFE5A3', dark: 0.0 },
    { t: 55.2, fog: '#E4DEC8', bg: '#F6EFE2', wall: '#F2EBD9', floor: '#E3DAC2', ceil: '#F7F1E4', glow: '#FFE4B5', dark: 0.0 },
    { t: 60.8, fog: '#E3CEAE', bg: '#F4E9D6', wall: '#EFE3CE', floor: '#E1D1B8', ceil: '#F4EAD8', glow: '#FFE2AC', dark: 0.0 },
    { t: 67.6, fog: '#E3CEAE', bg: '#F4E9D6', wall: '#EFE3CE', floor: '#E1D1B8', ceil: '#F4EAD8', glow: '#FFE2AC', dark: 0.0 },
    { t: 68.4, fog: '#243456', bg: '#243456', wall: '#384D78', floor: '#4F638E', ceil: '#2E4168', glow: '#FFE6A3', dark: 1.0 },
    { t: 76.0, fog: '#243456', bg: '#243456', wall: '#384D78', floor: '#4F638E', ceil: '#2E4168', glow: '#FFE6A3', dark: 1.0 }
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
    const a = CHAPTER_TEMPS[i];
    const b = CHAPTER_TEMPS[i + 1];
    const span = Math.max(0.001, b.t - a.t);
    const u = smoothstep(0, 1, (t - a.t) / span);
    return {
      fog: a.fog.clone().lerp(b.fog, u),
      bg: a.bg.clone().lerp(b.bg, u),
      wall: a.wall.clone().lerp(b.wall, u),
      floor: a.floor.clone().lerp(b.floor, u),
      ceil: a.ceil.clone().lerp(b.ceil, u),
      glow: a.glow.clone().lerp(b.glow, u),
      dark: a.dark + (b.dark - a.dark) * u
    };
  }

  // =========================================================================
  // 3. THREE.JS SCENE, RENDERER & HIGH-DPI PROCEDURAL TEXTURE FACTORIES
  // =========================================================================
  function activateStaticFallback() {
    if (doorUI) doorUI.style.display = 'none';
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

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (_) {
    activateStaticFallback();
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xEDE4D3);
  scene.fog = new THREE.Fog(0xEDE4D3, 14, 42);

  const camera = new THREE.PerspectiveCamera(48, 9 / 16, 0.1, 220);
  camera.position.set(-44.0, 0.0, 10.7);

  function resize() {
    const rect = stageWrap.getBoundingClientRect();
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const texLoader = new THREE.TextureLoader();
  function loadTex(src) {
    const t = texLoader.load(src);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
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
      opacity = 1.0
    } = options;
    const map = typeof srcOrTex === 'string' ? loadTex(srcOrTex) : srcOrTex;
    const mat = new THREE.MeshBasicMaterial({
      map,
      color,
      transparent: transparent || opacity < 1.0,
      opacity,
      depthWrite,
      alphaTest,
      side
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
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

  function makeTextPlane(parent, cw, ch, worldW, worldH, x, y, z, rotY, drawFn, fadeOpts = null) {
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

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

  function drawWrapped(ctx, text, x, y, maxW, lineH) {
    const words = text.split(' ');
    let line = '';
    let cy = y;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, cy);
        line = words[i];
        cy += lineH;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, cy);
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
  // 4. V3 MUTHE-INSPIRED 4-SCENE MULTI-LAYER PAINTERLY DIORAMA WORLD
  // Zero empty corridor boxes! Every Beat sits inside rich 3-depth gouache art.
  // =========================================================================
  function makeKeepsakeCameoTex(photoSrc, caption, accentHex = '#C2A265') {
    // Wait: we use addPlane directly for Crop WebPs mounted in a delicate painted gold easel frame!
    return photoSrc;
  }

  function addPaintedBackplate(group, texPath, w, h, x, y, z, colorHex = 0xFFFFFF, extra = {}) {
    const map = typeof texPath === 'string' ? loadTex(texPath) : texPath;
    const mat = new THREE.MeshBasicMaterial({
      map,
      color: colorHex,
      fog: extra.fog !== undefined ? extra.fog : false,
      transparent: extra.transparent || false,
      opacity: extra.opacity !== undefined ? extra.opacity : 1.0,
      depthWrite: !extra.transparent
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.renderOrder = extra.renderOrder || 1;
    if (extra.scaleX) m.scale.x = extra.scaleX;
    group.add(m);
    return { mesh: m, mat };
  }

  function addEaselFrame(group, photoSrc, w, h, x, y, z, rotY = 0, labelText = '') {
    // Cream paper matte + double antique-gold hairline border backing + crisp WebP crop in front
    const matteTex = makeCanvasTex(512, 640, (ctx, cw, ch) => {
      ctx.fillStyle = '#FAF6EE';
      ctx.beginPath(); ctx.roundRect(10, 10, cw - 20, ch - 20, 26); ctx.fill();
      ctx.strokeStyle = '#C2A265'; ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = 'rgba(138, 107, 50, 0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(24, 24, cw - 48, ch - 48, 18); ctx.stroke();
    });
    addPlane(group, matteTex, w * 1.10, h * 1.10, x, y, z - 0.04, { rotY, alphaTest: 0.06, renderOrder: 6 });
    const photoMesh = addPlane(group, photoSrc, w, h, x, y, z, { rotY, transparent: true, alphaTest: 0.05, renderOrder: 7 });
    if (labelText) {
      makeTextPlane(group, 640, 140, w * 1.06, h * 0.22, x, y - h * 0.58, z + 0.05, rotY, (ctx, cw, ch) => {
        ctx.fillStyle = 'rgba(250, 246, 238, 0.90)';
        ctx.beginPath(); ctx.roundRect(20, 16, cw - 40, ch - 32, 42); ctx.fill();
        ctx.strokeStyle = 'rgba(194, 162, 101, 0.65)'; ctx.lineWidth = 3; ctx.stroke();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#3A2B1E';
        ctx.font = '600 40px "Cormorant Garamond", serif';
        ctx.fillText(labelText, cw / 2, ch / 2 + 2);
      });
    }
    return photoMesh;
  }

  // Soft painterly ground/sky apron helper so pan/dolly never exposes blank void
  function addMeadowApron(group, x, z, w, topHex, botHex) {
    const tex = makeCanvasTex(512, 512, (ctx, cw, ch) => {
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0.0, topHex);
      g.addColorStop(0.55, topHex);
      g.addColorStop(1.0, botHex);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
    });
    return addPaintedBackplate(group, tex, w, 34.0, x, 0.0, z - 0.5, 0xFFFFFF, { renderOrder: 0 });
  }

  // -------------------------------------------------------------------------
  // STAGE 0: OPENING BOTANICAL POND BOOK COVER (x = -44.0)
  // -------------------------------------------------------------------------
  const coverGroup = new THREE.Group();
  scene.add(coverGroup);
  addMeadowApron(coverGroup, -44.0, -1.0, 22.0, '#6B8B82', '#3F5D55');
  const pondCover = addPaintedBackplate(coverGroup, 'assets/cover_pond_book.webp', 6.18, 11.06, -44.0, 0.0, 0.0, 0xFFFFFF, { renderOrder: 2 });

  // Brass Bell resting delicately as the golden book seal tassel on lower-right of linen cover
  const bellW = 0.72;
  const bellH = bellW * (600 / 401);
  const bellPivot = new THREE.Group();
  bellPivot.position.set(-44.0 + 1.08, -1.45, 0.28);
  scene.add(bellPivot);
  const bellMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(bellW, bellH),
    new THREE.MeshBasicMaterial({ map: loadTex('assets/bell.png'), transparent: true, alphaTest: 0.02, fog: false })
  );
  bellMesh.position.set(0, -bellH * 0.44, 0);
  bellPivot.add(bellMesh);
  const bellWorldCenter = new THREE.Vector3(
    bellPivot.position.x,
    bellPivot.position.y - bellH * 0.52,
    bellPivot.position.z
  );

  // Warm sunlight pond sparkles above book
  const pondGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xFFE6A3, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  pondGlow.position.set(-44.0, 0.2, 0.4);
  pondGlow.scale.set(5.4, 7.2, 1);
  coverGroup.add(pondGlow);

  // -------------------------------------------------------------------------
  // STAGE 1: SUNLIT SANCTUARY MEADOW & QS. AR-RUM : 21 (x = -19.0)
  // Beats covered: Anchor I (2.5-6.2s) + Beat 1 Dijodohkan (6.2-11.4s)
  // -------------------------------------------------------------------------
  const stage1Group = new THREE.Group();
  scene.add(stage1Group);
  addMeadowApron(stage1Group, -18.5, -13.5, 42.0, '#FAF1DF', '#5F714A');
  addPaintedBackplate(stage1Group, 'assets/meadow_sanctuary_pano.webp', 29.0, 16.2, -18.5, 0.1, -12.5, 0xFFFFFF, { renderOrder: 1 });

  // Multi-layer Foreground Botanicals for rich 3D depth parallax while panning
  addPlane(stage1Group, 'assets/olive_drape.webp', 3.4, 8.6, -29.8, 0.4, -3.6, { rotY: 0.12, alphaTest: 0.12, renderOrder: 8 });
  const m1Ginkgo = addPlane(stage1Group, 'assets/ginkgo.png', 1.55, 2.65, -28.4, -1.65, -4.4, { rotY: 0.10, alphaTest: 0.14, renderOrder: 8 });
  const m1OrchidL = addPlane(stage1Group, 'assets/botanical_orchid_stand.png', 2.4, 3.2, -15.6, -1.8, -4.8, { rotY: -0.14, alphaTest: 0.14, renderOrder: 8 });
  addPlane(stage1Group, 'assets/botanical_calla_vase.png', 1.9, 2.9, -11.4, -1.9, -5.2, { rotY: -0.18, alphaTest: 0.14, renderOrder: 8 });

  // Anchor I: QS. Ar-Rum : 21 Sage Mirror nestled cleanly over glass conservatory cascade (x = -26.2)
  addPlane(stage1Group, 'assets/mirror_sage_oval.webp', 3.25, 4.75, -26.2, -0.35, -7.8, { rotY: 0.04, alphaTest: 0.14, renderOrder: 5 });
  makeTextPlane(stage1Group, 1280, 1720, 2.20, 2.96, -26.18, -0.42, -7.68, 0.04, (ctx, w, h) => {
    drawMirrorGlow(ctx, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3A2B1E';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('FIRMAN ALLAH SWT', w / 2, 230);
    ctx.fillStyle = '#2B1700';
    ctx.font = '700 76px "Amiri", serif';
    ctx.fillText('وَمِنْ اٰيٰتِهٖٓ اَنْ خَلَقَ لَكُمْ مِّنْ اَنْفُسِكُمْ', w / 2, 410);
    ctx.fillText('اَزْوَاجًا لِّتَسْكُنُوْٓا اِلَيْهَا وَجَعَلَ بَيْنَكُمْ', w / 2, 520);
    ctx.fillText('مَّوَدَّةً وَّرَحْمَةً', w / 2, 630);
    ctx.fillStyle = '#3A2B1E';
    ctx.font = 'italic 600 58px "Cormorant Garamond", serif';
    const ny = drawWrapped(
      ctx,
      '“Dan di antara tanda-tanda kebesaran-Nya ialah Dia menciptakan pasangan-pasangan untukmu agar kamu cenderung dan merasa tenteram kepadanya, serta menjadikan di antaramu rasa kasih dan sayang.”',
      w / 2, 800, w * 0.76, 78
    );
    ctx.fillStyle = '#6B2337';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('QS. AR-RUM : 21', w / 2, ny + 54);
  });

  // Poetic Back-View Couple Silhouette gazing toward sunlit lake beside tree swing (x = -19.0)
  addPlane(stage1Group, 'assets/couple_backview_silhouette.webp', 2.85, 4.78, -19.0, -1.75, -6.4, {
    transparent: true, alphaTest: 0.05, depthWrite: true, renderOrder: 6
  });

  // Dina & Zulfan Profile Ethereal Clouds with live animated [SCRIBBLE-ORTU-ZULFAN] (x = -19.0, separated from mirror!)
  makeTextPlane(stage1Group, 1360, 740, 2.65, 1.44, -20.2, 1.85, -6.2, 0.03, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.92);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6B2337';
    ctx.font = '400 124px "Alex Brush", cursive';
    ctx.fillText('Dina', w / 2, 245);
    ctx.fillStyle = '#3A2B1E';
    ctx.font = '700 40px "Cormorant Garamond", serif';
    ctx.fillText('FITRIA SURYA MADINA NASUTION', w / 2, 345);
    ctx.font = '600 40px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Putri Kedua dari Bapak Yahya Ansari Nasution & Ibu Kartika Maya Dewi', w / 2, 425, w * 0.64, 54);
  });

  let scribbleAnimProgress = 1.0;
  const groomCloudCue = makeTextPlane(stage1Group, 1360, 740, 2.65, 1.44, -17.6, 1.45, -6.1, -0.03, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.92);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6B2337';
    ctx.font = '400 124px "Alex Brush", cursive';
    ctx.fillText('Zulfan', w / 2, 245);
    ctx.fillStyle = '#3A2B1E';
    ctx.font = '700 40px "Cormorant Garamond", serif';
    ctx.fillText('MUHAMMAD ZULFAN FARISY', w / 2, 345);
    ctx.font = '600 38px "Cormorant Garamond", serif';
    ctx.fillText('Putra Ketiga dari Bapak & Ibu', w / 2, 425);
    drawParentScribble(ctx, w / 2, 505, 460, '#5E4936', scribbleAnimProgress);
  });

  // Beat 1 Focal Accent (x = -13.2): Delicate Akad Stele + Personal Doa Cloud right beside blooming meadow
  addPlane(stage1Group, 'assets/m1_akad_pedestal.webp', 3.4, 6.1, -13.2, -1.25, -8.4, { rotY: -0.10, alphaTest: 0.14, renderOrder: 5 });
  makeTextPlane(stage1Group, 1024, 1400, 1.52, 2.08, -13.24, -0.45, -8.25, -0.10, (ctx, w, h) => {
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 248, 230, 0.94)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#6B2337';
    ctx.font = '700 50px "Cormorant Garamond", serif';
    ctx.fillText('A K A D  N I K A H', w / 2, 330);
    ctx.fillStyle = '#3A2B1E';
    ctx.font = '400 124px "Alex Brush", cursive';
    ctx.fillText('Janji Suci', w / 2, 495);
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w * 0.30, 565); ctx.lineTo(w * 0.70, 565); ctx.stroke();
    ctx.fillStyle = '#3A2B1E';
    ctx.font = '700 56px "Cormorant Garamond", serif';
    ctx.fillText('Sabtu, 14 Agustus 2027', w / 2, 680);
    ctx.fillStyle = '#475031';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('15.00 – 16.00 WIB', w / 2, 770);
    ctx.fillStyle = '#3A2B1E';
    ctx.font = '700 48px "Cormorant Garamond", serif';
    ctx.fillText('O L A  S P A C E', w / 2, 915);
    ctx.font = '500 42px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'The GreenLake ClubHouse, Lidah Kulon, Surabaya', w / 2, 995, w * 0.56, 56);
  });

  // -------------------------------------------------------------------------
  // STAGE 2: SURABAYA GOLDEN-HOUR BOULEVARD (x = +4.0 .. +28.0)
  // Beats covered: Beats 2, 3, 4, 5 (Plot Twist #1), 6 (Surat Opak), 7 (Kata Ayah)
  // -------------------------------------------------------------------------
  const stage2Group = new THREE.Group();
  scene.add(stage2Group);
  addMeadowApron(stage2Group, 16.0, -13.5, 48.0, '#FBF1DD', '#8D7458');
  addPaintedBackplate(stage2Group, 'assets/surabaya_boulevard_pano.webp', 31.0, 17.3, 16.0, 0.0, -12.2, 0xFFFFFF, { renderOrder: 1 });

  // Beat 2 (Walking Drums, x = 5.5): Warm hanging café lanterns in foreground
  const m2LampsRed = addPlane(stage2Group, 'assets/lamps-red.png', 2.2, 2.88, 4.6, 1.8, -4.6, { rotY: 0.08, alphaTest: 0.12, renderOrder: 8 });
  // Beat 3 (UC & Ciamso, x = 11.4): Keepsake Cameo #1 (Dina portrait warm postcard) + lush greenery
  addEaselFrame(stage2Group, 'assets/crop-gallery-1-800x1000.webp', 1.95, 2.44, 11.4, -1.65, -6.2, 0.05, 'Sempro & UC · Jun 2024');
  // Beat 4 (CW & Tunjungan, x = 16.8): Vintage streetlamp glow
  const m2LampGreen = addPlane(stage2Group, 'assets/lamp-green.png', 1.85, 2.55, 18.6, 1.5, -5.2, { rotY: -0.08, alphaTest: 0.12, renderOrder: 8 });
  // Beat 5 (Plot Twist #1 Chat Pertama, x = 21.0): Glowing Crimson-Wax Sealed Envelope + Keepsake Cameo #2 (Zulfan portrait cleanly framed inside viewport!)
  addEaselFrame(stage2Group, 'assets/crop-gallery-2-800x1000.webp', 1.65, 2.06, 21.6, -1.80, -6.2, -0.04, 'Pesan Pertama · Jul 2024');
  const chatEnvelopeGroup = new THREE.Group();
  chatEnvelopeGroup.position.set(20.1, -0.60, -4.5);
  stage2Group.add(chatEnvelopeGroup);
  const envTex = makeCanvasTex(512, 360, (ctx, w, h) => {
    const rg = ctx.createRadialGradient(w / 2, h / 2, 16, w / 2, h / 2, w * 0.48);
    rg.addColorStop(0, 'rgba(255, 232, 178, 0.90)');
    rg.addColorStop(1, 'rgba(255, 232, 178, 0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#FDF6EB';
    ctx.strokeStyle = '#C2A265'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(76, 68, w - 152, h - 136, 16); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(76, 68); ctx.lineTo(w / 2, h * 0.56); ctx.lineTo(w - 76, 68); ctx.stroke();
    ctx.fillStyle = '#9C3B28';
    ctx.beginPath(); ctx.arc(w / 2, h * 0.54, 24, 0, Math.PI * 2); ctx.fill();
  });
  addPlane(chatEnvelopeGroup, envTex, 1.65, 1.16, 0, 0, 0, { transparent: true, alphaTest: 0.04, renderOrder: 9 });

  // Beat 6 (Surat Urban Wagyu Jl. Opak, x = 25.4): Clean unclipped handwritten letter cloud glow
  addPlane(stage2Group, 'assets/botanical_calla_vase.png', 1.65, 2.55, 27.6, -2.0, -4.8, { rotY: -0.16, alphaTest: 0.14, renderOrder: 8 });
  makeTextPlane(stage2Group, 880, 520, 2.65, 1.56, 25.5, -1.65, -5.6, -0.02, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.96);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.98)'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#6B2337';
    ctx.font = '700 28px "Cormorant Garamond", serif';
    ctx.fillText('URBAN WAGYU · JALAN OPAK · 4 JULI 2024', w / 2, 165);
    ctx.fillStyle = '#3A2B1E';
    ctx.font = 'italic 600 40px "Cormorant Garamond", serif';
    ctx.fillText('“Sepucuk surat tulisan tangan…”', w / 2, 245);
    ctx.font = '400 58px "Alex Brush", cursive';
    ctx.fillStyle = '#6B2337';
    ctx.fillText('Bolehkah lanjut kenalan?', w / 2, 335);
  });

  // -------------------------------------------------------------------------
  // STAGE 3: COOL MIST LAKE -> GOLDEN DAWN -> LAMARAN COURTYARD (x = +44 .. +68)
  // Beats covered: Beat 8 (Jaga Jarak), Beat 9 (Pulang Haji), Beat 10 (Lamaran)
  // -------------------------------------------------------------------------
  const stage3Group = new THREE.Group();
  scene.add(stage3Group);
  addMeadowApron(stage3Group, 56.0, -13.5, 48.0, '#E8EEF3', '#6E7F6B');

  // Left half (Beat 8 Jaga Jarak, x = 49.0): Mirrored peaceful misty lakeside panorama in cool slate-blue grade (wide enough to cover x=44..56 seamlessly!)
  addPaintedBackplate(stage3Group, 'assets/meadow_sanctuary_pano.webp', 30.0, 16.8, 48.0, 0.0, -12.4, 0xB8CCDF, { scaleX: -1, renderOrder: 1 });
  // Feathered watercolor mist blend seam across x=52..60 so Jaga Jarak lake transitions smoothly into Golden Dawn without any hard edge!
  const seamMistTex = makeCanvasTex(512, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0.0, 'rgba(232, 239, 244, 0.0)');
    g.addColorStop(0.45, 'rgba(244, 240, 228, 0.92)');
    g.addColorStop(1.0, 'rgba(252, 243, 224, 0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  addPlane(stage3Group, 'assets/olive_drape.webp', 3.4, 8.6, 44.2, 0.2, -3.8, { rotY: 0.14, color: 0xBDCBDA, alphaTest: 0.12, renderOrder: 8 });
  addEaselFrame(stage3Group, 'assets/crop-gallery-3-800x1000.webp', 1.85, 2.31, 47.4, -1.65, -6.0, 0.02, 'Jaga Jarak · Dalam Doa');

  // Center -> Right half (Beat 9 Pulang Haji & Beat 10 Lamaran, x = +64..70): Radiant Golden Dawn & Floral Courtyard (cleanly right of Beat 8!)
  addPaintedBackplate(stage3Group, 'assets/meadow_sanctuary_pano.webp', 28.0, 15.6, 65.8, 0.0, -12.0, 0xFFF3DA, { renderOrder: 2 });
  addPaintedBackplate(stage3Group, seamMistTex, 12.0, 17.0, 52.0, 0.0, -11.4, 0xFFFFFF, { transparent: true, renderOrder: 3 });
  // Golden sunrise rays & sacred ivory arch framing Beat 9 (x = 56.2)
  const dawnSunTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    const rg = ctx.createRadialGradient(w / 2, h / 2, 18, w / 2, h / 2, w * 0.48);
    rg.addColorStop(0.0, 'rgba(255, 246, 212, 0.94)');
    rg.addColorStop(0.45, 'rgba(242, 206, 128, 0.46)');
    rg.addColorStop(1.0, 'rgba(242, 206, 128, 0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
  });
  addPaintedBackplate(stage3Group, dawnSunTex, 8.5, 8.5, 56.2, 0.8, -9.5, 0xFFFFFF, { transparent: true, renderOrder: 3 });
  addPlane(stage3Group, 'assets/botanical_altar_white.png', 2.4, 3.6, 54.4, -1.65, -5.6, { rotY: 0.14, alphaTest: 0.14, renderOrder: 6 });

  // Beat 10 (Lamaran 25 Okt 2026, x = 63.0): Moss floral arch + Lamaran Keepsake [FOTO-MENUNGGU-USER] + ginkgo
  addPlane(stage3Group, 'assets/botanical_moss_arch.png', 3.4, 3.9, 64.4, -1.55, -5.2, { rotY: -0.14, alphaTest: 0.14, renderOrder: 7 });
  addEaselFrame(stage3Group, 'assets/crop-gallery-4-800x1000.webp', 2.15, 2.68, 62.5, -1.50, -5.9, -0.04, 'Lamaran · 25 Oktober 2026');

  // -------------------------------------------------------------------------
  // STAGE 4: OLA SPACE CEREMONIAL PAVILION -> STARRY NIGHT FINALE (x = +80 .. +114)
  // Beats covered: Anchor II Ceremonial Wings (60.8-67.6s) + Beat 11 Starry Night (67.6-76.0s)
  // -------------------------------------------------------------------------
  const stage4Group = new THREE.Group();
  scene.add(stage4Group);
  addMeadowApron(stage4Group, 88.0, -13.5, 36.0, '#F9EEDB', '#6A5B47');
  addPaintedBackplate(stage4Group, 'assets/meadow_sanctuary_pano.webp', 29.0, 16.2, 86.0, 0.0, -12.4, 0xF7E9CF, { renderOrder: 1 });

  // Wing Left (x = 79.8): Tanda Kasih Bank Mandiri 1410019016658 + Interactive Salin Button
  addPlane(stage4Group, 'assets/mandiri_plaque_smoked.webp', 3.2, 5.3, 79.8, -0.65, -8.0, { rotY: 0.08, alphaTest: 0.14, renderOrder: 4 });
  makeTextPlane(stage4Group, 1024, 1300, 2.35, 2.98, 79.84, -0.35, -7.85, 0.08, (ctx, w, h) => {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.50);
    ctx.scale(1, (h * 0.38) / (w * 0.36));
    const rg = ctx.createRadialGradient(0, 0, w * 0.08, 0, 0, w * 0.40);
    rg.addColorStop(0.0, 'rgba(58, 43, 30, 0.88)');
    rg.addColorStop(0.76, 'rgba(58, 43, 30, 0.58)');
    rg.addColorStop(1.0, 'rgba(58, 43, 30, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(0, 0, w * 0.40, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F2D68A';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('T A N D A  K A S I H', w / 2, 290);
    ctx.fillStyle = '#FAF6EE';
    ctx.font = '600 italic 48px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Kehadiran dan doa restu Anda amat berarti. Tanda kasih cashless melalui:', w / 2, 385, w * 0.72, 64);
    ctx.fillStyle = '#F2D68A';
    ctx.font = '700 52px "Cormorant Garamond", serif';
    ctx.fillText('BANK MANDIRI', w / 2, 650);
    ctx.fillStyle = '#FAF6EE';
    ctx.font = '700 88px "Cormorant Garamond", serif';
    ctx.fillText('1410019016658', w / 2, 770);
    ctx.fillStyle = '#F3EDE0';
    ctx.font = '700 44px "Cormorant Garamond", serif';
    ctx.fillText('FITRIA SURYA MADINA NASUTION', w / 2, 855);
  });
  let copyBtnLabel = 'SALIN REKENING';
  const btnCopy3D = makeTextPlane(stage4Group, 760, 190, 2.15, 0.54, 79.84, -1.85, -7.65, 0.08, (ctx, w, h) => {
    ctx.fillStyle = '#6B2337';
    ctx.strokeStyle = '#C2A265'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(12, 12, w - 24, h - 24, 80); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F3EDE0';
    ctx.font = '700 48px "Cormorant Garamond", serif';
    ctx.fillText(copyBtnLabel, w / 2, h / 2 + 2);
  });

  // Wing Center (x = 86.0): ZD Monogram Crest + Live Glowing D-Day '14' Calendar
  addPlane(stage4Group, 'assets/monogram_zd_gold.png', 1.35, 1.28, 86.0, 2.30, -7.4, { alphaTest: 0.05, depthWrite: false, renderOrder: 12 });
  let calAnimPhase = 0;
  const calendarMirrorCue = makeTextPlane(stage4Group, 1280, 1460, 3.65, 4.16, 86.0, -0.35, -7.6, 0, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(24, 24, w - 48, h - 48, 36);
    ctx.fillStyle = 'rgba(58, 43, 30, 0.90)'; ctx.fill();
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.85)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#EAD9A0';
    ctx.font = '700 44px "Cormorant Garamond", serif';
    ctx.fillText('S A V E  T H E  D A T E', w / 2, 105);
    ctx.fillStyle = '#FAF6EE';
    ctx.font = '400 132px "Alex Brush", cursive';
    ctx.fillText('August 2027', w / 2, 225);

    const cols = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const gx = 92, gw = w - 184, cellW = gw / 7;
    ctx.font = '700 44px "Cormorant Garamond", serif';
    ctx.fillStyle = '#C2A265';
    cols.forEach((d, idx) => ctx.fillText(d, gx + cellW * (idx + 0.5), 315));
    ctx.strokeStyle = 'rgba(234,217,160,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(gx, 342); ctx.lineTo(w - gx, 342); ctx.stroke();

    const pulse = 0.5 + 0.5 * Math.sin(calAnimPhase * 3.0);
    const focus14 = smoothstep(61.5, 62.8, simTime) * (1 - smoothstep(66.5, 67.8, simTime));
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
          const rg = ctx.createRadialGradient(0, 0, 12, 0, 0, 72);
          rg.addColorStop(0, `rgba(218, 82, 82, ${0.42 + 0.22 * focus14})`);
          rg.addColorStop(1, 'rgba(107, 35, 55, 0)');
          ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 72, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#6B2337'; ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#F2D68A'; ctx.lineWidth = 4.5; ctx.stroke();
          ctx.fillStyle = '#FAF6EE'; ctx.font = '700 58px "Cormorant Garamond", serif';
          ctx.fillText('14', 0, 18); ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(245, 242, 232, 0.90)';
          ctx.font = '600 48px "Cormorant Garamond", serif';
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
      ctx.fillStyle = '#FAF6EE'; ctx.font = '700 84px "Cormorant Garamond", serif';
      ctx.fillText(String(v.n).padStart(2, '0'), vx, 990);
      ctx.fillStyle = '#EAD9A0'; ctx.font = '700 36px "Cormorant Garamond", serif';
      ctx.fillText(v.l, vx, 1040);
    });
    ctx.fillStyle = '#F3EDE0'; ctx.font = '700 42px "Cormorant Garamond", serif';
    ctx.fillText('SABTU, 14 AGUSTUS 2027 · SURABAYA', w / 2, 1170);
  });

  // Wing Right (x = 92.2): OLA SPACE Resepsi & Venue Details + Interactive Maps Button
  addPlane(stage4Group, 'assets/botanical_espresso_table.webp', 3.4, 4.25, 93.8, -1.8, -6.4, { rotY: -0.14, alphaTest: 0.14, renderOrder: 6 });
  makeTextPlane(stage4Group, 1380, 1220, 3.60, 3.18, 92.2, 0.25, -7.8, -0.06, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.92);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#6B2337'; ctx.font = '700 36px "Cormorant Garamond", serif';
    ctx.fillText('A K A D  &  R E S E P S I', w / 2, 270);
    ctx.fillStyle = '#3A2B1E'; ctx.font = '400 152px "Alex Brush", cursive';
    ctx.fillText('Resepsi', w / 2, 430);
    ctx.fillStyle = '#475031'; ctx.font = '700 42px "Cormorant Garamond", serif';
    ctx.fillText('Akad 15.00–16.00 · Resepsi 16.30–18.30 WIB', w / 2, 545);
    ctx.fillStyle = '#3A2B1E'; ctx.font = '700 46px "Cormorant Garamond", serif';
    ctx.fillText('O L A  S P A C E', w / 2, 650);
    ctx.font = '600 42px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'The GreenLake ClubHouse, Jl. Citra Utama Lidah Kulon 1, Blok C-6, Surabaya 60213', w / 2, 725, w * 0.62, 58);
  });
  const btnMaps3D = makeTextPlane(stage4Group, 760, 190, 2.35, 0.59, 92.2, -1.55, -7.5, -0.06, (ctx, w, h) => {
    ctx.fillStyle = '#6B2337'; ctx.strokeStyle = '#C2A265'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(12, 12, w - 24, h - 24, 80); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F3EDE0'; ctx.font = '700 50px "Cormorant Garamond", serif';
    ctx.fillText('📍  LIHAT LOKASI', w / 2, h / 2 + 2);
  });

  // -------------------------------------------------------------------------
  // FINALE BEAT 11 (x = +112.0): SWIRLING STARRY NIGHT SKY & COUPLE HERO (0 SWANS!)
  // -------------------------------------------------------------------------
  const finaleGroup = new THREE.Group();
  finaleGroup.position.set(112.0, 0.0, 0.0);
  scene.add(finaleGroup);

  addMeadowApron(finaleGroup, 0.0, -13.5, 40.0, '#18233C', '#243456');
  const starryBackdrop = addPaintedBackplate(finaleGroup, 'assets/starry_night_sky_pano.webp', 29.0, 16.2, 0.0, 0.2, -11.5, 0xFFFFFF, { fog: false, renderOrder: 1 });

  // Radiant golden mist halo & Couple Real Cutout Centerpiece + flanking botanicals (ZERO swans!)
  const finaleHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xFFE6A3, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  finaleHalo.position.set(0.0, -0.8, -5.8);
  finaleHalo.scale.set(4.8, 5.6, 1);
  finaleGroup.add(finaleHalo);

  addPlane(finaleGroup, 'assets/couple_standing.webp', 3.05, 4.30, 0.0, -1.35, -5.4, {
    transparent: true, alphaTest: 0.02, depthWrite: false, side: THREE.DoubleSide, renderOrder: 7
  });
  addPlane(finaleGroup, 'assets/botanical_altar_white.png', 2.2, 3.3, -2.55, -2.15, -4.6, { rotY: 0.16, alphaTest: 0.14, renderOrder: 8 });
  addPlane(finaleGroup, 'assets/botanical_berry_plinth.png', 2.2, 2.8, 2.55, -2.25, -4.6, { rotY: -0.16, alphaTest: 0.14, renderOrder: 8 });

  // Luminous golden mist shimmer meadow at couple feet
  const starPondTex = makeCanvasTex(512, 256, (ctx, w, h) => {
    const rg = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.48);
    rg.addColorStop(0.0, 'rgba(233, 201, 123, 0.56)');
    rg.addColorStop(0.55, 'rgba(82, 108, 158, 0.35)');
    rg.addColorStop(1.0, 'rgba(24, 35, 60, 0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
  });
  addPlane(finaleGroup, starPondTex, 7.6, 2.6, 0.0, -3.25, -5.2, { transparent: true, depthWrite: false, renderOrder: 5 });

  const finaleCloudCue = makeTextPlane(finaleGroup, 1440, 560, 3.25, 1.26, 0.0, 1.55, -5.3, 0, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.94);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 253, 248, 0.98)'; ctx.shadowBlur = 16;
    ctx.fillStyle = '#6B2337'; ctx.font = '700 34px "Cormorant Garamond", serif';
    ctx.fillText('SAKINAH · MAWADDAH · WARAHMAH', w / 2, 190);
    ctx.fillStyle = '#18233C'; ctx.font = '400 138px "Alex Brush", cursive';
    ctx.fillText('Dina & Zulfan', w / 2, 325);
    ctx.fillStyle = '#3A2B1E'; ctx.font = '700 32px "Cormorant Garamond", serif';
    ctx.fillText('14 AGUSTUS 2027 · OLA SPACE SURABAYA', w / 2, 405);
  });

  // Floating Golden Fireflies across all 4 Panorama Stages
  const MOTE_COUNT = 320;
  const mGeo = new THREE.BufferGeometry();
  const mPos = new Float32Array(MOTE_COUNT * 3);
  const mPhase = new Float32Array(MOTE_COUNT);
  for (let i = 0; i < MOTE_COUNT; i++) {
    mPos[i * 3 + 0] = -46.0 + (i / MOTE_COUNT) * 168.0 + (Math.random() - 0.5) * 4.0;
    mPos[i * 3 + 1] = (Math.random() - 0.5) * 8.0;
    mPos[i * 3 + 2] = -7.0 + Math.random() * 5.0;
    mPhase[i] = Math.random() * Math.PI * 2;
  }
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const motes = new THREE.Points(mGeo, new THREE.PointsMaterial({
    size: 0.16, map: glowTex, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  scene.add(motes);

  // =========================================================================
  // 5. CONTINUOUS PANORAMIC DOLLY & STORYBOOK WIPE CAMERA SPLINE (76.0s)
  // Zero zigzag corridors! Smooth Alin & Hari + Syafa & Bana camera flow.
  // =========================================================================
  const STATIONS = [
    { id: 'intro-door',              beat: 0,  tStart: 0.0,  tEnd: 2.5,  tDwell: 1.5,  pos: [-44.0, 0.0, 10.7],  look: [-44.0, 0.0, 0.0] },
    { id: 'anchor-sacred-intro',     beat: 0,  tStart: 2.5,  tEnd: 6.2,  tDwell: 4.0,  pos: [-22.4, 0.0, 4.2],   look: [-22.2, 0.1, -9.0] },
    { id: 'st-dijodohkan',           beat: 1,  tStart: 6.2,  tEnd: 11.4, tDwell: 8.8,  pos: [-13.8, -0.1, 4.4],  look: [-13.6, 0.0, -9.0] },
    { id: 'st-bukber',               beat: 2,  tStart: 11.4, tEnd: 16.6, tDwell: 14.0, pos: [6.0, 0.0, 3.8],     look: [6.4, 0.0, -10.5] },
    { id: 'st-sempro-uc',            beat: 3,  tStart: 16.6, tEnd: 21.8, tDwell: 19.2, pos: [11.6, -0.1, 3.2],   look: [11.6, -0.2, -10.5] },
    { id: 'st-cw-tunjungan',         beat: 4,  tStart: 21.8, tEnd: 27.0, tDwell: 24.4, pos: [16.8, 0.0, 2.4],    look: [17.2, 0.0, -10.5] },
    { id: 'st-chat',                 beat: 5,  tStart: 27.0, tEnd: 32.5, tDwell: 29.8, pos: [21.2, -0.1, 1.8],   look: [21.4, -0.2, -9.5] },
    { id: 'st-surat',                beat: 6,  tStart: 32.5, tEnd: 38.2, tDwell: 35.4, pos: [25.2, -0.2, 1.4],   look: [25.4, -0.3, -9.5] },
    { id: 'st-kata-ayah',            beat: 7,  tStart: 38.2, tEnd: 43.7, tDwell: 41.0, pos: [26.8, 0.35, 3.6],   look: [26.6, 0.55, -10.5] },
    { id: 'st-jaga-jarak',           beat: 8,  tStart: 43.7, tEnd: 49.4, tDwell: 46.5, pos: [49.0, -0.1, 3.8],   look: [49.0, -0.2, -10.5] },
    { id: 'st-pulang-haji',          beat: 9,  tStart: 49.4, tEnd: 55.2, tDwell: 52.3, pos: [56.2, 0.15, 3.2],   look: [56.4, 0.20, -10.5] },
    { id: 'st-lamaran',              beat: 10, tStart: 55.2, tEnd: 60.8, tDwell: 58.0, pos: [62.6, -0.1, 3.6],   look: [62.6, -0.2, -10.5] },
    { id: 'anchor-ceremonial-wings', beat: 0,  tStart: 60.8, tEnd: 67.6, tDwell: 64.2, pos: [86.0, 0.0, 4.4],    look: [86.0, -0.1, -9.0] },
    { id: 'st-finale-nikah',         beat: 11, tStart: 67.6, tEnd: 73.6, tDwell: 70.6, pos: [112.0, -0.2, 5.2],  look: [112.0, 0.1, -9.5] },
    { id: 'outro-endsheet',          beat: 0,  tStart: 73.6, tEnd: 76.0, tDwell: 75.0, pos: [112.0, 1.4, 6.2],   look: [112.0, 1.2, -10.0] }
  ];

  // Cross-stage cloud wipe windows where camera cleanly steps across separate panoramic worlds
  const WIPE_WINDOWS = [
    { tMid: 2.35, half: 0.42, color: '#FAF6EE', jump: true },
    { tMid: 11.40, half: 0.55, color: '#F7EEDF', jump: true },
    { tMid: 43.70, half: 0.55, color: '#EEF2F6', jump: true },
    { tMid: 60.80, half: 0.55, color: '#F4E9D6', jump: true },
    { tMid: 67.60, half: 0.55, color: '#243456', jump: true }
  ];

  const KEYFRAMES = [
    // Stage 0: Pond Storybook Zoom-In (0.0 -> 2.35s)
    { t:  0.00, x: -44.0, y:  0.00, z: 10.70, lx: -44.0, ly:  0.00, lz:   0.0, seg: 0, stationId: 'intro-door' },
    { t:  2.35, x: -44.0, y:  0.00, z:  4.60, lx: -44.0, ly:  0.10, lz:   0.0, seg: 0, stationId: 'intro-door' },

    // Stage 1: Sunlit Conservatory Meadow Pan (2.35 -> 11.40s)
    { t:  2.36, x: -26.2, y:  0.05, z:  4.20, lx: -26.2, ly:  0.10, lz:  -9.0, seg: 1, stationId: 'anchor-sacred-intro' },
    { t:  4.60, x: -25.8, y:  0.00, z:  4.00, lx: -26.0, ly:  0.00, lz:  -9.0, seg: 1, stationId: 'anchor-sacred-intro' },
    { t:  6.20, x: -19.0, y:  0.10, z:  4.20, lx: -19.0, ly:  0.10, lz:  -9.0, seg: 1, stationId: 'anchor-sacred-intro' },
    { t:  7.40, x: -14.2, y: -0.05, z:  4.40, lx: -13.8, ly:  0.00, lz:  -9.0, seg: 1, stationId: 'st-dijodohkan' },
    { t: 11.40, x: -13.4, y: -0.05, z:  4.30, lx: -13.2, ly:  0.00, lz:  -9.0, seg: 1, stationId: 'st-dijodohkan' },

    // Stage 2: Surabaya Golden-Hour Boulevard Continuous Horizontal Pan & Intimacy Push-In (11.40 -> 43.70s)
    { t: 11.41, x:   5.2, y:  0.05, z:  4.00, lx:   5.8, ly:  0.00, lz: -10.5, seg: 2, stationId: 'st-bukber' },
    { t: 16.60, x:   6.8, y:  0.00, z:  3.60, lx:   7.0, ly:  0.00, lz: -10.5, seg: 2, stationId: 'st-bukber' },
    { t: 17.80, x:  10.8, y: -0.10, z:  3.30, lx:  11.0, ly: -0.20, lz: -10.5, seg: 2, stationId: 'st-sempro-uc' },
    { t: 21.80, x:  12.2, y: -0.10, z:  3.10, lx:  12.0, ly: -0.20, lz: -10.5, seg: 2, stationId: 'st-sempro-uc' },
    { t: 23.00, x:  16.2, y:  0.00, z:  2.50, lx:  16.8, ly:  0.00, lz: -10.5, seg: 2, stationId: 'st-cw-tunjungan' },
    { t: 27.00, x:  17.4, y:  0.00, z:  2.30, lx:  17.6, ly:  0.00, lz: -10.5, seg: 2, stationId: 'st-cw-tunjungan' },
    { t: 28.30, x:  20.6, y: -0.10, z:  2.00, lx:  20.8, ly: -0.20, lz:  -9.5, seg: 2, stationId: 'st-chat' },
    { t: 32.50, x:  21.4, y: -0.10, z:  1.90, lx:  21.4, ly: -0.20, lz:  -9.5, seg: 2, stationId: 'st-chat' },
    { t: 33.90, x:  25.2, y: -0.20, z:  1.45, lx:  25.4, ly: -0.30, lz:  -9.5, seg: 2, stationId: 'st-surat' },
    { t: 38.20, x:  25.8, y: -0.20, z:  1.35, lx:  25.8, ly: -0.30, lz:  -9.5, seg: 2, stationId: 'st-surat' },
    { t: 39.60, x:  26.5, y:  0.30, z:  3.30, lx:  26.4, ly:  0.50, lz: -10.5, seg: 2, stationId: 'st-kata-ayah' },
    { t: 43.70, x:  27.2, y:  0.40, z:  3.80, lx:  26.8, ly:  0.60, lz: -10.5, seg: 2, stationId: 'st-kata-ayah' },

    // Stage 3: Mist Lake -> Golden Dawn -> Lamaran Floral Courtyard (43.70 -> 60.80s)
    { t: 43.71, x:  47.0, y: -0.10, z:  3.90, lx:  47.2, ly: -0.20, lz: -10.5, seg: 3, stationId: 'st-jaga-jarak' },
    { t: 49.40, x:  48.0, y: -0.10, z:  3.70, lx:  48.0, ly: -0.20, lz: -10.5, seg: 3, stationId: 'st-jaga-jarak' },
    { t: 50.80, x:  57.5, y:  0.15, z:  3.20, lx:  58.0, ly:  0.20, lz: -10.5, seg: 3, stationId: 'st-pulang-haji' },
    { t: 55.20, x:  58.6, y:  0.15, z:  3.10, lx:  58.8, ly:  0.20, lz: -10.5, seg: 3, stationId: 'st-pulang-haji' },
    { t: 56.60, x:  62.2, y: -0.10, z:  3.60, lx:  62.4, ly: -0.20, lz: -10.5, seg: 3, stationId: 'st-lamaran' },
    { t: 60.80, x:  63.2, y: -0.10, z:  3.60, lx:  63.2, ly: -0.20, lz: -10.5, seg: 3, stationId: 'st-lamaran' },

    // Stage 4: OLA SPACE Ceremonial Wings Smooth L->R Glide (60.80 -> 67.60s)
    { t: 60.81, x:  80.0, y: -0.15, z:  3.90, lx:  79.9, ly: -0.35, lz:  -7.8, seg: 4, stationId: 'anchor-ceremonial-wings' },
    { t: 62.60, x:  86.0, y:  0.00, z:  4.50, lx:  86.0, ly: -0.10, lz:  -7.6, seg: 4, stationId: 'anchor-ceremonial-wings' },
    { t: 64.90, x:  86.0, y:  0.00, z:  4.50, lx:  86.0, ly: -0.10, lz:  -7.6, seg: 4, stationId: 'anchor-ceremonial-wings' },
    { t: 66.40, x:  92.2, y: -0.10, z:  3.90, lx:  92.2, ly: -0.25, lz:  -7.8, seg: 4, stationId: 'anchor-ceremonial-wings' },
    { t: 67.60, x:  92.2, y: -0.10, z:  3.90, lx:  92.2, ly: -0.25, lz:  -7.8, seg: 4, stationId: 'anchor-ceremonial-wings' },

    // Finale Starry Night Celestial Dome & Pull-Out (67.60 -> 76.00s)
    { t: 67.61, x: 112.0, y: -0.35, z:  6.40, lx: 112.0, ly:  0.00, lz:  -9.5, seg: 5, stationId: 'st-finale-nikah' },
    { t: 70.60, x: 112.0, y: -0.15, z:  4.80, lx: 112.0, ly:  0.10, lz:  -9.5, seg: 5, stationId: 'st-finale-nikah' },
    { t: 73.60, x: 112.0, y:  0.05, z:  4.60, lx: 112.0, ly:  0.20, lz:  -9.5, seg: 5, stationId: 'st-finale-nikah' },
    { t: 76.00, x: 112.0, y:  1.45, z:  6.20, lx: 112.0, ly:  1.30, lz: -10.0, seg: 5, stationId: 'outro-endsheet' }
  ];

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function sampleWipeVeil(tSec) {
    let maxOp = 0;
    let col = '#FAF6EE';
    for (const w of WIPE_WINDOWS) {
      const dist = Math.abs(tSec - w.tMid);
      if (dist < w.half) {
        const u = 1 - dist / w.half;
        const op = Math.pow(Math.sin(u * Math.PI * 0.5), 1.4) * 0.94;
        if (op > maxOp) {
          maxOp = op;
          col = w.color;
        }
      }
    }
    return { opacity: maxOp, color: col };
  }

  function getReducedMotionPose(tSec) {
    const t = Math.max(0, Math.min(TOTAL_DURATION, tSec));
    let active = STATIONS[STATIONS.length - 1];
    for (let i = 0; i < STATIONS.length; i++) {
      if (t >= STATIONS[i].tStart && t <= STATIONS[i].tEnd) {
        active = STATIONS[i];
        break;
      }
    }
    return {
      x: active.pos[0], y: active.pos[1], z: active.pos[2],
      lx: active.look[0], ly: active.look[1], lz: active.look[2],
      stationId: active.id,
      focalKey: active.id
    };
  }

  function sampleCamera(tSec) {
    const t = Math.max(0, Math.min(TOTAL_DURATION, tSec));
    if (prefersReducedMotion) return getReducedMotionPose(t);

    let i = 0;
    while (i < KEYFRAMES.length - 2 && t > KEYFRAMES[i + 1].t) i++;
    const k1 = KEYFRAMES[i];
    const k2 = KEYFRAMES[i + 1];
    // Never interpolate coordinates across isolated diorama stage boundaries!
    if (k1.seg !== k2.seg) {
      const pick = t >= k2.t ? k2 : k1;
      return {
        x: pick.x, y: pick.y, z: pick.z,
        lx: pick.lx, ly: pick.ly, lz: pick.lz,
        stationId: pick.stationId, focalKey: pick.stationId
      };
    }
    const span = Math.max(0.001, k2.t - k1.t);
    const u = smoothstep(0, 1, (t - k1.t) / span);
    return {
      x: k1.x + (k2.x - k1.x) * u,
      y: k1.y + (k2.y - k1.y) * u,
      z: k1.z + (k2.z - k1.z) * u,
      lx: k1.lx + (k2.lx - k1.lx) * u,
      ly: k1.ly + (k2.ly - k1.ly) * u,
      lz: k1.lz + (k2.lz - k1.lz) * u,
      stationId: k2.stationId,
      focalKey: k2.stationId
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
    copyBtnLabel = '✓ REKENING TERSALIN';
    btnCopy3D.redraw();
    if (btnEl) {
      btnEl.textContent = '✓ Tersalin (1410019016658)';
      setTimeout(() => { btnEl.textContent = 'Salin Mandiri · 1410019016658'; }, 2400);
    }
    showToast('No. Rekening Tersalin');
    setTimeout(() => { copyBtnLabel = 'SALIN REKENING'; btnCopy3D.redraw(); }, 2500);
  }
  canvas.addEventListener('pointermove', e => {
    if (appState !== 'PLAYING' && appState !== 'PAUSED') {
      canvas.style.cursor = 'default';
      return;
    }
    setPointer(e.clientX, e.clientY);
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects([btnMaps3D.mesh, btnCopy3D.mesh]);
    canvas.style.cursor = hits.length ? 'pointer' : 'default';
  });
  // =========================================================================
  // 9. AUDIO & BULLETPROOF MUTE + STATE MACHINE + SKIP FOR REPEAT VISITORS
  // =========================================================================
  let audioCtx = null;
  let nasheedAudio = null;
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

  function ensureNasheed() {
    if (!nasheedAudio) {
      nasheedAudio = new Audio('assets/nasheed.mp3');
      nasheedAudio.preload = 'auto';
      nasheedAudio.loop = true;
    }
    nasheedAudio.muted = muted;
    return nasheedAudio;
  }

  function syncAudioVolume(t) {
    if (!nasheedAudio) return;
    nasheedAudio.muted = muted;
    if (muted) {
      nasheedAudio.volume = 0;
      if (!nasheedAudio.paused) nasheedAudio.pause();
      return;
    }
    const fadeIn = smoothstep(0.9, 2.8, t);
    const fadeOut = 1 - smoothstep(TOTAL_DURATION - 3.2, TOTAL_DURATION - 0.2, t);
    nasheedAudio.volume = Math.max(0, Math.min(1, fadeIn * fadeOut * 0.8));
  }

  let bellAnimAge = 0;
  let bellTriggerElapsed = 0;
  let lastMs = performance.now();

  updateSkipVisibility();

  function finishTourToEndSheet() {
    simTime = TOTAL_DURATION;
    appState = 'ENDED';
    markVisited();
    updateSkipVisibility();
    doorUI.classList.add('hidden');
    ambientControls.classList.remove('visible');
    gestureHint.classList.remove('show');
    endSheet.classList.add('visible');
    if (nasheedAudio) nasheedAudio.pause();
  }

  btnSkip.addEventListener('click', e => {
    e.stopPropagation();
    finishTourToEndSheet();
  });

  function triggerBellAndEnter() {
    if (appState !== 'IDLE') return;
    appState = 'BELL_RING';
    bellTriggerElapsed = 0;
    bellAnimAge = 0.001;
    playBrassBellSound();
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
    const audio = ensureNasheed();
    if (muted) {
      audio.muted = true;
      audio.pause();
      showToast('Suara Dimatikan');
    } else {
      audio.muted = false;
      syncAudioVolume(simTime);
      if (appState === 'PLAYING' || appState === 'BELL_RING') {
        audio.play().catch(() => {});
      }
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
    if (simTime >= TOTAL_DURATION && appState !== 'ENDED') {
      scrubVelocity = 0;
      finishTourToEndSheet();
    } else if (simTime < TOTAL_DURATION && appState === 'ENDED') {
      endSheet.classList.remove('visible');
      appState = 'PAUSED';
      ambientControls.classList.add('visible');
      updateSkipVisibility();
    }
  }

  stageWrap.addEventListener('wheel', e => {
    if (appState === 'IDLE' || appState === 'BELL_RING') return;
    if (e.target.closest('.wishes-list, .end-panel')) return;
    e.preventDefault();
    const clampedDelta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120);
    applySimDelta(clampedDelta * 0.0055);
  }, { passive: false });

  stageWrap.addEventListener('touchstart', e => {
    if (appState === 'IDLE' || appState === 'BELL_RING') return;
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
      if (appState === 'IDLE' || appState === 'BELL_RING') return;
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

    const audio = ensureNasheed();
    if (appState === 'PLAYING') {
      appState = 'PAUSED';
      showToast('Jeda');
      if (audio) audio.pause();
    } else {
      appState = 'PLAYING';
      showToast('Putar');
      if (audio && !muted) audio.play().catch(() => {});
    }
  });

  document.getElementById('btn-replay').addEventListener('click', () => {
    endSheet.classList.remove('visible');
    simTime = 0;
    scrubVelocity = 0;
    inspectYawOffset = 0;
    appState = 'IDLE';
    bellAnimAge = 0;
    markVisited();
    updateSkipVisibility();
    stageWrap.classList.remove('mode-dark');
    doorUI.classList.remove('hidden');
    if (stageWipeVeil) stageWipeVeil.style.opacity = '0';
    bellHotspot.style.pointerEvents = 'auto';
    bellPrompt.style.pointerEvents = 'auto';
    ambientControls.classList.remove('visible');
    gestureHint.classList.remove('show');
    if (nasheedAudio) { nasheedAudio.pause(); nasheedAudio.currentTime = 0; }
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

  function renderWishes() {
    const items = loadWishes();
    if (!items.length) {
      wishesList.innerHTML = `<div class="wish-item" style="opacity:0.7;">Jadilah yang pertama menuliskan doa restu untuk Dina &amp; Zulfan.</div>`;
      return;
    }
    wishesList.innerHTML = items.slice(0, 14).map((w, idx) => {
      const canDelete = Boolean(w.ownerId && w.ownerId === myOwnerId);
      const wid = w.id || `${w.ts || idx}`;
      return `
        <div class="wish-item">
          <div class="wish-head">
            <div style="font-weight:700; color:#e4cb8e;">${escapeHtml(w.name)} · <span style="font-weight:400; font-size:11px; opacity:0.84;">${escapeHtml(w.status)}</span></div>
            ${canDelete ? `<button type="button" class="wish-del-btn" data-del-id="${escapeHtml(wid)}" aria-label="Hapus ucapan">Hapus</button>` : ''}
          </div>
          <div style="margin-top:3px; color:rgba(245,245,220,0.92); line-height:1.4;">${escapeHtml(w.wish)}</div>
        </div>
      `;
    }).join('');
  }
  renderWishes();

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
  // 11B. DOM NARRATIVE BUBBLE SYSTEM (SYNCED TO simTime & stations.json)
  // =========================================================================
  const STORY_BEATS = [
    {
      beat: 1,
      key: '1-dijodohkan',
      stationId: 'st-dijodohkan',
      tStart: 6.2,
      tEnd: 11.4,
      kicker: 'Beat 01 · 2023 · Ruang Perkenalan Awal',
      title: 'Dijodohkan',
      body: 'Berawal dari perkenalan yang sederhana.<br>Dina dan Jopi belum tahu ke mana langkah ini bermuara.',
      role: 'Dina: yang masih menjaga tanya · Jopi: yang mulai dikenalkan',
      plotTwist: '',
      bg: '#FAF6EE',
      fg: '#3A2B1E',
      accent: '#735A42',
      fog: '#EDE4D3',
      dark: false
    },
    {
      beat: 2,
      key: '2-bukber',
      stationId: 'st-bukber',
      tStart: 11.4,
      tEnd: 16.6,
      kicker: 'Beat 02 · ~20 April 2024 · Walking Drums',
      title: 'Bukber Pertama',
      body: 'Buka puasa pertama mempertemukan tawa.<br>Canggung perlahan luruh di meja yang sama.',
      role: 'Dina: yang hadir dengan senyum · Jopi: yang duduk di seberang',
      plotTwist: '',
      bg: '#F7EEDF',
      fg: '#3A2B1E',
      accent: '#9A4629',
      fog: '#E8CEB6',
      dark: false
    },
    {
      beat: 3,
      key: '3-sempro-uc',
      stationId: 'st-sempro-uc',
      tStart: 16.6,
      tEnd: 21.8,
      kicker: 'Beat 03 · Pertengahan Juni 2024 · UC & Ciamso, dekat UNESA',
      title: 'Sempro & UC',
      body: 'Dari ruang sempro hingga meja Ciamso.<br>Langkah kecil mulai sering berjalan beriringan.',
      role: 'Dina: yang mendampingi momen penting · Jopi: yang melangkah lebih dekat',
      plotTwist: '',
      bg: '#FAF4E6',
      fg: '#3A2B1E',
      accent: '#475031',
      fog: '#E5DFC5',
      dark: false
    },
    {
      beat: 4,
      key: '4-nonton-tunjungan',
      stationId: 'st-cw-tunjungan',
      tStart: 21.8,
      tEnd: 27.0,
      kicker: 'Beat 04 · ~28 Juni 2024 · CW & Jalan Tunjungan',
      title: 'Nonton & Tunjungan',
      body: 'Usai menonton di CW, malam berlanjut ke Tunjungan.<br>Obrolan ringan terasa enggan segera pulang.',
      role: 'Dina: yang menikmati langkah malam · Jopi: yang menyusuri Tunjungan bersama',
      plotTwist: '',
      bg: '#F4E9D6',
      fg: '#3A2B1E',
      accent: '#7D2F33',
      fog: '#DFC7A7',
      dark: false
    },
    {
      beat: 5,
      key: '5-chat-pertama',
      stationId: 'st-chat',
      tStart: 27.0,
      tEnd: 32.5,
      kicker: 'Beat 05 · ~29 Jun – 3 Jul 2024 · Ruang Pesan',
      title: 'Chat Pertama',
      body: 'Plot twist: pesan pertama akhirnya terkirim.<br>Sebuah sapaan singkat membuka keberanian baru.',
      role: 'Dina: yang menyambut sapaan · Jopi: yang memberanikan diri menyapa',
      plotTwist: '✦ Plot Twist #1',
      bg: '#FDF6EB',
      fg: '#3A2B1E',
      accent: '#9C4930',
      fog: '#F2D6BF',
      dark: false
    },
    {
      beat: 6,
      key: '6-surat-opak',
      stationId: 'st-surat',
      tStart: 32.5,
      tEnd: 38.2,
      kicker: 'Beat 06 · 4 Juli 2024 · Urban Wagyu, Jalan Opak',
      title: 'Surat',
      body: 'Di bawah temaram Jalan Opak, sepucuk surat diserahkan.<br>Niat yang jernih terucap tanpa ragu.',
      role: 'Dina: yang menerima sepucuk surat · Jopi: yang menuliskan kesungguhan',
      plotTwist: '',
      bg: '#F8EFE0',
      fg: '#3A2B1E',
      accent: '#6B2337',
      fog: '#E3CEAE',
      dark: false
    },
    {
      beat: 7,
      key: '7-kata-ayah',
      stationId: 'st-kata-ayah',
      tStart: 38.2,
      tEnd: 43.7,
      kicker: 'Beat 07 · Oktober 2024 · Rumah / Peralihan',
      title: 'Kata Ayah',
      body: 'Restu keluarga menjadi pengingat yang teduh.<br>Segala niat baik perlu diuji oleh waktu.',
      role: 'Dina: putri yang mendengar nasihat · Jopi: yang belajar menimbang kesiapan',
      plotTwist: '',
      bg: '#EFE5DA',
      fg: '#3A2B1E',
      accent: '#6B4A59',
      fog: '#D5C3B8',
      dark: false
    },
    {
      beat: 8,
      key: '8-jaga-jarak',
      stationId: 'st-jaga-jarak',
      tStart: 43.7,
      tEnd: 49.4,
      kicker: 'Beat 08 · Akhir 2024 – 2025 · Hening / Ruang Berjarak',
      title: 'Jaga Jarak',
      body: 'Kami memilih hening dan menjaga jarak.<br>Masing-masing belajar bertumbuh dalam doa.',
      role: 'Dina: yang menjaga hati dalam diam · Jopi: yang menata diri dalam jarak',
      plotTwist: '',
      bg: '#EEF2F6',
      fg: '#263547',
      accent: '#3E5873',
      fog: '#C7D4E0',
      dark: false
    },
    {
      beat: 9,
      key: '9-pulang-haji',
      stationId: 'st-pulang-haji',
      tStart: 49.4,
      tEnd: 55.2,
      kicker: 'Beat 09 · Juni 2026 · Ruang Doa',
      title: 'Pulang Haji',
      body: 'Plot twist: pulang dari Tanah Suci membawa ketetapan hati.<br>Doa yang terjaga menemukan jalan pulangnya.',
      role: 'Dina: yang terus menanti dalam doa · Jopi: yang pulang membawa keteguhan',
      plotTwist: '✦ Plot Twist #2',
      bg: '#FCF5E8',
      fg: '#3A2B1E',
      accent: '#855B1E',
      fog: '#F2DCBA',
      dark: false
    },
    {
      beat: 10,
      key: '10-lamaran',
      stationId: 'st-lamaran',
      tStart: 55.2,
      tEnd: 60.8,
      kicker: 'Beat 10 · 25 Oktober 2026 · Rumah Dina',
      title: 'Lamaran',
      body: 'Setelah penantian panjang dan beberapa kali diundur,<br>keluarga akhirnya duduk bersama mengikat niat.',
      role: 'Dina: yang dipinang di rumah keluarga · Jopi: yang datang meminang bersama keluarga',
      plotTwist: '',
      bg: '#F6EFE2',
      fg: '#3A2B1E',
      accent: '#475031',
      fog: '#E4DEC8',
      dark: false
    },
    {
      beat: 11,
      key: '11-pernikahan',
      stationId: 'st-finale-nikah',
      tStart: 67.6,
      tEnd: 73.6,
      kicker: 'Beat 11 · 14 Agustus 2027 · OLA SPACE, The GreenLake ClubHouse, Surabaya',
      title: 'Pernikahan',
      body: 'Di bawah langit malam berbintang, janji suci dipersatukan.<br>Dina &amp; Zulfan melangkah menuju hidup bersama.',
      role: 'Dina & Zulfan: Mempelai · Pengikat Janji Suci',
      plotTwist: '',
      bg: '#18233C',
      fg: '#F7F1E3',
      accent: '#E9C97B',
      fog: '#243456',
      dark: true
    }
  ];

  function cubicBezierY(p1x, p1y, p2x, p2y, x) {
    const cx = 3 * p1x;
    const bx = 3 * (p2x - p1x) - cx;
    const ax = 1 - cx - bx;
    const cy = 3 * p1y;
    const by = 3 * (p2y - p1y) - cy;
    const ay = 1 - cy - by;
    let t = x;
    for (let i = 0; i < 5; i++) {
      const xt = ((ax * t + bx) * t + cx) * t - x;
      const dxt = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(dxt) < 1e-5) break;
      t = Math.max(0, Math.min(1, t - xt / dxt));
    }
    return ((ay * t + by) * t + cy) * t;
  }

  let activeBubbleKey = '';

  function updateStoryBubble(tSec) {
    if (!storyBubble) return;
    if (appState === 'IDLE' || appState === 'BELL_RING' || appState === 'ENDED') {
      if (activeBubbleKey !== '') {
        activeBubbleKey = '';
      }
      storyBubble.classList.add('is-hidden');
      storyBubble.classList.remove('is-active');
      storyBubble.dataset.phase = 'hidden';
      storyBubble.style.opacity = '0';
      storyBubble.style.transform = reducedMotionQuery && reducedMotionQuery.matches ? 'none' : 'scale(0.90)';
      return;
    }

    const beat = STORY_BEATS.find(b => tSec >= b.tStart && tSec < b.tEnd);
    if (!beat) {
      activeBubbleKey = '';
      storyBubble.classList.add('is-hidden');
      storyBubble.classList.remove('is-active');
      storyBubble.dataset.phase = 'hidden';
      storyBubble.style.opacity = '0';
      storyBubble.style.transform = reducedMotionQuery && reducedMotionQuery.matches ? 'none' : 'scale(0.90)';
      return;
    }

    if (activeBubbleKey !== beat.key) {
      activeBubbleKey = beat.key;
      storyBubble.dataset.chapter = beat.key;
      storyBubble.style.setProperty('--bubble-bg', beat.bg);
      storyBubble.style.setProperty('--bubble-fg', beat.fg);
      storyBubble.style.setProperty('--bubble-accent', beat.accent);
      storyBubble.style.setProperty('--bubble-fog', beat.fog);
      storyBubble.classList.toggle('is-dark-chapter', Boolean(beat.dark));

      bubbleKicker.textContent = beat.kicker;
      bubbleTitle.textContent = beat.title;
      bubbleBody.innerHTML = beat.body;
      bubbleRoleText.textContent = beat.role;

      if (beat.plotTwist) {
        bubbleTwist.textContent = beat.plotTwist;
        bubbleTwist.hidden = false;
      } else {
        bubbleTwist.textContent = '';
        bubbleTwist.hidden = true;
      }

      bubbleMonogram.src = beat.dark ? 'assets/monogram_zd_gold.png' : 'assets/monogram_zd_espresso.png';
    }

    const reduceMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
    const enterDur = reduceMotion ? 0.30 : 0.50;
    const exitDur = reduceMotion ? 0.30 : 0.40;
    const elapsed = tSec - beat.tStart;
    const remaining = beat.tEnd - tSec;

    let opacity = 1.0;
    let scale = 1.0;
    let phase = 'hold';

    if (elapsed < enterDur) {
      phase = 'enter';
      const u = Math.max(0, Math.min(1, elapsed / enterDur));
      const eased = reduceMotion ? u : cubicBezierY(0.22, 1.0, 0.36, 1.0, u);
      opacity = eased;
      scale = reduceMotion ? 1.0 : (0.90 + 0.10 * eased);
    } else if (remaining < exitDur) {
      phase = 'exit';
      const u = Math.max(0, Math.min(1, 1.0 - remaining / exitDur));
      const eased = reduceMotion ? u : cubicBezierY(0.42, 0.0, 1.0, 1.0, u);
      opacity = 1.0 - eased;
      scale = reduceMotion ? 1.0 : (1.00 + 0.04 * eased);
    }

    storyBubble.classList.remove('is-hidden');
    storyBubble.classList.add('is-active');
    storyBubble.dataset.phase = phase;
    storyBubble.style.opacity = opacity.toFixed(3);
    storyBubble.style.transform = reduceMotion ? 'none' : `scale(${scale.toFixed(4)})`;
  }

  if (document.fonts) {
    Promise.allSettled([
      document.fonts.load('400 84px "Alex Brush"'),
      document.fonts.load('600 44px "Cormorant Garamond"'),
      document.fonts.load('700 44px "Cormorant Garamond"'),
      document.fonts.load('italic 600 44px "Cormorant Garamond"'),
      document.fonts.load('700 76px "Amiri"')
    ]).then(() => document.fonts.ready).then(() => {
      dynamicCanvases.forEach(fn => fn());
    });
  }
  setInterval(() => {
    if (stage4Group.visible) calendarMirrorCue.redraw();
  }, 1000);


  // =========================================================================
  // 13. RENDER & ANIMATION LOOP (4-STAGE PAINTERLY WORLD + WIPES + SCRIBBLE)
  // =========================================================================
  const bellProjVec = new THREE.Vector3();
  const smoothLookVec = new THREE.Vector3(-44.0, 0.0, 0.0);
  let lastDdayRedrawMs = 0;
  let lastScribbleRedrawMs = 0;

  function renderFrame(nowMs, dt) {
    const wc = nowMs * 0.001;
    calAnimPhase = wc;

    // Gentle Pond Seal Brass Bell physics
    let bellAngle = prefersReducedMotion ? 0 : Math.sin(wc * 1.4) * 0.028;
    if (bellAnimAge > 0 && bellAnimAge < 3.8) {
      bellAnimAge += dt;
      if (!prefersReducedMotion) {
        bellAngle += Math.sin(bellAnimAge * 11.2) * Math.exp(-bellAnimAge * 1.05) * 0.46;
      }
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

    camera.position.set(pose.x, pose.y, pose.z);
    if (appState === 'PLAYING' && !snapCameraLook && !prefersReducedMotion) {
      const alphaLook = 1 - Math.exp(-dt * 9.0);
      smoothLookVec.lerp({ x: pose.lx, y: pose.ly, z: pose.lz }, alphaLook);
    } else {
      snapCameraLook = false;
      smoothLookVec.set(pose.lx, pose.ly, pose.lz);
    }
    camera.lookAt(smoothLookVec);

    // Stage-0 Pond Bell projection & Fade out on zoom-in
    const bellAlpha = 1.0 - smoothstep(1.2, 2.2, simTime);
    bellPivot.visible = bellAlpha > 0.02;
    bellMesh.material.opacity = bellAlpha;
    if (appState === 'IDLE') {
      bellProjVec.copy(bellWorldCenter).project(camera);
      bellHotspot.style.left = `${((bellProjVec.x * 0.5 + 0.5) * stageWrap.clientWidth).toFixed(1)}px`;
      bellHotspot.style.top = `${((-bellProjVec.y * 0.5 + 0.5) * stageWrap.clientHeight).toFixed(1)}px`;
    }

    // Active Diorama Stage Culling for rock-solid GPU performance on mobile
    coverGroup.visible = simTime < 2.6;
    stage1Group.visible = simTime >= 2.1 && simTime <= 11.8;
    stage2Group.visible = simTime >= 11.0 && simTime <= 44.2;
    stage3Group.visible = simTime >= 43.2 && simTime <= 61.3;
    stage4Group.visible = simTime >= 60.4 && simTime <= 68.0;
    finaleGroup.visible = simTime >= 67.2;

    // Seamless Watercolor Cloud Wipe across panoramic stage jumps
    if (stageWipeVeil) {
      const wipe = sampleWipeVeil(simTime);
      stageWipeVeil.style.opacity = wipe.opacity.toFixed(3);
      if (wipe.opacity > 0.01) {
        stageWipeVeil.style.backgroundColor = wipe.color;
      }
    }

    // Sky/Atmosphere palette interpolation
    scene.background.copy(temp.bg);
    scene.fog.color.copy(temp.fog);
    stageWrap.classList.toggle('mode-dark', temp.dark > 0.6);

    // Subtle organic botanical sway & envelope float (disabled in reduced-motion)
    const motionAmp = prefersReducedMotion ? 0 : 1;
    m1Ginkgo.rotation.z = motionAmp * Math.sin(wc * 0.95) * 0.03;
    m1OrchidL.rotation.z = motionAmp * Math.sin(wc * 0.65) * 0.015;
    m2LampsRed.rotation.z = motionAmp * Math.sin(wc * 0.6) * 0.018;
    m2LampGreen.rotation.z = motionAmp * Math.cos(wc * 0.55) * 0.018;
    if (chatEnvelopeGroup) {
      chatEnvelopeGroup.position.y = -0.60 + motionAmp * Math.sin(wc * 1.8) * 0.10;
      chatEnvelopeGroup.rotation.y = motionAmp * Math.sin(wc * 0.9) * 0.20;
    }
    if (finaleCloudCue && finaleCloudCue.mesh) {
      finaleCloudCue.mesh.visible = simTime < 73.6;
    }

    // Smooth animated calligraphy ink wave on Groom cloud [SCRIBBLE-ORTU-ZULFAN]
    if (simTime >= 2.2 && simTime <= 7.0) {
      if (appState === 'PLAYING' && !prefersReducedMotion && (nowMs - lastScribbleRedrawMs > 60)) {
        lastScribbleRedrawMs = nowMs;
        scribbleAnimProgress = 0.20 + 0.80 * (0.5 - 0.5 * Math.cos(wc * 2.1));
        groomCloudCue.redraw();
      } else if ((appState !== 'PLAYING' || prefersReducedMotion) && scribbleAnimProgress < 0.999) {
        scribbleAnimProgress = 1.0;
        groomCloudCue.redraw();
      }
    }

    // Live D-Day '14' pulse refresh while viewing Anchor II Save The Date
    if (simTime >= 60.6 && simTime <= 67.8 && (nowMs - lastDdayRedrawMs > 90)) {
      lastDdayRedrawMs = nowMs;
      calendarMirrorCue.redraw();
    }

    updateStoryBubble(simTime);

    if (!prefersReducedMotion) {
      const posAttr = mGeo.attributes.position;
      for (let i = 0; i < MOTE_COUNT; i++) {
        posAttr.array[i * 3 + 1] += Math.sin(wc * 0.75 + mPhase[i]) * 0.0014;
      }
      posAttr.needsUpdate = true;
    }

    syncAudioVolume(simTime);

    const inMoment2 = simTime >= 38.2;
    const progressPct = Math.max(0, Math.min(100, ((simTime - 1.8) / (TOTAL_DURATION - 1.8)) * 100));
    threadFill.style.height = `${progressPct.toFixed(1)}%`;
    lblM1.classList.toggle('active', !inMoment2);
    lblM2.classList.toggle('active', inMoment2);

    renderer.render(scene, camera);
  }

  function animate(nowMs) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.14, (nowMs - lastMs) / 1000);
    lastMs = nowMs;

    if (appState === 'BELL_RING') {
      bellTriggerElapsed += dt;
      if (bellTriggerElapsed >= 0.92) {
        appState = 'PLAYING';
        simTime = 0;
        doorUI.classList.add('hidden');
        ambientControls.classList.add('visible');
        updateSkipVisibility();
        gestureHint.classList.add('show');
        setTimeout(() => gestureHint.classList.remove('show'), 4800);
        const audio = ensureNasheed();
        if (audio && !muted) { audio.currentTime = 0; audio.play().catch(() => {}); }
      }
    } else if (appState === 'PLAYING') {
      simTime += dt;
      if (simTime >= TOTAL_DURATION) {
        finishTourToEndSheet();
      }
    }

    if (Math.abs(scrubVelocity) > 0.02 && touchStartY === null && (appState === 'PLAYING' || appState === 'PAUSED')) {
      applySimDelta(scrubVelocity * dt);
      scrubVelocity *= Math.exp(-dt * 6.5);
    }

    renderFrame(nowMs, dt);
  }

  requestAnimationFrame(animate);
})();
