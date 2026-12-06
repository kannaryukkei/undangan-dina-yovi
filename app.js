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
  // 4. MOMENT 1: IVORY DRAPERY SANCTUARY & SCULPTURAL BOTANICAL CONSERVATORY
  // =========================================================================
  const m1Group = new THREE.Group();
  scene.add(m1Group);

  addPlane(m1Group, 'assets/m1_archway_wall.webp', 25.0, 14.8, 0, 0.55, -15.2, {
    transparent: true, alphaTest: 0.14, depthWrite: true, side: THREE.DoubleSide, renderOrder: 3
  });

  addPlane(m1Group, 'assets/momen1_akad.jpg', 24.0, 11.8, -6.9, 1.8, -4.5, { transparent: false, rotY: Math.PI / 2, renderOrder: 0 });
  addPlane(m1Group, 'assets/momen1_akad.jpg', 24.0, 11.8, 6.9, 1.8, -4.5, { transparent: false, rotY: -Math.PI / 2, renderOrder: 0 });
  addPlane(m1Group, 'assets/m1_ivory_canopy.jpg', 15.0, 22.8, 0, 7.2, -4.5, { transparent: false, rotX: Math.PI / 2, renderOrder: 0 });

  const m1FloorTex = loadTex('assets/m1_floor_stone.jpg');
  m1FloorTex.wrapS = THREE.MirroredRepeatWrapping;
  m1FloorTex.wrapT = THREE.MirroredRepeatWrapping;
  m1FloorTex.repeat.set(3, 4);
  const m1Floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 22.4),
    new THREE.MeshBasicMaterial({ map: m1FloorTex })
  );
  m1Floor.rotation.x = -Math.PI / 2;
  m1Floor.position.set(0, -3.8, -4.1);
  m1Group.add(m1Floor);

  // Botanical Garden Sculptures in Room 1
  addPlane(m1Group, 'assets/olive_drape.webp', 3.8, 8.2, -5.8, 0.4, -6.2, { rotY: 0.34, alphaTest: 0.16, depthWrite: true, renderOrder: 3 });
  addPlane(m1Group, 'assets/olive_drape.webp', 3.8, 8.2, 5.8, 0.4, -6.8, { rotY: -0.34, alphaTest: 0.16, depthWrite: true, renderOrder: 3 });
  addPlane(m1Group, 'assets/botanical_calla_vase.png', 1.95, 3.05, -2.95, groundY(3.05), -2.0, { rotY: 0.22, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_altar_white.png', 2.20, 3.30, 3.10, groundY(3.30), -2.6, { rotY: -0.24, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_moss_arch.png', 2.80, 3.15, -5.25, groundY(3.15), -6.6, { rotY: 0.30, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });

  const m1OrchidL = addPlane(m1Group, 'assets/botanical_orchid_stand.png', 2.55, 3.05, -2.75, groundY(3.05), -10.5, { rotY: 0.14, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_berry_plinth.png', 2.55, 3.15, 2.85, groundY(3.15), -10.5, { rotY: -0.14, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_altar_white.png', 2.30, 3.45, 5.85, groundY(3.45), -11.0, { rotY: -0.30, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  const m1Ginkgo = addPlane(m1Group, 'assets/ginkgo.png', 1.10, 1.95, -3.75, -0.65, -10.2, { rotY: 0.12, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });

  addContactShadow(m1Group, -2.95, -2.0, 1.05, 0.65, -3.79);
  addContactShadow(m1Group, 3.10, -2.6, 1.15, 0.70, -3.79);
  addContactShadow(m1Group, -5.25, -6.6, 1.35, 0.75, -3.79);
  addContactShadow(m1Group, 4.45, -11.3, 1.5, 0.9, -3.79);
  addContactShadow(m1Group, -2.75, -10.5, 1.25, 0.75, -3.79);
  addContactShadow(m1Group, 2.85, -10.5, 1.25, 0.75, -3.79);
  addContactShadow(m1Group, 5.85, -11.0, 1.2, 0.75, -3.79);
  addContactShadow(m1Group, -3.88, -6.8, 1.6, 0.9, -3.79);
  addContactShadow(m1Group, 0.0, -15.55, 1.65, 0.85, -3.79, 0.72);

  // Left Sanctuary Sage Baroque Oval Mirror (QS. Ar-Rum : 21)
  addPlane(m1Group, 'assets/mirror_sage_oval.webp', 3.75, 5.48, -3.9, 0.95, -7.1, { rotY: 0.28, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  makeTextPlane(m1Group, 1280, 1720, 2.55, 3.43, -3.88, 0.88, -7.00, 0.28, (ctx, w, h) => {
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
    const nextY = drawWrapped(
      ctx,
      '“Dan di antara tanda-tanda kebesaran-Nya ialah Dia menciptakan pasangan-pasangan untukmu agar kamu cenderung dan merasa tenteram kepadanya, serta menjadikan di antaramu rasa kasih dan sayang.”',
      w / 2, 800, w * 0.76, 78
    );

    ctx.fillStyle = '#6B2337';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('QS. AR-RUM : 21', w / 2, nextY + 54);
  });

  // Moment 1 Opening Cloud Title
  makeTextPlane(m1Group, 1400, 800, 2.60, 1.48, 0.0, 0.85, -2.4, 0, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.90);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6B2337';
    ctx.font = '700 38px "Cormorant Garamond", serif';
    ctx.fillText('U N D A N G A N  P E R N I K A H A N', w / 2, 245);

    ctx.fillStyle = '#3A2B1E';
    ctx.font = '400 144px "Alex Brush", cursive';
    ctx.fillText('Dina & Zulfan', w / 2, 425);

    ctx.fillStyle = '#475031';
    ctx.font = '700 40px "Cormorant Garamond", serif';
    ctx.fillText('S A B T U ,  1 4  A G U S T U S  2 0 2 7', w / 2, 545);
  }, {
    fadeFull: 6.5,
    fadeStart: 10.5,
    timeFn: t => smoothstep(0.8, 1.8, t) * (1 - smoothstep(2.8, 3.8, t))
  });

  // Bride & Groom Floating Ethereal White Clouds (Anchor I)
  makeTextPlane(m1Group, 1360, 740, 2.68, 1.46, -1.35, 0.35, -9.60, 0.08, (ctx, w, h) => {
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

    ctx.fillStyle = '#3A2B1E';
    ctx.font = '600 40px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Putri Kedua dari Bapak Yahya Ansari Nasution & Ibu Kartika Maya Dewi', w / 2, 425, w * 0.64, 54);
  }, { fadeFull: 9.8, fadeStart: 13.5 });

  let scribbleAnimProgress = 1.0;
  const groomCloudCue = makeTextPlane(m1Group, 1360, 740, 2.68, 1.46, 1.35, -0.02, -9.60, -0.08, (ctx, w, h) => {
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

    ctx.fillStyle = '#3A2B1E';
    ctx.font = '600 38px "Cormorant Garamond", serif';
    ctx.fillText('Putra Ketiga dari Bapak & Ibu', w / 2, 425);
    drawParentScribble(ctx, w / 2, 505, 460, '#5E4936', scribbleAnimProgress);
  }, { fadeFull: 9.8, fadeStart: 13.5 });

  // Unobstructed Right Wing: Fluted Limestone Akad Stele
  addPlane(m1Group, 'assets/m1_akad_pedestal.webp', 4.30, 7.70, 4.45, -0.55, -11.5, { rotY: -0.32, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  makeTextPlane(m1Group, 1024, 1400, 1.90, 2.60, 4.38, 0.45, -11.30, -0.32, (ctx, w, h) => {
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 248, 230, 0.9)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#6B2337';
    ctx.font = '700 50px "Cormorant Garamond", serif';
    ctx.fillText('A K A D  N I K A H', w / 2, 330);

    ctx.fillStyle = '#3A2B1E';
    ctx.font = '400 124px "Alex Brush", cursive';
    ctx.fillText('Janji Suci', w / 2, 495);

    ctx.strokeStyle = 'rgba(194, 162, 101, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w * 0.30, 565); ctx.lineTo(w * 0.70, 565); ctx.stroke();

    ctx.fillStyle = '#3A2B1E';
    ctx.font = '700 60px "Cormorant Garamond", serif';
    ctx.fillText('Sabtu, 14 Agustus 2027', w / 2, 680);

    ctx.fillStyle = '#475031';
    ctx.font = '700 58px "Cormorant Garamond", serif';
    ctx.fillText('15.00 – 16.00 WIB', w / 2, 770);

    ctx.fillStyle = '#3A2B1E';
    ctx.font = '700 50px "Cormorant Garamond", serif';
    ctx.fillText('O L A  S P A C E', w / 2, 915);
    ctx.font = '500 44px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'The GreenLake ClubHouse, Lidah Kulon, Surabaya', w / 2, 995, w * 0.50, 58);
  });

  // =========================================================================
  // 4B. THRESHOLD CENTERPIECE #1: STANDING COUPLE FIGURE & "DOA & HARAPAN" CLOUD
  // =========================================================================
  const thresholdGroup = new THREE.Group();
  scene.add(thresholdGroup);

  const coupleHaloMat = new THREE.MeshBasicMaterial({
    map: glowTex, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const coupleHalo = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 5.2), coupleHaloMat);
  coupleHalo.position.set(0.0, -1.35, -15.72);
  coupleHalo.renderOrder = 5;
  thresholdGroup.add(coupleHalo);

  const coupleMesh = addPlane(thresholdGroup, 'assets/couple_standing.webp', 2.72, 3.84, 0.0, groundY(3.84, 0.02), -15.55, {
    transparent: true, alphaTest: 0.02, depthWrite: false, side: THREE.DoubleSide, renderOrder: 6
  });

  makeTextPlane(thresholdGroup, 1440, 1120, 3.45, 2.68, 0.0, 1.58, -15.15, 0, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.90);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 245, 0.98)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6B2337';
    ctx.font = '700 42px "Cormorant Garamond", serif';
    ctx.fillText('D O A  &  R E S T U', w / 2, 265);

    ctx.fillStyle = '#3A2B1E';
    ctx.font = 'italic 600 48px "Cormorant Garamond", serif';
    const ny = drawWrapped(
      ctx,
      'Kehadiran, ucapan hangat, dan doa restu Anda adalah hadiah yang amat kami cintai di awal langkah ini. Semoga rumah tangga kami senantiasa dinaungi sakinah, mawaddah, dan rahmah.',
      w / 2, 385, w * 0.64, 66
    );

    ctx.fillStyle = '#6B2337';
    ctx.font = '400 122px "Alex Brush", cursive';
    ctx.fillText('Dina & Zulfan', w / 2, ny + 82);
  }, {
    fadeFull: 8.0,
    fadeStart: 11.5,
    timeFn: t => smoothstep(4.2, 4.9, t) * (1 - smoothstep(5.9, 6.6, t))
  });

  // =========================================================================
  // 5. MOMENT 2: LUMINOUS WATERCOLOR STORYBOOK GALLERY & STARRY FINALE DOME
  // =========================================================================
  const m2Group = new THREE.Group();
  scene.add(m2Group);

  // Soft warm ivory-tinted portal drapery at Room 1 -> Room 2 archway
  addPlane(m2Group, 'assets/m2_portal_curtains.png', 18.0, 10.12, 0, -0.1, -16.2, {
    side: THREE.DoubleSide, alphaTest: 0.06, color: 0xC8A58E, opacity: 0.72, renderOrder: 3
  });

  // Luminous Watercolor Corridor Walls & Ceiling (z = -15.2 to -98.0, tinted dynamically!)
  const m2WallMat = new THREE.MeshBasicMaterial({ map: m2WallWatercolorTex, color: 0xF5EFE6 });
  const m2WallLeft = new THREE.Mesh(new THREE.PlaneGeometry(86.0, 14.2), m2WallMat);
  m2WallLeft.position.set(-10.4, 2.8, -57.5);
  m2WallLeft.rotation.y = Math.PI / 2;
  m2Group.add(m2WallLeft);

  const m2WallRight = new THREE.Mesh(new THREE.PlaneGeometry(86.0, 14.2), m2WallMat);
  m2WallRight.position.set(10.4, 2.8, -57.5);
  m2WallRight.rotation.y = -Math.PI / 2;
  m2Group.add(m2WallRight);

  const m2CeilMat = new THREE.MeshBasicMaterial({ map: m2CeilWatercolorTex, color: 0xF8F2E7 });
  const m2Ceil = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 86.0), m2CeilMat);
  m2Ceil.rotation.x = Math.PI / 2;
  m2Ceil.position.set(0, 9.2, -57.5);
  m2Group.add(m2Ceil);

  // Gold Cove Cornice along the Gallery Hall
  const coveMat = new THREE.MeshBasicMaterial({ color: 0xC2A265 });
  function addCove(w, x, y, z, rotY) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.16), coveMat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m2Group.add(m);
  }
  addCove(85.0, -10.3, 8.9, -57.5, Math.PI / 2);
  addCove(85.0, 10.3, 8.9, -57.5, -Math.PI / 2);

  // Luminous Warm Travertine Floor for Moment 2 (tinted by chapter temperature!)
  const m2FloorTex = loadTex('assets/m1_floor_stone.jpg');
  m2FloorTex.wrapS = THREE.MirroredRepeatWrapping;
  m2FloorTex.wrapT = THREE.MirroredRepeatWrapping;
  m2FloorTex.repeat.set(4, 14);
  const m2FloorMat = new THREE.MeshBasicMaterial({ map: m2FloorTex, color: 0xEDE2CF });
  const m2Floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 114), m2FloorMat);
  m2Floor.rotation.x = -Math.PI / 2;
  m2Floor.position.set(0, -3.81, -72.0);
  m2Group.add(m2Floor);

  // Soft watercolor pastel pilasters along the corridor so side views look richly architectural
  for (let pz = -20; pz >= -92; pz -= 9) {
    addPlane(m2Group, m2WallWatercolorTex, 1.3, 13.0, -10.1, 2.7, pz, { transparent: false, rotY: Math.PI / 2, color: 0xEFE2CC, renderOrder: 1 });
    addPlane(m2Group, m2WallWatercolorTex, 1.3, 13.0, 10.1, 2.7, pz, { transparent: false, rotY: -Math.PI / 2, color: 0xEFE2CC, renderOrder: 1 });
  }

  // =========================================================================
  // 5A. STORYBOOK 3D VIGNETTES FOR ALL 11 NARRATIVE BEATS
  // =========================================================================
  function makeWatercolorCardTex(w, h, bgHex, accentHex, drawInnerFn) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const redraw = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(18, 18, w - 36, h - 36, 36);
      ctx.fillStyle = bgHex;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(194, 162, 101, 0.85)';
      ctx.stroke();

      ctx.beginPath();
      ctx.roundRect(36, 36, w - 72, h - 72, 24);
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = accentHex;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      if (drawInnerFn) drawInnerFn(ctx, w, h);
      tex.needsUpdate = true;
    };
    redraw();
    dynamicCanvases.push(redraw);
    return tex;
  }

  function addVignetteArchFrame(group, x, z, rotY, archColor, trimColor, width = 3.6, height = 4.5) {
    const tex = makeCanvasTex(512, 640, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(28, h - 20);
      ctx.lineTo(28, 210);
      ctx.arc(w / 2, 210, w / 2 - 28, Math.PI, 0, false);
      ctx.lineTo(w - 28, h - 20);
      ctx.closePath();
      ctx.fillStyle = archColor;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = trimColor;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(48, h - 32);
      ctx.lineTo(48, 215);
      ctx.arc(w / 2, 215, w / 2 - 48, Math.PI, 0, false);
      ctx.lineTo(w - 48, h - 32);
      ctx.closePath();
      ctx.setLineDash([12, 8]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(138, 107, 50, 0.65)';
      ctx.stroke();
      ctx.restore();
    });
    const m = addPlane(group, tex, width, height, x, groundY(height, 0.02), z, {
      rotY, alphaTest: 0.08, depthWrite: true, renderOrder: 4
    });
    addContactShadow(group, x, z, width * 0.45, 0.9, -3.80);
    return m;
  }

  function addPedestal3D(group, x, z, rTop = 0.55, rBot = 0.68, h = 1.65, colorHex = 0xEFE5D4) {
    const pMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0xC2A265 });
    const g = new THREE.Group();
    g.position.set(x, -3.80 + h * 0.5, z);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 16), pMat);
    g.add(col);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 1.18, rTop * 1.12, 0.14, 16), trimMat);
    cap.position.y = h * 0.5;
    g.add(cap);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 1.12, rBot * 1.22, 0.18, 16), trimMat);
    base.position.y = -h * 0.5 + 0.09;
    g.add(base);
    group.add(g);
    addContactShadow(group, x, z, rBot * 1.8, rBot * 1.4, -3.80);
    return g;
  }

  // --- BEAT 1: st-dijodohkan [-3.85, 0.35, -22.8] (Krem netral, parchment scrolls) ---
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, -4.35, -23.3, 0.38, '#FAF6EE', '#C2A265', 3.7, 4.7);
    const scrollTex = makeWatercolorCardTex(720, 920, '#F5EFE6', '#9C856E', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#735A42';
      ctx.font = '700 32px "Cormorant Garamond", serif';
      ctx.fillText('B A B  I  ·  2 0 2 3', w / 2, 130);
      ctx.fillStyle = '#3A2B1E';
      ctx.font = '400 84px "Alex Brush", cursive';
      ctx.fillText('Dijodohkan', w / 2, 235);
      // Watercolor ribbon & two gentle botanical twigs
      ctx.strokeStyle = '#9C856E';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.25, 310);
      ctx.quadraticCurveTo(w * 0.5, 280, w * 0.75, 310);
      ctx.stroke();
      ctx.fillStyle = '#735A42';
      ctx.beginPath(); ctx.arc(w / 2, 300, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3A2B1E';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      drawWrapped(ctx, 'Ruang Perkenalan Awal', w / 2, 420, w * 0.7, 52);
      // Watercolor ink illustration of two parchment scrolls tied in sage ribbon
      ctx.fillStyle = '#EAE0CE';
      ctx.fillRect(w * 0.28, 520, w * 0.44, 210);
      ctx.strokeStyle = '#C2A265';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.28, 520, w * 0.44, 210);
      ctx.fillStyle = '#475031';
      ctx.fillRect(w * 0.27, 615, w * 0.46, 22);
    });
    addPlane(g, scrollTex, 2.25, 2.86, -3.75, -0.32, -22.55, { rotY: 0.38, alphaTest: 0.05, renderOrder: 6 });
    addPlane(g, 'assets/botanical_calla_vase.png', 1.75, 2.75, -5.65, groundY(2.75), -22.4, { rotY: 0.42, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
    addContactShadow(g, -5.65, -22.4, 0.9, 0.6, -3.80);
  }

  // --- BEAT 2: st-bukber [3.85, 0.35, -29.8] (Walking Drums — cafe lantern arch) ---
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, 4.35, -30.3, -0.38, '#F7EEDF', '#C97A57', 3.8, 4.8);
    // Warm cafe table & brass lanterns illustration
    const bukberTex = makeWatercolorCardTex(740, 920, '#FDF5E8', '#9A4629', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9A4629';
      ctx.font = '700 32px "Cormorant Garamond", serif';
      ctx.fillText('B A B  I I  ·  ~ 2 0  A P R I L  2 0 2 4', w / 2, 130);
      ctx.fillStyle = '#3A2B1E';
      ctx.font = '400 80px "Alex Brush", cursive';
      ctx.fillText('Walking Drums', w / 2, 235);
      // Two warm terracotta cafe lanterns & table with dates/tea
      for (const lx of [w * 0.34, w * 0.66]) {
        ctx.strokeStyle = '#9A4629'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(lx, 280); ctx.lineTo(lx, 360); ctx.stroke();
        const lg = ctx.createRadialGradient(lx, 405, 8, lx, 405, 76);
        lg.addColorStop(0, 'rgba(255, 224, 150, 0.92)');
        lg.addColorStop(1, 'rgba(221, 161, 94, 0)');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, 405, 76, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#DDA15E';
        ctx.beginPath(); ctx.roundRect(lx - 26, 360, 52, 74, 18); ctx.fill();
        ctx.strokeStyle = '#6B2337'; ctx.stroke();
      }
      // Cafe tabletop & twin tea glasses
      ctx.fillStyle = '#C97A57';
      ctx.beginPath(); ctx.ellipse(w / 2, 665, 195, 42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FAF6EE';
      ctx.fillRect(w * 0.38 - 18, 595, 36, 56);
      ctx.fillRect(w * 0.62 - 18, 595, 36, 56);
      ctx.fillStyle = '#9A4629';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      ctx.fillText('Meja Bukber Pertama', w / 2, 790);
    });
    addPlane(g, bukberTex, 2.28, 2.84, 3.75, -0.32, -29.55, { rotY: -0.38, alphaTest: 0.05, renderOrder: 6 });
    addPedestal3D(g, 5.55, -29.6, 0.52, 0.64, 1.8, 0xF3DFCC);
    const lanternSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false }));
    lanternSp.position.set(5.55, -1.65, -29.6);
    lanternSp.scale.set(1.8, 1.8, 1);
    g.add(lanternSp);
  }

  // --- BEAT 3: st-sempro-uc [-3.85, 0.35, -36.8] (UC & Ciamso — botanical study column) ---
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, -4.35, -37.3, 0.38, '#FAF4E6', '#8FA382', 3.7, 4.7);
    const semproTex = makeWatercolorCardTex(720, 920, '#FAF4E6', '#475031', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#475031';
      ctx.font = '700 30px "Cormorant Garamond", serif';
      ctx.fillText('B A B  I I I  ·  J U N I  2 0 2 4', w / 2, 130);
      ctx.fillStyle = '#3A2B1E';
      ctx.font = '400 84px "Alex Brush", cursive';
      ctx.fillText('Sempro & UC', w / 2, 235);
      // Watercolor bound manuscript + botanical sprig
      ctx.fillStyle = '#E2B463';
      ctx.beginPath(); ctx.roundRect(w * 0.28, 340, w * 0.44, 260, 14); ctx.fill();
      ctx.fillStyle = '#FAF6EE';
      ctx.beginPath(); ctx.roundRect(w * 0.30, 358, w * 0.40, 224, 10); ctx.fill();
      ctx.strokeStyle = '#475031'; ctx.lineWidth = 3;
      for (let ly = 400; ly <= 530; ly += 42) {
        ctx.beginPath(); ctx.moveTo(w * 0.35, ly); ctx.lineTo(w * 0.65, ly); ctx.stroke();
      }
      ctx.fillStyle = '#475031';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      ctx.fillText('UC & Ciamso · Dekat UNESA', w / 2, 725);
    });
    addPlane(g, semproTex, 2.25, 2.86, -3.75, -0.32, -36.55, { rotY: 0.38, alphaTest: 0.05, renderOrder: 6 });
    addPlane(g, 'assets/botanical_orchid_stand.png', 2.3, 2.8, -5.6, groundY(2.8), -36.2, { rotY: 0.35, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
    addPlane(g, 'assets/crop-gallery-1-800x1000.webp', 2.32, 2.90, -6.45, 0.40, -38.8, { rotY: 0.48, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
    addContactShadow(g, -5.6, -36.2, 1.1, 0.7, -3.80);
  }

  // --- BEAT 4: st-cw-tunjungan [3.85, 0.35, -43.8] (CW & Tunjungan — glowing streetlamps) ---
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, 4.35, -44.3, -0.38, '#F4E9D6', '#D4A24E', 3.8, 4.8);
    const cwTex = makeWatercolorCardTex(740, 920, '#F6ECD8', '#7D2F33', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7D2F33';
      ctx.font = '700 30px "Cormorant Garamond", serif';
      ctx.fillText('B A B  I V  ·  ~ 2 8  J U N I  2 0 2 4', w / 2, 130);
      ctx.fillStyle = '#3A2B1E';
      ctx.font = '400 76px "Alex Brush", cursive';
      ctx.fillText('Jalan Tunjungan', w / 2, 235);
      // Heritage lamp boulevard watercolor sketch
      const bgGrad = ctx.createLinearGradient(0, 300, 0, 680);
      bgGrad.addColorStop(0, '#E8C58E');
      bgGrad.addColorStop(1, '#F8EFE0');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(w * 0.18, 310, w * 0.64, 340);
      for (const sx of [w * 0.30, w * 0.70]) {
        ctx.strokeStyle = '#5C432D'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(sx, 650); ctx.lineTo(sx, 390); ctx.stroke();
        const sg = ctx.createRadialGradient(sx, 385, 6, sx, 385, 66);
        sg.addColorStop(0, 'rgba(255, 240, 178, 0.95)');
        sg.addColorStop(1, 'rgba(212, 162, 78, 0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, 385, 66, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFE8A6'; ctx.beginPath(); ctx.arc(sx, 385, 18, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#7D2F33';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      ctx.fillText('Ciputra World · Malam Tunjungan', w / 2, 745);
    });
    addPlane(g, cwTex, 2.28, 2.84, 3.75, -0.32, -43.55, { rotY: -0.38, alphaTest: 0.05, renderOrder: 6 });
    // 3D Streetlamp post beside vignette
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8), bronzeMat);
    post.position.set(5.65, -1.6, -43.5);
    g.add(post);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), flameMat);
    globe.position.set(5.65, 0.7, -43.5);
    g.add(globe);
    const lampHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    lampHalo.position.set(5.65, 0.7, -43.5);
    lampHalo.scale.set(2.2, 2.2, 1);
    g.add(lampHalo);
    addContactShadow(g, 5.65, -43.5, 0.8, 0.6, -3.80);
  }

  // --- BEAT 5: st-chat [-3.50, 0.45, -50.8] (Plot Twist #1 — floating golden envelope & sparks) ---
  let chatEnvelopeGroup = null;
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, -4.15, -51.3, 0.38, '#FDF6EB', '#E6A17C', 3.7, 4.7);
    const chatTex = makeWatercolorCardTex(720, 920, '#FDF6EB', '#9C4930', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9C4930';
      ctx.font = '700 22px "Cormorant Garamond", serif';
      ctx.fillText('PLOT TWIST #1 · ~29 JUN – 3 JUL 2024', w / 2, 130);
      ctx.fillStyle = '#3A2B1E';
      ctx.font = '400 84px "Alex Brush", cursive';
      ctx.fillText('Chat Pertama', w / 2, 235);
      // Warm peach halo behind envelope motif
      const eg = ctx.createRadialGradient(w / 2, 480, 20, w / 2, 480, 190);
      eg.addColorStop(0, 'rgba(229, 184, 91, 0.45)');
      eg.addColorStop(1, 'rgba(230, 161, 124, 0)');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(w / 2, 480, 190, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FAF0DC';
      ctx.beginPath(); ctx.roundRect(w * 0.24, 375, w * 0.52, 200, 16); ctx.fill();
      ctx.strokeStyle = '#E5B85B'; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.24, 385); ctx.lineTo(w / 2, 495); ctx.lineTo(w * 0.76, 385);
      ctx.stroke();
      ctx.fillStyle = '#9C4930'; ctx.beginPath(); ctx.arc(w / 2, 492, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9C4930';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      ctx.fillText('Sapaan Singkat yang Mengubah Arah', w / 2, 710);
    });
    addPlane(g, chatTex, 2.25, 2.86, -3.50, -0.28, -50.55, { rotY: 0.38, alphaTest: 0.05, renderOrder: 6 });

    // Floating 3D golden envelope beside pedestal
    addPedestal3D(g, -5.3, -50.5, 0.48, 0.60, 1.5, 0xFCE7D6);
    chatEnvelopeGroup = new THREE.Group();
    chatEnvelopeGroup.position.set(-5.3, -1.65, -50.5);
    const envMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.08), new THREE.MeshBasicMaterial({ color: 0xF5D994 }));
    chatEnvelopeGroup.add(envMesh);
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.11, 12), new THREE.MeshBasicMaterial({ color: 0x9C4930 }));
    seal.rotation.x = Math.PI / 2;
    seal.position.z = 0.04;
    chatEnvelopeGroup.add(seal);
    const envHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    envHalo.scale.set(2.0, 2.0, 1);
    chatEnvelopeGroup.add(envHalo);
    g.add(chatEnvelopeGroup);
    addPlane(g, 'assets/crop-gallery-2-800x1000.webp', 2.32, 2.90, -6.45, 0.40, -52.8, { rotY: 0.48, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  }

  // --- BEAT 6: st-surat [3.85, 0.35, -57.8] (Urban Wagyu Jalan Opak — candlelit letter) ---
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, 4.35, -58.3, -0.38, '#F8EFE0', '#D9A74A', 3.8, 4.8);
    const suratTex = makeWatercolorCardTex(740, 920, '#F8EFE0', '#6B2337', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6B2337';
      ctx.font = '700 30px "Cormorant Garamond", serif';
      ctx.fillText('B A B  V I  ·  4  J U L I  2 0 2 4', w / 2, 130);
      ctx.fillStyle = '#3A2B1E';
      ctx.font = '400 86px "Alex Brush", cursive';
      ctx.fillText('Sepucuk Surat', w / 2, 235);
      // Warm candlelit letter & burgundy wax seal
      ctx.fillStyle = '#FFFDF7';
      ctx.save(); ctx.translate(w / 2, 495); ctx.rotate(-0.04);
      ctx.fillRect(-155, -145, 310, 270);
      ctx.strokeStyle = '#D9A74A'; ctx.lineWidth = 3; ctx.strokeRect(-155, -145, 310, 270);
      ctx.strokeStyle = 'rgba(107, 35, 55, 0.35)'; ctx.lineWidth = 2;
      for (let ly = -85; ly <= 65; ly += 36) {
        ctx.beginPath(); ctx.moveTo(-110, ly); ctx.lineTo(110, ly); ctx.stroke();
      }
      ctx.fillStyle = '#6B2337'; ctx.beginPath(); ctx.arc(75, 80, 24, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#6B2337';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      ctx.fillText('Urban Wagyu · Jalan Opak', w / 2, 745);
    });
    addPlane(g, suratTex, 2.28, 2.84, 3.75, -0.32, -57.55, { rotY: -0.38, alphaTest: 0.05, renderOrder: 6 });
    addPedestal3D(g, 5.5, -57.5, 0.65, 0.72, 1.45, 0xE8D2B5);
    for (const cx of [5.32, 5.68]) {
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.46, 8), flameMat);
      candle.position.set(cx, -2.05, -57.5);
      g.add(candle);
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      fl.position.set(cx, -1.72, -57.5);
      fl.scale.set(0.85, 0.85, 1);
      g.add(fl);
    }
  }

  // --- BEAT 7: st-kata-ayah [-3.85, 0.35, -64.8] (Twilight Pergola) ---
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, -4.35, -65.3, 0.38, '#EFE5DA', '#C77A58', 3.7, 4.7);
    const ayahTex = makeWatercolorCardTex(720, 920, '#EFE5DA', '#6B4A59', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6B4A59';
      ctx.font = '700 30px "Cormorant Garamond", serif';
      ctx.fillText('B A B  V I I  ·  O K T O B E R  2 0 2 4', w / 2, 130);
      ctx.fillStyle = '#3A2B1E';
      ctx.font = '400 84px "Alex Brush", cursive';
      ctx.fillText('Kata Ayah', w / 2, 235);
      // Sunset twilight horizon watercolor motif
      const sg = ctx.createLinearGradient(0, 320, 0, 620);
      sg.addColorStop(0, '#D9A18A');
      sg.addColorStop(0.55, '#E8C5B0');
      sg.addColorStop(1, '#EFE5DA');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.roundRect(w * 0.18, 320, w * 0.64, 300, 24); ctx.fill();
      ctx.fillStyle = '#6B4A59';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      ctx.fillText('Restu & Kesabaran Menanti Waktu', w / 2, 725);
    });
    addPlane(g, ayahTex, 2.25, 2.86, -3.75, -0.32, -64.55, { rotY: 0.38, alphaTest: 0.05, renderOrder: 6 });
    // 3D Pergola timber beams overhead
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x8C6B54 });
    for (let bz = -63.4; bz >= -66.0; bz -= 0.85) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.14), beamMat);
      beam.position.set(-4.3, 3.2, bz);
      g.add(beam);
    }
    addPlane(g, 'assets/olive_drape.webp', 2.4, 6.2, -6.2, -0.5, -64.4, { rotY: 0.45, color: 0xDFD6C7, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
    addPlane(g, 'assets/crop-gallery-3-800x1000.webp', 2.32, 2.90, -6.45, 0.40, -66.8, { rotY: 0.48, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  }

  // --- BEAT 8: st-jaga-jarak [3.85, 0.35, -71.8] (Cool Mist Frosted Arch Colonnade) ---
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, 4.35, -72.3, -0.38, '#EEF2F6', '#7B90A6', 3.8, 4.8);
    const jarakTex = makeWatercolorCardTex(740, 920, '#EEF2F6', '#3E5873', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#3E5873';
      ctx.font = '700 30px "Cormorant Garamond", serif';
      ctx.fillText('B A B  V I I I  ·  A K H I R  2 0 2 4 – 2 0 2 5', w / 2, 130);
      ctx.fillStyle = '#263547';
      ctx.font = '400 84px "Alex Brush", cursive';
      ctx.fillText('Jaga Jarak', w / 2, 235);
      // Twin frosted colonnade arches separated by serene mist
      ctx.strokeStyle = '#7B90A6'; ctx.lineWidth = 4;
      ctx.strokeRect(w * 0.22, 340, w * 0.20, 260);
      ctx.strokeRect(w * 0.58, 340, w * 0.20, 260);
      const mg = ctx.createRadialGradient(w / 2, 470, 12, w / 2, 470, 140);
      mg.addColorStop(0, 'rgba(180, 194, 207, 0.65)');
      mg.addColorStop(1, 'rgba(238, 242, 246, 0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(w / 2, 470, 140, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3E5873';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      ctx.fillText('Bertumbuh Hening Dalam Doa', w / 2, 745);
    });
    addPlane(g, jarakTex, 2.28, 2.84, 3.75, -0.32, -71.55, { rotY: -0.38, alphaTest: 0.05, renderOrder: 6 });
    // Twin slender frosted-slate 3D colonnade pillars
    const slateMat = new THREE.MeshBasicMaterial({ color: 0xB4C2CF });
    for (const pz of [-70.6, -72.8]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5.8, 12), slateMat);
      pil.position.set(5.6, -0.9, pz);
      g.add(pil);
      addContactShadow(g, 5.6, pz, 0.6, 0.5, -3.80);
    }
    const mistSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: coolGlowTex, transparent: true, opacity: 0.72, depthWrite: false }));
    mistSp.position.set(5.4, 0.2, -71.7);
    mistSp.scale.set(3.2, 3.2, 1);
    g.add(mistSp);
  }

  // --- BEAT 9: st-pulang-haji [-3.65, 0.40, -78.8] (Plot Twist #2 — golden dawn sanctuary gates) ---
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, -4.15, -79.3, 0.38, '#FCF5E8', '#E4B65C', 3.7, 4.7);
    const hajiTex = makeWatercolorCardTex(720, 920, '#FCF5E8', '#855B1E', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#855B1E';
      ctx.font = '700 24px "Cormorant Garamond", serif';
      ctx.fillText('PLOT TWIST #2 · JUNI 2026', w / 2, 130);
      ctx.fillStyle = '#3A2B1E';
      ctx.font = '400 84px "Alex Brush", cursive';
      ctx.fillText('Pulang Haji', w / 2, 235);
      // Golden dawn sun & parted sanctuary arch
      const dg = ctx.createRadialGradient(w / 2, 485, 18, w / 2, 485, 195);
      dg.addColorStop(0, 'rgba(255, 240, 185, 0.96)');
      dg.addColorStop(0.55, 'rgba(228, 182, 92, 0.45)');
      dg.addColorStop(1, 'rgba(252, 245, 232, 0)');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(w / 2, 485, 195, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#855B1E'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(w / 2, 480, 130, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#855B1E';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      ctx.fillText('Ketetapan Hati Sepulang Tanah Suci', w / 2, 725);
    });
    addPlane(g, hajiTex, 2.25, 2.86, -3.55, -0.30, -78.55, { rotY: 0.38, alphaTest: 0.05, renderOrder: 6 });
    const dawnHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    dawnHalo.position.set(-4.35, 0.9, -79.1);
    dawnHalo.scale.set(4.5, 4.5, 1);
    g.add(dawnHalo);
    addPlane(g, 'assets/botanical_altar_white.png', 2.2, 3.2, -5.65, groundY(3.2), -78.4, { rotY: 0.36, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
    addContactShadow(g, -5.65, -78.4, 1.1, 0.7, -3.80);
  }

  // --- BEAT 10: st-lamaran [3.65, 0.35, -85.8] (Rumah Dina — cream floral pavilion) ---
  {
    const g = new THREE.Group();
    m2Group.add(g);
    addVignetteArchFrame(g, 4.15, -86.3, -0.38, '#F6EFE2', '#7E8F6B', 3.8, 4.8);
    const lamaranTex = makeWatercolorCardTex(740, 920, '#F6EFE2', '#475031', (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#475031';
      ctx.font = '700 30px "Cormorant Garamond", serif';
      ctx.fillText('B A B  X  ·  2 5  O K T O B E R  2 0 2 6', w / 2, 130);
      ctx.fillStyle = '#3A2B1E';
      ctx.font = '400 88px "Alex Brush", cursive';
      ctx.fillText('Lamaran', w / 2, 235);
      // Intertwined gold rings on cream botanical garland
      ctx.strokeStyle = '#C99D4E'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(w / 2 - 42, 475, 58, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(w / 2 + 42, 475, 58, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#7E8F6B'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(w / 2, 475, 135, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.fillStyle = '#475031';
      ctx.font = 'italic 600 38px "Cormorant Garamond", serif';
      ctx.fillText('Rumah Dina · Mengikat Niat Suci', w / 2, 745);
    });
    addPlane(g, lamaranTex, 2.28, 2.84, 3.60, -0.32, -85.55, { rotY: -0.38, alphaTest: 0.05, renderOrder: 6 });
    addPlane(g, 'assets/botanical_moss_arch.png', 2.6, 2.95, 5.6, groundY(2.95), -85.4, { rotY: -0.32, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
    addPlane(g, 'assets/crop-gallery-4-800x1000.webp', 2.32, 2.90, 6.40, 0.40, -87.8, { rotY: -0.48, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
    addContactShadow(g, 5.6, -85.4, 1.2, 0.75, -3.80);
  }

  // =========================================================================
  // 5B. CEREMONIAL ANCHOR II: SAVE THE DATE, RESEPSI & TANDA KASIH (z = -94..-95)
  // =========================================================================
  addPlane(m2Group, 'assets/monogram_zd_gold.png', 1.32, 1.25, 0.0, 2.48, -94.15, { alphaTest: 0.05, depthWrite: false, renderOrder: 12 });

  // Warm luminous espresso-plum backdrop card behind Calendar (NO #000000!)
  const calAura = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 6.4),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false })
  );
  calAura.position.set(0.0, 0.15, -94.28);
  calAura.renderOrder = 10;
  m2Group.add(calAura);

  let calAnimPhase = 0;
  const calendarMirrorCue = makeTextPlane(m2Group, 1024, 1320, 2.75, 3.55, 0.0, 0.15, -94.20, 0, (ctx, w, h) => {
    // Soft warm parchment-ivory translucent card so contrast stays > 10:1 without black shadow
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(24, 24, w - 48, h - 48, 34);
    ctx.fillStyle = 'rgba(58, 43, 30, 0.90)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#C2A265';
    ctx.stroke();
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

    ctx.strokeStyle = 'rgba(234,217,160,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(gx, 342); ctx.lineTo(w - gx, 342); ctx.stroke();

    const pulse = 0.5 + 0.5 * Math.sin(calAnimPhase * 3.0);
    const focus14 = smoothstep(61.5, 62.8, simTime) * (1 - smoothstep(66.5, 67.8, simTime));
    const popScale = 1.0 + focus14 * (0.14 + 0.06 * pulse);

    const days = [
      [1,2,3,4,5,6,7],
      [8,9,10,11,12,13,14],
      [15,16,17,18,19,20,21],
      [22,23,24,25,26,27,28],
      [29,30,31,'','','','']
    ];
    days.forEach((row, rIdx) => {
      const cy = 415 + rIdx * 92;
      row.forEach((num, cIdx) => {
        if (!num) return;
        const cx = gx + cellW * (cIdx + 0.5);
        if (num === 14) {
          ctx.save();
          ctx.translate(cx, cy - 12);
          ctx.scale(popScale, popScale);
          const rg = ctx.createRadialGradient(0, 0, 12, 0, 0, 72);
          rg.addColorStop(0, `rgba(218, 82, 82, ${0.42 + 0.22 * focus14})`);
          rg.addColorStop(1, 'rgba(107, 35, 55, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath(); ctx.arc(0, 0, 72, 0, Math.PI * 2); ctx.fill();

          ctx.fillStyle = '#6B2337';
          ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#F2D68A';
          ctx.lineWidth = 4.5;
          ctx.stroke();

          ctx.fillStyle = '#FAF6EE';
          ctx.font = '700 58px "Cormorant Garamond", serif';
          ctx.fillText('14', 0, 18);
          ctx.restore();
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
      ctx.fillStyle = '#FAF6EE';
      ctx.font = '700 84px "Cormorant Garamond", serif';
      ctx.fillText(String(v.n).padStart(2, '0'), vx, 990);
      ctx.fillStyle = '#EAD9A0';
      ctx.font = '700 36px "Cormorant Garamond", serif';
      ctx.fillText(v.l, vx, 1040);
    });

    ctx.fillStyle = '#F3EDE0';
    ctx.font = '700 42px "Cormorant Garamond", serif';
    ctx.fillText('SABTU, 14 AGUSTUS 2027 · SURABAYA', w / 2, 1170);
  }, { fadeFull: 8.5, fadeStart: 13.5 });

  // Resepsi Right Wing (z = -95.2)
  addPlane(m2Group, 'assets/botanical_espresso_table.webp', 4.5, 5.63, 7.20, groundY(5.63, 0.05), -95.4, { rotY: -0.22, alphaTest: 0.14, depthWrite: true, renderOrder: 5 });
  addPlane(m2Group, 'assets/botanical_calla_vase.png', 1.85, 2.75, 2.1, groundY(2.75), -95.2, { rotY: 0.14, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  const m2LampsRed = addPlane(m2Group, 'assets/lamps-red.png', 2.2, 2.88, 7.6, 4.15, -94.4, { rotY: -0.18, alphaTest: 0.12, depthWrite: true, renderOrder: 6 });

  makeTextPlane(m2Group, 1380, 1220, 3.60, 3.18, 4.20, 0.72, -95.1, -0.18, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.92);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6B2337';
    ctx.font = '700 36px "Cormorant Garamond", serif';
    ctx.fillText('A K A D  &  R E S E P S I', w / 2, 270);

    ctx.fillStyle = '#3A2B1E';
    ctx.font = '400 152px "Alex Brush", cursive';
    ctx.fillText('Resepsi', w / 2, 430);

    ctx.fillStyle = '#475031';
    ctx.font = '700 44px "Cormorant Garamond", serif';
    ctx.fillText('Akad 15.00–16.00 · Resepsi 16.30–18.30 WIB', w / 2, 545);

    ctx.fillStyle = '#3A2B1E';
    ctx.font = '700 46px "Cormorant Garamond", serif';
    ctx.fillText('O L A  S P A C E', w / 2, 650);

    ctx.fillStyle = '#3A2B1E';
    ctx.font = '600 42px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'The GreenLake ClubHouse, Jl. Citra Utama Lidah Kulon 1, Blok C-6, Surabaya 60213', w / 2, 725, w * 0.60, 58);
  }, { fadeFull: 9.2, fadeStart: 13.8 });

  const btnMaps3D = makeTextPlane(m2Group, 760, 190, 2.35, 0.59, 4.20, -0.98, -94.85, -0.18, (ctx, w, h) => {
    ctx.fillStyle = '#6B2337';
    ctx.strokeStyle = '#C2A265';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(12, 12, w - 24, h - 24, 80);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F3EDE0';
    ctx.font = '700 50px "Cormorant Garamond", serif';
    ctx.fillText('📍  LIHAT LOKASI', w / 2, h / 2 + 2);
  });

  // Tanda Kasih Left Wing (z = -95.2)
  addPlane(m2Group, 'assets/mandiri_plaque_smoked.webp', 3.45, 5.73, -4.45, -0.05, -95.2, { rotY: 0.18, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  const m2LampGreen = addPlane(m2Group, 'assets/lamp-green.png', 1.85, 2.55, -6.5, 2.95, -94.4, { rotY: 0.18, alphaTest: 0.12, depthWrite: true, renderOrder: 6 });

  makeTextPlane(m2Group, 1024, 1300, 2.50, 3.17, -4.38, 0.30, -95.05, 0.18, (ctx, w, h) => {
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
    ctx.font = '600 italic 50px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Doa restu Anda adalah karunia berarti. Tanda kasih cashless melalui:', w / 2, 385, w * 0.72, 66);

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
  const btnCopy3D = makeTextPlane(m2Group, 760, 190, 2.25, 0.56, -4.38, -1.30, -94.85, 0.18, (ctx, w, h) => {
    ctx.fillStyle = '#6B2337';
    ctx.strokeStyle = '#C2A265';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(12, 12, w - 24, h - 24, 80);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F3EDE0';
    ctx.font = '700 48px "Cormorant Garamond", serif';
    ctx.fillText(copyBtnLabel, w / 2, h / 2 + 2);
  });

  // =========================================================================
  // 5C. BEAT 11 (st-finale-nikah): LUMINOUS STARRY NIGHT DOME & COUPLE HERO
  // =========================================================================
  const finaleGroup = new THREE.Group();
  finaleGroup.position.set(0.0, 0.0, -108.6);
  m2Group.add(finaleGroup);

  // Luminous Starry Night Sky Dome (keeps zenith #18233C & radiant horizon #3D5687 + golden constellations!)
  const starryDomeTex = makeCanvasTex(2048, 1024, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#18233C');
    grad.addColorStop(0.28, '#243456');
    grad.addColorStop(0.55, '#384F7D');
    grad.addColorStop(0.78, '#536D9E');
    grad.addColorStop(1.0, '#7289B4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Golden nebula & moonlight watercolor clouds
    for (let i = 0; i < 8; i++) {
      const cx = (i / 8 + 0.06) * w;
      const cy = h * (0.38 + (i % 3) * 0.12);
      const rg = ctx.createRadialGradient(cx, cy, 20, cx, cy, 240);
      rg.addColorStop(0, 'rgba(233, 201, 123, 0.24)');
      rg.addColorStop(1, 'rgba(233, 201, 123, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(cx, cy, 240, 0, Math.PI * 2); ctx.fill();
    }

    // Golden Constellation Lines (positioned in visible mid-upper dome horizon!)
    ctx.strokeStyle = 'rgba(233, 201, 123, 0.72)';
    ctx.lineWidth = 2.6;
    const constellations = [
      [[0.18, 0.44], [0.22, 0.38], [0.28, 0.42], [0.31, 0.35]],
      [[0.43, 0.38], [0.48, 0.33], [0.54, 0.39], [0.50, 0.46], [0.43, 0.38]],
      [[0.68, 0.42], [0.73, 0.36], [0.78, 0.43], [0.83, 0.37]]
    ];
    for (const poly of constellations) {
      ctx.beginPath();
      poly.forEach(([px, py], idx) => {
        if (idx === 0) ctx.moveTo(px * w, py * h);
        else ctx.lineTo(px * w, py * h);
      });
      ctx.stroke();
      for (const [px, py] of poly) {
        ctx.fillStyle = '#F7F1E3';
        ctx.beginPath(); ctx.arc(px * w, py * h, 6.0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Scattered warm gold & ivory stars
    for (let s = 0; s < 320; s++) {
      const sx = ((s * 97) % 1000) / 1000 * w;
      const sy = ((s * 53) % 720) / 1000 * h;
      const sr = 1.5 + (s % 4) * 1.1;
      ctx.fillStyle = s % 3 === 0 ? 'rgba(233, 201, 123, 0.92)' : 'rgba(247, 241, 227, 0.86)';
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }
  });

  const starryDome = new THREE.Mesh(
    new THREE.SphereGeometry(18.5, 32, 20),
    new THREE.MeshBasicMaterial({ map: starryDomeTex, side: THREE.BackSide, fog: false, transparent: true, opacity: 1.0 })
  );
  starryDome.position.set(0, 1.0, 0);
  finaleGroup.add(starryDome);

  // Shimmering Starlight Reflection Pond (luminous twilight indigo-gold, NO pitch black!)
  const starPondTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    const rg = ctx.createRadialGradient(w / 2, h / 2, 24, w / 2, h / 2, w * 0.48);
    rg.addColorStop(0.0, 'rgba(233, 201, 123, 0.46)');
    rg.addColorStop(0.5, 'rgba(82, 108, 158, 0.65)');
    rg.addColorStop(1.0, 'rgba(65, 88, 134, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  });
  const starPond = new THREE.Mesh(
    new THREE.PlaneGeometry(11.0, 7.0),
    new THREE.MeshBasicMaterial({ map: starPondTex, transparent: true, depthWrite: false })
  );
  starPond.rotation.x = -Math.PI / 2;
  starPond.position.set(0.0, -3.78, 0.2);
  starPond.renderOrder = 2;
  finaleGroup.add(starPond);

  // Luminous Golden Pavilion Columns + Canopy Arch framing the Couple Hero Centerpiece
  const pavMat = new THREE.MeshBasicMaterial({ color: 0xE9C97B });
  const pavIvoryMat = new THREE.MeshBasicMaterial({ color: 0xF7F1E3 });
  for (const px of [-3.6, 3.6]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 6.8, 12), pavIvoryMat);
    col.position.set(px, -0.4, -0.8);
    finaleGroup.add(col);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.22, 12), pavMat);
    cap.position.set(px, 3.05, -0.8);
    finaleGroup.add(cap);
  }
  const pavArch = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.08, 8, 36, Math.PI), pavMat);
  pavArch.position.set(0, 3.05, -0.8);
  finaleGroup.add(pavArch);

  // Radiant Halo + Large Hero Couple Centerpiece + Twin Swans (used ONCE here per style-guide!)
  const finaleHeroHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  finaleHeroHalo.position.set(0.0, -0.45, -0.45);
  finaleHeroHalo.scale.set(4.5, 5.2, 1);
  finaleGroup.add(finaleHeroHalo);

  addPlane(finaleGroup, 'assets/couple_standing.webp', 3.30, 4.65, 0.0, groundY(4.65, -0.02), -0.15, {
    transparent: true, alphaTest: 0.02, depthWrite: false, side: THREE.DoubleSide, renderOrder: 7
  });
  addPlane(finaleGroup, 'assets/swans_finale.png', 4.10, 1.83, 0.0, groundY(1.83, 0.10), 1.40, {
    transparent: true, alphaTest: 0.02, depthWrite: false, renderOrder: 8
  });
  addPlane(finaleGroup, 'assets/botanical_altar_white.png', 2.40, 3.58, -3.55, groundY(3.58), -0.3, { rotY: 0.24, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(finaleGroup, 'assets/botanical_berry_plinth.png', 2.45, 3.14, 3.55, groundY(3.14), -0.3, { rotY: -0.24, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });

  makeTextPlane(finaleGroup, 1440, 620, 3.25, 1.32, 0.0, 1.56, 0.15, 0, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.94);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 253, 248, 0.98)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#6B2337';
    ctx.font = '700 34px "Cormorant Garamond", serif';
    ctx.fillText('SAKINAH · MAWADDAH · WARAHMAH', w / 2, 205);
    ctx.fillStyle = '#18233C';
    ctx.font = '400 144px "Alex Brush", cursive';
    ctx.fillText('Dina & Zulfan', w / 2, 345);
    ctx.fillStyle = '#3A2B1E';
    ctx.font = '700 34px "Cormorant Garamond", serif';
    ctx.fillText('14 AGUSTUS 2027 · OLA SPACE SURABAYA', w / 2, 430);
  }, { fadeFull: 15.5, fadeStart: 21.0 });

  // Hanging 3D Chandeliers along the luminous gallery hall
  makeChandelier(m2Group, 0.0, 6.2, -22.5, 0.92);
  makeChandelier(m2Group, 0.0, 6.2, -39.5, 0.92);
  makeChandelier(m2Group, 0.0, 6.2, -57.5, 0.92);
  makeChandelier(m2Group, 0.0, 6.2, -75.5, 0.92);
  makeChandelier(m2Group, 0.0, 6.0, -92.0, 1.0);
  makeChandelier(m2Group, 0.0, 6.2, -108.6, 1.05);

  // Warm Ambient Glow Sprites & Floating Golden Dust Motes
  const m2GlowDefs = [
    [-3.8, 0.5, -22.8, 2.6], [3.8, 0.5, -29.8, 2.6], [-3.8, 0.5, -36.8, 2.6],
    [3.8, 0.5, -43.8, 2.8], [-3.5, 0.5, -50.8, 2.8], [3.8, 0.5, -57.8, 2.8],
    [-3.8, 0.5, -64.8, 2.6], [3.8, 0.5, -71.8, 2.6], [-3.6, 0.5, -78.8, 3.0],
    [3.6, 0.5, -85.8, 2.8], [0.0, 1.2, -94.2, 3.6], [0.0, 2.0, -108.6, 5.2]
  ];
  const m2Glows = m2GlowDefs.map(([x, y, z, s], idx) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    sp.position.set(x, y, z);
    sp.scale.set(s, s, 1);
    m2Group.add(sp);
    return { sp, base: s, phase: idx * 1.1 };
  });

  const MOTE_COUNT = 340;
  const mGeo = new THREE.BufferGeometry();
  const mPos = new Float32Array(MOTE_COUNT * 3);
  const mPhase = new Float32Array(MOTE_COUNT);
  for (let i = 0; i < MOTE_COUNT; i++) {
    mPos[i * 3 + 0] = (Math.random() - 0.5) * 20.0;
    mPos[i * 3 + 1] = (Math.random() - 0.5) * 11.0;
    mPos[i * 3 + 2] = -114.0 + Math.random() * 122.0;
    mPhase[i] = Math.random() * Math.PI * 2;
  }
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const motes = new THREE.Points(mGeo, new THREE.PointsMaterial({
    size: 0.16, map: glowTex, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  scene.add(motes);

  // =========================================================================
  // 6. THRESHOLD: WALNUT DOUBLE DOORS & SWINGING BRASS BELL
  // =========================================================================
  const DOOR_SCALE = 8.88 / 1376;
  const doorFrame = addPlane(scene, 'assets/door_frame.webp', 4.96, 8.88, 0, 0, 6.00, { alphaTest: 0.08, depthWrite: true, renderOrder: 8 });

  const pad = 4 * DOOR_SCALE;
  const doorH = 607 * DOOR_SCALE + pad * 2;
  const doorY = (688 - (524 + 1131) / 2) * DOOR_SCALE;
  const doorWL = 173 * DOOR_SCALE + pad;
  const doorWR = 174 * DOOR_SCALE + pad;
  const hingeLX = (215 - 384) * DOOR_SCALE - pad;
  const hingeRX = (562 - 384) * DOOR_SCALE + pad;

  const pivotLeft = new THREE.Group();
  pivotLeft.position.set(hingeLX, doorY, 5.94);
  scene.add(pivotLeft);
  const doorLeftMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(doorWL, doorH),
    new THREE.MeshBasicMaterial({ map: loadTex('assets/door_left.png'), side: THREE.DoubleSide })
  );
  doorLeftMesh.position.set(doorWL / 2, 0, 0);
  pivotLeft.add(doorLeftMesh);

  const pivotRight = new THREE.Group();
  pivotRight.position.set(hingeRX, doorY, 5.94);
  scene.add(pivotRight);
  const doorRightMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(doorWR, doorH),
    new THREE.MeshBasicMaterial({ map: loadTex('assets/door_right.png'), side: THREE.DoubleSide })
  );
  doorRightMesh.position.set(-doorWR / 2, 0, 0);
  pivotRight.add(doorRightMesh);

  const bellW = 0.88;
  const bellH = bellW * (600 / 401);
  const bellPivot = new THREE.Group();
  bellPivot.position.set((544 - 384) * DOOR_SCALE, (688 - 462) * DOOR_SCALE, 6.08);
  scene.add(bellPivot);

  const bellMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(bellW, bellH),
    new THREE.MeshBasicMaterial({ map: loadTex('assets/bell.png'), transparent: true, alphaTest: 0.02 })
  );
  bellMesh.position.set(0, -bellH * 0.44, 0);
  bellPivot.add(bellMesh);

  const bellWorldCenter = new THREE.Vector3(
    bellPivot.position.x,
    bellPivot.position.y - bellH * 0.52,
    bellPivot.position.z
  );

  // =========================================================================
  // 7. 76.0-SECOND NATURAL STEADICAM 3D SPLINE (SYNCED & CLIPPING-FREE)
  // =========================================================================
  const STATIONS = [
    { id: 'intro-door',              beat: 0,  tStart: 0.0,  tEnd: 2.5,  tDwell: 1.5,  pos: [0.0, 0.65, 3.4],      look: [0.0, 0.75, -2.4] },
    { id: 'anchor-sacred-intro',     beat: 0,  tStart: 2.5,  tEnd: 6.2,  tDwell: 3.7,  pos: [-1.70, 0.85, 0.20],   look: [-3.88, 0.88, -7.00] },
    { id: 'st-dijodohkan',           beat: 1,  tStart: 6.2,  tEnd: 11.4, tDwell: 7.4,  pos: [-1.20, 0.35, -16.60], look: [-3.85, 0.35, -22.80] },
    { id: 'st-bukber',               beat: 2,  tStart: 11.4, tEnd: 16.6, tDwell: 12.6, pos: [1.20, 0.35, -23.60],  look: [3.85, 0.35, -29.80] },
    { id: 'st-sempro-uc',            beat: 3,  tStart: 16.6, tEnd: 21.8, tDwell: 17.8, pos: [-1.20, 0.35, -30.60], look: [-3.85, 0.35, -36.80] },
    { id: 'st-cw-tunjungan',         beat: 4,  tStart: 21.8, tEnd: 27.0, tDwell: 23.0, pos: [1.20, 0.35, -37.60],  look: [3.85, 0.35, -43.80] },
    { id: 'st-chat',                 beat: 5,  tStart: 27.0, tEnd: 32.5, tDwell: 28.3, pos: [-0.90, 0.45, -44.60], look: [-3.50, 0.45, -50.80] },
    { id: 'st-surat',                beat: 6,  tStart: 32.5, tEnd: 38.2, tDwell: 33.9, pos: [1.20, 0.35, -51.60],  look: [3.85, 0.35, -57.80] },
    { id: 'st-kata-ayah',            beat: 7,  tStart: 38.2, tEnd: 43.7, tDwell: 39.6, pos: [-1.20, 0.35, -58.60], look: [-3.85, 0.35, -64.80] },
    { id: 'st-jaga-jarak',           beat: 8,  tStart: 43.7, tEnd: 49.4, tDwell: 45.2, pos: [1.20, 0.35, -65.60],  look: [3.85, 0.35, -71.80] },
    { id: 'st-pulang-haji',          beat: 9,  tStart: 49.4, tEnd: 55.2, tDwell: 50.8, pos: [-1.05, 0.40, -72.60], look: [-3.65, 0.40, -78.80] },
    { id: 'st-lamaran',              beat: 10, tStart: 55.2, tEnd: 60.8, tDwell: 56.6, pos: [1.05, 0.35, -79.60],  look: [3.65, 0.35, -85.80] },
    { id: 'anchor-ceremonial-wings', beat: 0,  tStart: 60.8, tEnd: 67.6, tDwell: 62.0, pos: [0.0, 0.45, -86.60],   look: [0.0, 0.45, -94.20] },
    { id: 'st-finale-nikah',         beat: 11, tStart: 67.6, tEnd: 73.6, tDwell: 69.1, pos: [0.0, 0.25, -98.20],   look: [0.0, 0.35, -108.60] },
    { id: 'outro-endsheet',          beat: 0,  tStart: 73.6, tEnd: 76.0, tDwell: 75.0, pos: [0.0, 1.35, -96.80],   look: [0.0, 1.05, -108.60] }
  ];

  const KEYFRAMES = [
    { t:  0.00, x:   0.00, y:  0.00, z:   14.20, lx:   0.00, ly:  0.00, lz:  -10.00, door: 0.0, stationId: 'intro-door' },
    { t:  1.50, x:   0.00, y:  0.15, z:    7.40, lx:   0.00, ly:  0.45, lz:  -10.00, door: 1.0, stationId: 'intro-door' },
    { t:  2.50, x:   0.00, y:  0.65, z:    3.40, lx:   0.00, ly:  0.75, lz:   -2.40, door: 1.0, stationId: 'intro-door' },
    { t:  3.70, x:  -1.70, y:  0.85, z:    0.20, lx:  -3.88, ly:  0.88, lz:   -7.00, door: 1.0, stationId: 'anchor-sacred-intro' },
    { t:  4.30, x:  -1.70, y:  0.85, z:    0.20, lx:  -3.88, ly:  0.88, lz:   -7.00, door: 1.0, stationId: 'anchor-sacred-intro' },
    { t:  4.90, x:   0.00, y:  0.15, z:   -0.60, lx:   0.00, ly:  0.15, lz:   -9.60, door: 1.0, stationId: 'anchor-sacred-intro' },
    { t:  5.45, x:   1.70, y:  0.35, z:   -4.80, lx:   4.38, ly:  0.40, lz:  -11.30, door: 1.0, stationId: 'anchor-sacred-intro' },
    { t:  5.95, x:   0.30, y: -0.45, z:   -7.40, lx:   0.00, ly: -0.25, lz:  -15.35, door: 1.0, stationId: 'anchor-sacred-intro' },
    { t:  6.20, x:   1.95, y:  0.20, z:  -13.60, lx:  -0.80, ly:  0.28, lz:  -20.50, door: 1.0, stationId: 'anchor-sacred-intro' },
    { t:  7.40, x:  -1.20, y:  0.35, z:  -16.60, lx:  -3.85, ly:  0.35, lz:  -22.80, door: 1.0, stationId: 'st-dijodohkan' },
    { t: 11.40, x:  -1.20, y:  0.35, z:  -16.60, lx:  -3.85, ly:  0.35, lz:  -22.80, door: 1.0, stationId: 'st-dijodohkan' },
    { t: 12.60, x:   1.20, y:  0.35, z:  -23.60, lx:   3.85, ly:  0.35, lz:  -29.80, door: 1.0, stationId: 'st-bukber' },
    { t: 16.60, x:   1.20, y:  0.35, z:  -23.60, lx:   3.85, ly:  0.35, lz:  -29.80, door: 1.0, stationId: 'st-bukber' },
    { t: 17.80, x:  -1.20, y:  0.35, z:  -30.60, lx:  -3.85, ly:  0.35, lz:  -36.80, door: 1.0, stationId: 'st-sempro-uc' },
    { t: 21.80, x:  -1.20, y:  0.35, z:  -30.60, lx:  -3.85, ly:  0.35, lz:  -36.80, door: 1.0, stationId: 'st-sempro-uc' },
    { t: 23.00, x:   1.20, y:  0.35, z:  -37.60, lx:   3.85, ly:  0.35, lz:  -43.80, door: 1.0, stationId: 'st-cw-tunjungan' },
    { t: 27.00, x:   1.20, y:  0.35, z:  -37.60, lx:   3.85, ly:  0.35, lz:  -43.80, door: 1.0, stationId: 'st-cw-tunjungan' },
    { t: 28.30, x:  -0.90, y:  0.45, z:  -44.60, lx:  -3.50, ly:  0.45, lz:  -50.80, door: 1.0, stationId: 'st-chat' },
    { t: 32.50, x:  -0.90, y:  0.45, z:  -44.60, lx:  -3.50, ly:  0.45, lz:  -50.80, door: 1.0, stationId: 'st-chat' },
    { t: 33.90, x:   1.20, y:  0.35, z:  -51.60, lx:   3.85, ly:  0.35, lz:  -57.80, door: 1.0, stationId: 'st-surat' },
    { t: 38.20, x:   1.20, y:  0.35, z:  -51.60, lx:   3.85, ly:  0.35, lz:  -57.80, door: 1.0, stationId: 'st-surat' },
    { t: 39.60, x:  -1.20, y:  0.35, z:  -58.60, lx:  -3.85, ly:  0.35, lz:  -64.80, door: 1.0, stationId: 'st-kata-ayah' },
    { t: 43.70, x:  -1.20, y:  0.35, z:  -58.60, lx:  -3.85, ly:  0.35, lz:  -64.80, door: 1.0, stationId: 'st-kata-ayah' },
    { t: 45.20, x:   1.20, y:  0.35, z:  -65.60, lx:   3.85, ly:  0.35, lz:  -71.80, door: 1.0, stationId: 'st-jaga-jarak' },
    { t: 49.40, x:   1.20, y:  0.35, z:  -65.60, lx:   3.85, ly:  0.35, lz:  -71.80, door: 1.0, stationId: 'st-jaga-jarak' },
    { t: 50.80, x:  -1.05, y:  0.40, z:  -72.60, lx:  -3.65, ly:  0.40, lz:  -78.80, door: 1.0, stationId: 'st-pulang-haji' },
    { t: 55.20, x:  -1.05, y:  0.40, z:  -72.60, lx:  -3.65, ly:  0.40, lz:  -78.80, door: 1.0, stationId: 'st-pulang-haji' },
    { t: 56.60, x:   1.05, y:  0.35, z:  -79.60, lx:   3.65, ly:  0.35, lz:  -85.80, door: 1.0, stationId: 'st-lamaran' },
    { t: 60.80, x:   1.05, y:  0.35, z:  -79.60, lx:   3.65, ly:  0.35, lz:  -85.80, door: 1.0, stationId: 'st-lamaran' },
    { t: 62.00, x:   0.00, y:  0.45, z:  -86.60, lx:   0.00, ly:  0.45, lz:  -94.20, door: 1.0, stationId: 'anchor-ceremonial-wings' },
    { t: 63.10, x:   0.00, y:  0.45, z:  -86.60, lx:   0.00, ly:  0.45, lz:  -94.20, door: 1.0, stationId: 'anchor-ceremonial-wings' },
    { t: 64.20, x:   2.80, y:  0.15, z:  -87.32, lx:   4.20, ly:  0.15, lz:  -95.00, door: 1.0, stationId: 'anchor-ceremonial-wings' },
    { t: 65.30, x:   2.80, y:  0.15, z:  -87.32, lx:   4.20, ly:  0.15, lz:  -95.00, door: 1.0, stationId: 'anchor-ceremonial-wings' },
    { t: 66.50, x:  -2.95, y: -0.10, z:  -87.13, lx:  -4.38, ly: -0.10, lz:  -95.00, door: 1.0, stationId: 'anchor-ceremonial-wings' },
    { t: 67.60, x:  -2.95, y: -0.10, z:  -87.13, lx:  -4.38, ly: -0.10, lz:  -95.00, door: 1.0, stationId: 'anchor-ceremonial-wings' },
    { t: 68.35, x:  -2.05, y:  0.15, z:  -93.60, lx:  -0.80, ly:  0.25, lz: -104.00, door: 1.0, stationId: 'st-finale-nikah' },
    { t: 69.10, x:   0.00, y:  0.25, z:  -98.20, lx:   0.00, ly:  0.35, lz: -108.60, door: 1.0, stationId: 'st-finale-nikah' },
    { t: 73.60, x:   0.00, y:  0.25, z:  -98.20, lx:   0.00, ly:  0.35, lz: -108.60, door: 1.0, stationId: 'st-finale-nikah' },
    { t: 75.00, x:   0.00, y:  1.35, z:  -96.80, lx:   0.00, ly:  1.05, lz: -108.60, door: 1.0, stationId: 'outro-endsheet' },
    { t: 76.00, x:   0.00, y:  1.35, z:  -96.80, lx:   0.00, ly:  1.05, lz: -108.60, door: 1.0, stationId: 'outro-endsheet' }
  ];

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
    if (t < 1.2) {
      const k = KEYFRAMES[0];
      return { ...k, focalKey: 'intro-door-closed' };
    }
    if (t < 2.5) {
      const k = KEYFRAMES[2];
      return { ...k, focalKey: 'intro-door-open' };
    }
    if (t < 4.5) {
      const k = KEYFRAMES[3];
      return { ...k, focalKey: 'anchor1-mirror' };
    }
    if (t < 5.3) {
      const k = KEYFRAMES[5];
      return { ...k, focalKey: 'anchor1-profiles' };
    }
    if (t < 6.2) {
      const k = KEYFRAMES[6];
      return { ...k, focalKey: 'anchor1-akad' };
    }
    if (t >= 60.8 && t < 63.1) {
      const k = KEYFRAMES[29];
      return { ...k, focalKey: 'anchor2-calendar' };
    }
    if (t >= 63.1 && t < 65.3) {
      const k = KEYFRAMES[31];
      return { ...k, focalKey: 'anchor2-resepsi' };
    }
    if (t >= 65.3 && t < 67.6) {
      const k = KEYFRAMES[33];
      return { ...k, focalKey: 'anchor2-tandakasih' };
    }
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
      door: 1.0,
      stationId: active.id,
      focalKey: active.id
    };
  }

  function sampleCamera(tSec) {
    const t = Math.max(0, Math.min(TOTAL_DURATION, tSec));
    if (prefersReducedMotion) {
      return getReducedMotionPose(t);
    }
    let i = 0;
    while (i < KEYFRAMES.length - 2 && t > KEYFRAMES[i + 1].t) i++;
    const k0 = KEYFRAMES[Math.max(0, i - 1)];
    const k1 = KEYFRAMES[i];
    const k2 = KEYFRAMES[i + 1];
    const k3 = KEYFRAMES[Math.min(KEYFRAMES.length - 1, i + 2)];
    const u = smoothstep(0, 1, (t - k1.t) / Math.max(0.001, k2.t - k1.t));

    // Keep dwell segments rock-steady without Catmull-Rom overshoot
    const isDwell = (Math.abs(k2.x - k1.x) < 1e-4 && Math.abs(k2.y - k1.y) < 1e-4 && Math.abs(k2.z - k1.z) < 1e-4);
    return {
      x: isDwell ? k1.x : catmullRom(k0.x, k1.x, k2.x, k3.x, u),
      y: isDwell ? k1.y : catmullRom(k0.y, k1.y, k2.y, k3.y, u),
      z: isDwell ? k1.z : catmullRom(k0.z, k1.z, k2.z, k3.z, u),
      lx: k1.lx + (k2.lx - k1.lx) * u,
      ly: k1.ly + (k2.ly - k1.ly) * u,
      lz: k1.lz + (k2.lz - k1.lz) * u,
      door: k1.door + (k2.door - k1.door) * u,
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
    try {
      await navigator.clipboard.writeText(rek);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = rek;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    copyBtnLabel = 'TERSALIN ✓';
    btnCopy3D.redraw();
    if (btnEl) btnEl.textContent = 'Tersalin ✓';
    showToast('No. Rekening Tersalin');
    setTimeout(() => {
      copyBtnLabel = 'SALIN REKENING';
      btnCopy3D.redraw();
      if (btnEl) btnEl.textContent = 'Salin Mandiri · 1410019016658';
    }, 2200);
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
    if (m2Group.visible) calendarMirrorCue.redraw();
  }, 1000);

  // =========================================================================
  // 13. RENDER & ANIMATION LOOP (WITH TEMPERATURE LIGHTING & SMOOTHED LOOKAT)
  // =========================================================================
  const bellProjVec = new THREE.Vector3();
  const smoothLookVec = new THREE.Vector3(0, 0, -10);
  const rotatedLookVec = new THREE.Vector3();
  let lastDdayRedrawMs = 0;
  let lastScribbleRedrawMs = 0;

  function renderFrame(nowMs, dt) {
    const wc = nowMs * 0.001;
    calAnimPhase = wc;

    // Swinging Brass Bell Physics (suppressed when reduced motion is active)
    let bellAngle = prefersReducedMotion ? 0 : Math.sin(wc * 1.4) * 0.025;
    if (bellAnimAge > 0 && bellAnimAge < 3.8) {
      bellAnimAge += dt;
      if (!prefersReducedMotion) {
        bellAngle += Math.sin(bellAnimAge * 11.2) * Math.exp(-bellAnimAge * 1.05) * 0.46;
      }
    }
    bellPivot.rotation.z = bellAngle;

    // Smooth Steadicam Camera Pose & Gentle Eased LookAt (+ optional QA yaw)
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
      const alphaLook = 1 - Math.exp(-dt * 8.0);
      smoothLookVec.lerp({ x: pose.lx, y: pose.ly, z: pose.lz }, alphaLook);
    } else {
      snapCameraLook = false;
      smoothLookVec.set(pose.lx, pose.ly, pose.lz);
    }

    if (Math.abs(inspectYawOffset) > 1e-4) {
      const dx = smoothLookVec.x - camera.position.x;
      const dz = smoothLookVec.z - camera.position.z;
      const c = Math.cos(inspectYawOffset);
      const s = Math.sin(inspectYawOffset);
      rotatedLookVec.set(
        camera.position.x + dx * c - dz * s,
        smoothLookVec.y,
        camera.position.z + dx * s + dz * c
      );
      camera.lookAt(rotatedLookVec);
    } else {
      camera.lookAt(smoothLookVec);
    }

    // Double Door 3D Swing & Entrance Fade
    const swingAngle = pose.door * 1.50;
    pivotLeft.rotation.y = swingAngle;
    pivotRight.rotation.y = -swingAngle;

    const doorAlpha = smoothstep(5.8, 8.6, pose.z);
    const doorVisible = doorAlpha > 0.01;
    doorFrame.visible = doorVisible;
    pivotLeft.visible = doorVisible;
    pivotRight.visible = doorVisible;
    bellPivot.visible = doorVisible;
    doorFrame.material.opacity = doorAlpha;
    doorLeftMesh.material.opacity = doorAlpha;
    doorRightMesh.material.opacity = doorAlpha;
    doorLeftMesh.material.transparent = doorAlpha < 0.99;
    doorRightMesh.material.transparent = doorAlpha < 0.99;
    bellMesh.material.opacity = doorAlpha;

    if (appState === 'IDLE') {
      bellProjVec.copy(bellWorldCenter).project(camera);
      bellHotspot.style.left = `${((bellProjVec.x * 0.5 + 0.5) * stageWrap.clientWidth).toFixed(1)}px`;
      bellHotspot.style.top = `${((-bellProjVec.y * 0.5 + 0.5) * stageWrap.clientHeight).toFixed(1)}px`;
    }

    // Room Visibility & Couple Threshold Smooth Dissolution
    const doorsClosed = pose.door < 0.02 && pose.z > 12.2;
    m1Group.visible = !doorsClosed && pose.z > -16.8;
    m2Group.visible = !doorsClosed;
    thresholdGroup.visible = !doorsClosed && pose.z > -19.8;

    // Temperature Lighting & Luminous Fog Interpolation Across All 11 Chapters
    scene.background.copy(temp.bg);
    scene.fog.color.copy(temp.fog);
    scene.fog.near = 10.5 + 7.5 * temp.dark;
    scene.fog.far = 22.5 + 19.5 * temp.dark;
    m2WallMat.color.copy(temp.wall);
    m2FloorMat.color.copy(temp.floor);
    m2CeilMat.color.copy(temp.ceil);

    coupleMesh.material.opacity = smoothstep(-19.2, -16.2, pose.z);
    coupleHaloMat.opacity = 0.68 * coupleMesh.material.opacity;

    // Distance-Driven Ethereal Cloud Auto-Reveal / Auto-Fade (using world position!)
    for (const node of cloudFadeNodes) {
      node.mesh.getWorldPosition(rotatedLookVec);
      const dist = camera.position.distanceTo(rotatedLookVec);
      let op = 1 - smoothstep(node.fadeFull, node.fadeStart, dist);
      if (node.timeFn) op *= node.timeFn(simTime);
      node.mat.opacity = Math.max(0, Math.min(1, op));
      node.mesh.visible = node.mat.opacity > 0.015;
    }

    starryDome.material.opacity = smoothstep(-90.0, -96.5, pose.z);
    starryDome.visible = starryDome.material.opacity > 0.01;

    // Smooth animated calligraphy ink wave on Groom cloud [SCRIBBLE-ORTU-ZULFAN]
    if (simTime >= 1.5 && simTime <= 6.5) {
      if (appState === 'PLAYING' && !prefersReducedMotion && (nowMs - lastScribbleRedrawMs > 60)) {
        lastScribbleRedrawMs = nowMs;
        scribbleAnimProgress = 0.20 + 0.80 * (0.5 - 0.5 * Math.cos(wc * 2.1));
        groomCloudCue.redraw();
      } else if ((appState !== 'PLAYING' || prefersReducedMotion) && scribbleAnimProgress < 0.999) {
        scribbleAnimProgress = 1.0;
        groomCloudCue.redraw();
      }
    }

    // Smooth D-Day '14' pulse refresh while looking at Calendar
    if (simTime >= 60.8 && simTime <= 67.6 && (nowMs - lastDdayRedrawMs > 90)) {
      lastDdayRedrawMs = nowMs;
      calendarMirrorCue.redraw();
    }

    updateStoryBubble(simTime);

    const inMoment2 = simTime >= 38.2;
    // Keep M2 warm & airy; subtle night vignette only in Starry Dome Finale
    stageWrap.classList.toggle('mode-dark', temp.dark > 0.6);

    // Subtle Living Motion on Botanicals, Lamps & Floating Envelope (calm when reduced motion is active)
    const motionAmp = prefersReducedMotion ? 0 : 1;
    m1Ginkgo.rotation.z = motionAmp * Math.sin(wc * 0.95) * 0.03;
    m1OrchidL.rotation.z = motionAmp * Math.sin(wc * 0.65) * 0.012;
    m2LampsRed.rotation.z = motionAmp * Math.sin(wc * 0.6) * 0.015;
    m2LampGreen.rotation.z = motionAmp * Math.cos(wc * 0.55) * 0.018;
    if (chatEnvelopeGroup) {
      chatEnvelopeGroup.position.y = -1.65 + motionAmp * Math.sin(wc * 1.8) * 0.12;
      chatEnvelopeGroup.rotation.y = motionAmp * Math.sin(wc * 0.9) * 0.24;
    }

    m2Glows.forEach(g => {
      const f = prefersReducedMotion ? 0.94 : (0.88 + 0.12 * Math.sin(wc * 5.4 + g.phase) + 0.06 * Math.cos(wc * 11.2 + g.phase));
      g.sp.scale.set(g.base * f, g.base * f, 1);
      g.sp.material.color.copy(temp.glow);
      g.sp.material.opacity = 0.42 * f;
    });

    if (!prefersReducedMotion) {
      const posAttr = mGeo.attributes.position;
      for (let i = 0; i < MOTE_COUNT; i++) {
        posAttr.array[i * 3 + 1] += Math.sin(wc * 0.75 + mPhase[i]) * 0.0014;
      }
      posAttr.needsUpdate = true;
    }

    syncAudioVolume(simTime);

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
