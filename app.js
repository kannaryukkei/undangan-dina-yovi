(() => {
  'use strict';

  const TOTAL_DURATION = 75.0;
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
  // 2. THREE.JS SCENE, RENDERER & HIGH-DPI 3D TEXTURE FACTORIES
  // =========================================================================
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x130807);
  scene.fog = new THREE.Fog(0x130807, 17, 56);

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

  function addPlane(parent, src, w, h, x, y, z, options = {}) {
    const {
      transparent = true,
      alphaTest = transparent ? 0.12 : 0,
      depthWrite = !transparent,
      rotY = 0,
      rotX = 0,
      side = THREE.FrontSide,
      renderOrder = 2
    } = options;
    const mat = new THREE.MeshBasicMaterial({
      map: loadTex(src),
      transparent,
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

  // Borderless dreamy semi-transparent white cloud mist — zero oval clip or edge boundary!
  function drawCloudAura(ctx, w, h, peakAlpha = 0.86) {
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

  // Soft ivory-cream radial glaze inside ornate sage mirror oval
  function drawMirrorGlow(ctx, w, h) {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.48);
    ctx.scale(1, (h * 0.42) / (w * 0.40));
    const r = w * 0.42;
    const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    g.addColorStop(0.0, 'rgba(247, 243, 228, 0.88)');
    g.addColorStop(0.72, 'rgba(242, 236, 214, 0.62)');
    g.addColorStop(1.0, 'rgba(242, 236, 214, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Contact shadows under floor-standing sculptural installations & props
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256; shadowCanvas.height = 256;
  const sctx = shadowCanvas.getContext('2d');
  const sg = sctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  sg.addColorStop(0.0, 'rgba(0, 0, 0, 0.58)');
  sg.addColorStop(0.58, 'rgba(0, 0, 0, 0.28)');
  sg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = sg; sctx.fillRect(0, 0, 256, 256);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);

  function addContactShadow(parent, x, z, rx, rz, y, opacity = 1.0) {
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

  // Shared glow radial sprite texture for candles, chandelier flames & atmospheric halos
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64; glowCanvas.height = 64;
  const gctx = glowCanvas.getContext('2d');
  const gg = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gg.addColorStop(0.0, 'rgba(255, 248, 214, 1)');
  gg.addColorStop(0.35, 'rgba(255, 198, 118, 0.52)');
  gg.addColorStop(1.0, 'rgba(255, 170, 82, 0)');
  gctx.fillStyle = gg; gctx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(glowCanvas);

  // 3D Crystal-Candle Chandelier Factory
  const goldMat = new THREE.MeshBasicMaterial({ color: 0xC2A265 });
  const bronzeMat = new THREE.MeshBasicMaterial({ color: 0x4A3220 });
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
          map: glowTex, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false
        }));
        flame.position.set(cx, tier.y + tier.stick + 0.12, cz);
        flame.scale.set(0.36, 0.36, 1);
        g.add(flame);
      }
    }
    parent.add(g);
    return g;
  }

  // =========================================================================
  // 3. MOMENT 1: IVORY DRAPERY SANCTUARY & SCULPTURAL BOTANICAL CONSERVATORY
  // =========================================================================
  const m1Group = new THREE.Group();
  scene.add(m1Group);

  // Open Arched Drapery Wall separating Room 1 & Room 2 (z = -15.2)
  addPlane(m1Group, 'assets/m1_archway_wall.png', 25.0, 14.8, 0, 0.55, -15.2, {
    transparent: true, alphaTest: 0.14, depthWrite: true, side: THREE.DoubleSide, renderOrder: 3
  });

  // Seamless Enclosing Ivory Silk Side Walls & Canopy + Travertine Stone Floor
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

  // Botanical Garden Sculptural Installations replacing old florals & removed photo frames!
  // Uses alphaTest: 0.16 + depthWrite: true to eliminate behind-floral sorting glitches.
  addPlane(m1Group, 'assets/olive_drape.png', 3.8, 8.2, -5.8, 0.4, -6.2, { rotY: 0.34, alphaTest: 0.16, depthWrite: true, renderOrder: 3 });
  addPlane(m1Group, 'assets/olive_drape.png', 3.8, 8.2, 5.8, 0.4, -6.8, { rotY: -0.34, alphaTest: 0.16, depthWrite: true, renderOrder: 3 });

  // Forefront Asymmetric Botanical Sculptures (flush-grounded on floor -3.80!)
  addPlane(m1Group, 'assets/botanical_calla_vase.png', 1.95, 3.05, -2.95, groundY(3.05), -2.0, { rotY: 0.22, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_altar_white.png', 2.20, 3.30, 3.10, groundY(3.30), -2.6, { rotY: -0.24, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });

  // Sculptural Moss Arch beside QS Ar-Rum Mirror (Left Sanctuary)
  addPlane(m1Group, 'assets/botanical_moss_arch.png', 2.80, 3.15, -5.25, groundY(3.15), -6.6, { rotY: 0.30, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });

  // Two Sculptural Botanical Plinths replacing removed portrait frames in Room 1 (-10.5)
  const m1OrchidL = addPlane(m1Group, 'assets/botanical_orchid_stand.png', 2.55, 3.05, -2.75, groundY(3.05), -10.5, { rotY: 0.14, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m1Group, 'assets/botanical_berry_plinth.png', 2.55, 3.15, 2.85, groundY(3.15), -10.5, { rotY: -0.14, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  // Altar Blooms flanking Akad Stele
  addPlane(m1Group, 'assets/botanical_altar_white.png', 2.30, 3.45, 5.85, groundY(3.45), -11.0, { rotY: -0.30, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });

  // Delicate swinging Ginkgo stem beside Couple Entrance Zone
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
  addPlane(m1Group, 'assets/mirror_sage_oval.png', 3.75, 5.48, -3.9, 0.95, -7.1, { rotY: 0.28, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  makeTextPlane(m1Group, 1280, 1720, 2.55, 3.43, -3.88, 0.88, -7.00, 0.28, (ctx, w, h) => {
    drawMirrorGlow(ctx, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0A0500';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('FIRMAN ALLAH SWT', w / 2, 230);

    ctx.font = '700 76px "Amiri", serif';
    ctx.fillText('وَمِنْ اٰيٰتِهٖٓ اَنْ خَلَقَ لَكُمْ مِّنْ اَنْفُسِكُمْ', w / 2, 410);
    ctx.fillText('اَزْوَاجًا لِّتَسْكُنُوْٓا اِلَيْهَا وَجَعَلَ بَيْنَكُمْ', w / 2, 520);
    ctx.fillText('مَّوَدَّةً وَّرَحْمَةً', w / 2, 630);

    ctx.fillStyle = '#180B04';
    ctx.font = 'italic 600 58px "Cormorant Garamond", serif';
    const nextY = drawWrapped(
      ctx,
      '“Dan di antara tanda-tanda kebesaran-Nya ialah Dia menciptakan pasangan-pasangan untukmu agar kamu cenderung dan merasa tenteram kepadanya, serta menjadikan di antaramu rasa kasih dan sayang.”',
      w / 2, 800, w * 0.76, 78
    );

    ctx.fillStyle = '#5E0000';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('QS. AR-RUM : 21', w / 2, nextY + 54);
  });

  // Moment 1 Opening Cloud Title (blurs cleanly in on approach, dissolves on pass!)
  makeTextPlane(m1Group, 1400, 800, 2.60, 1.48, 0.0, 0.95, -2.4, 0, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.88);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6A0000';
    ctx.font = '700 38px "Cormorant Garamond", serif';
    ctx.fillText('M O M E N  I  ·  A K A D  N I K A H', w / 2, 245);

    ctx.fillStyle = '#160B00';
    ctx.font = '400 144px "Alex Brush", cursive';
    ctx.fillText('Dina & Zulfan', w / 2, 425);

    ctx.fillStyle = '#3D4D1E';
    ctx.font = '700 40px "Cormorant Garamond", serif';
    ctx.fillText('S A B T U ,  1 4  A G U S T U S  2 0 2 7', w / 2, 545);
  }, {
    fadeFull: 5.8,
    fadeStart: 9.8,
    timeFn: t => smoothstep(1.8, 3.2, t) * (1 - smoothstep(4.8, 6.2, t))
  });

  // Bride & Groom Floating Ethereal White Clouds (No Portraits in Room 1, generous safe margins!)
  makeTextPlane(m1Group, 1360, 740, 2.68, 1.46, -1.35, 0.28, -9.60, 0.08, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.90);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6A0000';
    ctx.font = '400 124px "Alex Brush", cursive';
    ctx.fillText('Dina', w / 2, 245);

    ctx.fillStyle = '#160B00';
    ctx.font = '700 40px "Cormorant Garamond", serif';
    ctx.fillText('FITRIA SURYA MADINA NASUTION', w / 2, 345);

    ctx.fillStyle = '#20160E';
    ctx.font = '600 40px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Putri Kedua dari Bapak Yahya Ansari Nasution & Ibu Kartika Maya Dewi', w / 2, 425, w * 0.64, 54);
  }, { fadeFull: 7.4, fadeStart: 10.6 });

  makeTextPlane(m1Group, 1360, 740, 2.68, 1.46, 1.35, -0.08, -9.60, -0.08, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.90);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6A0000';
    ctx.font = '400 124px "Alex Brush", cursive';
    ctx.fillText('Zulfan', w / 2, 245);

    ctx.fillStyle = '#160B00';
    ctx.font = '700 40px "Cormorant Garamond", serif';
    ctx.fillText('MUHAMMAD ZULFAN FARISY', w / 2, 345);

    ctx.fillStyle = '#20160E';
    ctx.font = '600 40px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Putra Ketiga dari Bapak ... & Ibu ...', w / 2, 425, w * 0.64, 54);
  }, { fadeFull: 7.4, fadeStart: 10.6 });

  // Unobstructed Right Wing: Fluted Limestone Akad Stele
  addPlane(m1Group, 'assets/m1_akad_pedestal.png', 4.30, 7.70, 4.45, -0.55, -11.5, { rotY: -0.32, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  makeTextPlane(m1Group, 1024, 1400, 1.90, 2.60, 4.38, 0.45, -11.30, -0.32, (ctx, w, h) => {
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 248, 230, 0.9)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#5E0000';
    ctx.font = '700 50px "Cormorant Garamond", serif';
    ctx.fillText('A K A D  N I K A H', w / 2, 330);

    ctx.fillStyle = '#160B00';
    ctx.font = '400 124px "Alex Brush", cursive';
    ctx.fillText('Sacred Vows', w / 2, 495);

    ctx.strokeStyle = 'rgba(194, 162, 101, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w * 0.30, 565); ctx.lineTo(w * 0.70, 565); ctx.stroke();

    ctx.fillStyle = '#160B00';
    ctx.font = '700 60px "Cormorant Garamond", serif';
    ctx.fillText('Sabtu, 14 Agustus 2027', w / 2, 680);

    ctx.fillStyle = '#3D4D1E';
    ctx.font = '700 58px "Cormorant Garamond", serif';
    ctx.fillText('15.00 – 16.00 WIB', w / 2, 770);

    ctx.fillStyle = '#20160E';
    ctx.font = '700 50px "Cormorant Garamond", serif';
    ctx.fillText('O L A  S P A C E', w / 2, 915);
    ctx.font = '500 44px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'The GreenLake ClubHouse, Lidah Kulon, Surabaya', w / 2, 995, w * 0.50, 58);
  });

  // =========================================================================
  // 3B. THRESHOLD CENTERPIECE #1: STANDING COUPLE FIGURE & "DOA & HARAPAN" CLOUD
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

  const coupleMesh = addPlane(thresholdGroup, 'assets/couple_standing.png', 2.72, 3.84, 0.0, groundY(3.84, 0.02), -15.55, {
    transparent: true, alphaTest: 0.02, depthWrite: false, side: THREE.DoubleSide, renderOrder: 6
  });

  // Ethereal White Cloud "Doa & Harapan" floating directly above the Standing Couple Figure!
  makeTextPlane(thresholdGroup, 1440, 1120, 3.45, 2.68, 0.0, 1.58, -15.15, 0, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.90);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 245, 0.98)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6A0000';
    ctx.font = '700 42px "Cormorant Garamond", serif';
    ctx.fillText('D O A  &  H A R A P A N', w / 2, 265);

    ctx.fillStyle = '#180B04';
    ctx.font = 'italic 600 48px "Cormorant Garamond", serif';
    const ny = drawWrapped(
      ctx,
      'Merupakan kehormatan besar bagi kami merayakan hari bahagia ini bersama orang-orang terkasih. Atas kehadiran serta doa restu yang tulus, terima kasih.',
      w / 2, 385, w * 0.64, 66
    );

    ctx.fillStyle = '#4B320B';
    ctx.font = '400 122px "Alex Brush", cursive';
    ctx.fillText('Dina & Zulfan', w / 2, ny + 82);
  }, {
    fadeFull: 6.2,
    fadeStart: 9.8,
    timeFn: t => smoothstep(26.5, 28.4, t) * (1 - smoothstep(31.8, 33.4, t))
  });

  // =========================================================================
  // 4. MOMENT 2: UNIFIED DARK ESPRESSO-MAROON HALL, GALLERY & TWIN SWANS
  // =========================================================================
  const m2Group = new THREE.Group();
  scene.add(m2Group);

  // Deep Espresso-Maroon Velvet Portal Curtains (z = -16.6)
  addPlane(m2Group, 'assets/m2_portal_curtains.png', 18.0, 10.12, 0, -0.1, -16.6, { side: THREE.DoubleSide, alphaTest: 0.06, renderOrder: 3 });

  // Unified Moody Dark Espresso & Burgundy Maroon Enclosing Hall (Left, Right & Back matched!)
  addPlane(m2Group, 'assets/m2_velvet_hall_wide.jpg', 44.0, 24.8, 0, 2.2, -55.0, { transparent: false, renderOrder: 0 });
  addPlane(m2Group, 'assets/m2_wall_maroon.jpg', 43.0, 17.5, -10.4, 2.5, -34.8, { transparent: false, rotY: Math.PI / 2, renderOrder: 0 });
  addPlane(m2Group, 'assets/m2_wall_maroon.jpg', 43.0, 17.5, 10.4, 2.5, -34.8, { transparent: false, rotY: -Math.PI / 2, renderOrder: 0 });

  // Moody Tapestry Alcove accents flanking the far Sanctuary Corners
  addPlane(m2Group, 'assets/m2_tapestry_alcove.jpg', 7.2, 7.0, -7.8, 0.2, -52.2, { transparent: false, rotY: 0.36, renderOrder: 1 });
  addPlane(m2Group, 'assets/m2_tapestry_alcove.jpg', 7.2, 7.0, 7.8, 0.2, -52.2, { transparent: false, rotY: -0.36, renderOrder: 1 });

  // Dark Burgundy-Espresso Matte Velvet Ceiling + Subtle Gold Cove Cornice
  const m2Ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(30.0, 41.0),
    new THREE.MeshBasicMaterial({ color: 0x261214 })
  );
  m2Ceil.rotation.x = Math.PI / 2;
  m2Ceil.position.set(0, 9.2, -35.0);
  m2Group.add(m2Ceil);

  const coveMat = new THREE.MeshBasicMaterial({ color: 0xB89352 });
  function addCove(w, x, y, z, rotY) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.16), coveMat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m2Group.add(m);
  }
  addCove(41.0, -10.3, 8.9, -35.0, Math.PI / 2);
  addCove(41.0, 10.3, 8.9, -35.0, -Math.PI / 2);
  addCove(20.6, 0, 8.9, -54.8, 0);
  addCove(20.6, 0, 8.9, -15.4, Math.PI);

  // Dark Walnut Reflection Floor
  const m2FloorTex = loadTex('assets/m2_floor_timber.jpg');
  m2FloorTex.wrapS = THREE.MirroredRepeatWrapping;
  m2FloorTex.wrapT = THREE.MirroredRepeatWrapping;
  m2FloorTex.repeat.set(3, 5);
  const m2Floor = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 41),
    new THREE.MeshBasicMaterial({ map: m2FloorTex })
  );
  m2Floor.rotation.x = -Math.PI / 2;
  m2Floor.position.set(0, -3.81, -35.7);
  m2Group.add(m2Floor);

  // Contact Shadows across Room 2 Gallery, Plinths & Swans
  addContactShadow(m2Group, -5.35, -31.8, 1.4, 0.85, -3.80);
  addContactShadow(m2Group, 5.35, -34.8, 1.4, 0.85, -3.80);
  addContactShadow(m2Group, -5.35, -38.0, 1.4, 0.85, -3.80);
  addContactShadow(m2Group, 5.35, -41.0, 1.4, 0.85, -3.80);
  addContactShadow(m2Group, -7.2, -30.6, 1.35, 0.80, -3.80);
  addContactShadow(m2Group, 7.2, -37.2, 1.35, 0.80, -3.80);
  addContactShadow(m2Group, 7.35, -47.8, 2.4, 1.2, -3.80);
  addContactShadow(m2Group, 2.1, -47.6, 1.05, 0.65, -3.80);
  addContactShadow(m2Group, -4.45, -47.6, 1.6, 0.9, -3.80);
  addContactShadow(m2Group, -3.35, -52.2, 1.3, 0.8, -3.80);
  addContactShadow(m2Group, 3.35, -52.2, 1.3, 0.8, -3.80);

  // Station 1: Borderless Floating Calendar & Live Countdown + D-Day '14' Pop Emphasis (No Pigura!)
  addPlane(m2Group, 'assets/monogram_zd_gold.png', 1.32, 1.25, 0.0, 2.38, -24.15, { alphaTest: 0.05, depthWrite: false, renderOrder: 12 });

  // Broad obsidian smoky backlight halo so borderless crystal calendar floats cleanly with zero backdrop clutter
  const calAura = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 6.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.92, depthWrite: false })
  );
  calAura.position.set(0.0, 0.05, -24.28);
  calAura.renderOrder = 10;
  m2Group.add(calAura);

  let calAnimPhase = 0;
  const calendarMirrorCue = makeTextPlane(m2Group, 1024, 1320, 2.75, 3.55, 0.0, 0.05, -24.20, 0, (ctx, w, h) => {
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.88)';
    ctx.shadowBlur = 16;

    ctx.fillStyle = '#EAD9A0';
    ctx.font = '700 44px "Cormorant Garamond", serif';
    ctx.fillText('S A V E  T H E  D A T E', w / 2, 100);

    ctx.fillStyle = '#FFFFFF';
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

    // Soft D-Day Pop-Up Accent driven by camera arrival & gentle pulse
    const pulse = 0.5 + 0.5 * Math.sin(calAnimPhase * 3.0);
    const focus14 = smoothstep(32.8, 34.4, simTime) * (1 - smoothstep(37.6, 39.0, simTime));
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
          // Radiant outer ring & soft glow halo for 14 Aug D-Day emphasis
          const rg = ctx.createRadialGradient(0, 0, 12, 0, 0, 72);
          rg.addColorStop(0, `rgba(218, 42, 42, ${0.42 + 0.22 * focus14})`);
          rg.addColorStop(1, 'rgba(128, 0, 0, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath(); ctx.arc(0, 0, 72, 0, Math.PI * 2); ctx.fill();

          ctx.fillStyle = '#8B0000';
          ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#F2D68A';
          ctx.lineWidth = 4.5;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 58px "Cormorant Garamond", serif';
          ctx.fillText('14', 0, 18);
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(245, 242, 232, 0.86)';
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
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 84px "Cormorant Garamond", serif';
      ctx.fillText(String(v.n).padStart(2, '0'), vx, 990);
      ctx.fillStyle = '#EAD9A0';
      ctx.font = '700 36px "Cormorant Garamond", serif';
      ctx.fillText(v.l, vx, 1040);
    });

    ctx.fillStyle = '#F5F5DC';
    ctx.font = '700 42px "Cormorant Garamond", serif';
    ctx.fillText('SABTU, 14 AGUSTUS 2027 · SURABAYA', w / 2, 1170);
  }, { fadeFull: 8.2, fadeStart: 13.5 });

  // Station 2: Galeri Foto Prewed di Dalam 4 Cermin Antik + Flush-Grounded Botanical Sculptures
  addPlane(m2Group, 'assets/prewed_mirror_1.png', 2.85, 3.41, -5.35, 0.25, -31.8, { rotY: 0.28, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  addPlane(m2Group, 'assets/prewed_mirror_2.png', 2.85, 3.41, 5.35, 0.05, -34.8, { rotY: -0.28, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  addPlane(m2Group, 'assets/prewed_mirror_3.png', 2.85, 3.41, -5.35, 0.25, -38.0, { rotY: 0.28, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  addPlane(m2Group, 'assets/prewed_mirror_4.png', 2.85, 3.41, 5.35, 0.05, -41.0, { rotY: -0.28, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });

  // Botanical Sculptures flanking the Mirror Gallery (flush on floor!)
  addPlane(m2Group, 'assets/botanical_berry_plinth.png', 2.65, 3.25, -7.2, groundY(3.25), -30.6, { rotY: 0.32, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m2Group, 'assets/botanical_moss_arch.png', 2.80, 3.10, 7.2, groundY(3.10), -37.2, { rotY: -0.32, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });

  makeTextPlane(m2Group, 1360, 520, 3.85, 1.47, 0.0, 2.35, -34.2, 0, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.90);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6A0000';
    ctx.font = '700 40px "Cormorant Garamond", serif';
    ctx.fillText('P H O T O  G A L L E R Y', w / 2, 165);
    ctx.fillStyle = '#160B00';
    ctx.font = '400 142px "Alex Brush", cursive';
    ctx.fillText('Our Moments', w / 2, 325);
  }, { fadeFull: 8.6, fadeStart: 12.8 });

  // Station 3 (Right Wing): Espresso Satin Botanical Table, Red Poppy Lamps & Cloud Resepsi
  addPlane(m2Group, 'assets/botanical_espresso_table.png', 4.5, 5.63, 7.20, groundY(5.63, 0.05), -47.8, { rotY: -0.22, alphaTest: 0.14, depthWrite: true, renderOrder: 5 });
  addPlane(m2Group, 'assets/botanical_calla_vase.png', 1.85, 2.75, 1.9, groundY(2.75), -47.6, { rotY: 0.14, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  const m2LampsRed = addPlane(m2Group, 'assets/lamps-red.png', 2.2, 2.88, 7.6, 4.15, -46.8, { rotY: -0.18, alphaTest: 0.12, depthWrite: true, renderOrder: 6 });

  makeTextPlane(m2Group, 1380, 1220, 3.60, 3.18, 4.10, 0.92, -47.4, -0.18, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.90);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 244, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6A0000';
    ctx.font = '700 36px "Cormorant Garamond", serif';
    ctx.fillText('D A R K  E L E G A N C E  ·  R E S E P S I', w / 2, 275);

    ctx.fillStyle = '#160B00';
    ctx.font = '400 152px "Alex Brush", cursive';
    ctx.fillText('Resepsi', w / 2, 435);

    ctx.fillStyle = '#3D4D1E';
    ctx.font = '700 44px "Cormorant Garamond", serif';
    ctx.fillText('Sabtu, 14 Agustus 2027 · 16.30–18.30 WIB', w / 2, 555);

    ctx.fillStyle = '#160B00';
    ctx.font = '700 46px "Cormorant Garamond", serif';
    ctx.fillText('O L A  S P A C E', w / 2, 660);

    ctx.fillStyle = '#24140B';
    ctx.font = '600 42px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'The GreenLake ClubHouse, Jl. Citra Utama Lidah Kulon 1, Blok C-6, Surabaya 60213', w / 2, 735, w * 0.60, 58);
  }, { fadeFull: 9.2, fadeStart: 13.8 });

  const btnMaps3D = makeTextPlane(m2Group, 760, 190, 2.35, 0.59, 4.10, -0.82, -47.15, -0.18, (ctx, w, h) => {
    ctx.fillStyle = '#800000';
    ctx.strokeStyle = '#C2A265';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(12, 12, w - 24, h - 24, 80);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F5F5DC';
    ctx.font = '700 50px "Cormorant Garamond", serif';
    ctx.fillText('📍  LIHAT LOKASI', w / 2, h / 2 + 2);
  });

  // Station 4 (Left Wing): Smoked Filigree Plaque (Tanda Kasih) — High-Contrast Luminous Ivory/Gold over Smoked Glass!
  addPlane(m2Group, 'assets/mandiri_plaque_smoked.png', 3.45, 5.73, -4.45, -0.05, -47.6, { rotY: 0.18, alphaTest: 0.14, depthWrite: true, renderOrder: 4 });
  const m2LampGreen = addPlane(m2Group, 'assets/lamp-green.png', 1.85, 2.55, -6.5, 2.95, -46.8, { rotY: 0.18, alphaTest: 0.12, depthWrite: true, renderOrder: 6 });

  makeTextPlane(m2Group, 1024, 1300, 2.50, 3.17, -4.38, 0.30, -47.45, 0.18, (ctx, w, h) => {
    // Deep smoked glass radial vignette directly behind typography so silver glare never washes text out
    ctx.save();
    ctx.translate(w * 0.5, h * 0.50);
    ctx.scale(1, (h * 0.38) / (w * 0.36));
    const rg = ctx.createRadialGradient(0, 0, w * 0.08, 0, 0, w * 0.40);
    rg.addColorStop(0.0, 'rgba(20, 10, 6, 0.72)');
    rg.addColorStop(0.76, 'rgba(20, 10, 6, 0.45)');
    rg.addColorStop(1.0, 'rgba(20, 10, 6, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(0, 0, w * 0.40, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 12;

    ctx.fillStyle = '#F2D68A';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('T A N D A  K A S I H', w / 2, 290);

    ctx.fillStyle = '#FFFDF5';
    ctx.font = '600 italic 50px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Doa restu Anda adalah karunia berarti. Tanda kasih cashless melalui:', w / 2, 385, w * 0.72, 66);

    ctx.fillStyle = '#F2D68A';
    ctx.font = '700 52px "Cormorant Garamond", serif';
    ctx.fillText('BANK MANDIRI', w / 2, 650);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 88px "Cormorant Garamond", serif';
    ctx.fillText('1410019016658', w / 2, 770);

    ctx.fillStyle = '#F7EFE0';
    ctx.font = '700 44px "Cormorant Garamond", serif';
    ctx.fillText('FITRIA SURYA MADINA NASUTION', w / 2, 855);
  });

  let copyBtnLabel = 'SALIN REKENING';
  const btnCopy3D = makeTextPlane(m2Group, 760, 190, 2.25, 0.56, -4.38, -1.30, -47.25, 0.18, (ctx, w, h) => {
    ctx.fillStyle = '#6B2337';
    ctx.strokeStyle = '#C2A265';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(12, 12, w - 24, h - 24, 80);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F5F5DC';
    ctx.font = '700 48px "Cormorant Garamond", serif';
    ctx.fillText(copyBtnLabel, w / 2, h / 2 + 2);
  });

  // =========================================================================
  // 4B. CENTERPIECE #2: TWIN WHITE SWANS ON BLACK MIRROR POOL (FINALE SANCTUARY)
  // =========================================================================
  const swanPool = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 3.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.94, depthWrite: false })
  );
  swanPool.rotation.x = -Math.PI / 2;
  swanPool.position.set(0.0, -3.79, -51.4);
  swanPool.renderOrder = 2;
  m2Group.add(swanPool);

  addPlane(m2Group, 'assets/swans_finale.png', 4.65, 2.08, 0.0, groundY(2.08, 0.14), -51.35, {
    transparent: true, alphaTest: 0.02, depthWrite: false, renderOrder: 6
  });
  addPlane(m2Group, 'assets/botanical_altar_white.png', 2.40, 3.58, -3.45, groundY(3.58), -52.2, { rotY: 0.24, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });
  addPlane(m2Group, 'assets/botanical_berry_plinth.png', 2.45, 3.14, 3.45, groundY(3.14), -52.2, { rotY: -0.24, alphaTest: 0.16, depthWrite: true, renderOrder: 5 });

  makeTextPlane(m2Group, 1380, 560, 3.65, 1.48, 0.0, 0.40, -50.8, 0, (ctx, w, h) => {
    drawCloudAura(ctx, w, h, 0.88);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 252, 245, 0.96)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#6A0000';
    ctx.font = '700 32px "Cormorant Garamond", serif';
    ctx.fillText('SAKINAH · MAWADDAH · WARAHMAH', w / 2, 195);
    ctx.fillStyle = '#160B00';
    ctx.font = '400 138px "Alex Brush", cursive';
    ctx.fillText('Dina & Zulfan', w / 2, 345);
  }, { fadeFull: 8.0, fadeStart: 12.2 });

  // Hanging 3D Chandeliers positioned high & out of Calendar sightlines!
  makeChandelier(m2Group, 0.0, 5.9, -20.5, 0.95);
  makeChandelier(m2Group, -5.2, 5.1, -36.0, 0.9);
  makeChandelier(m2Group, 5.2, 5.2, -44.2, 1.0);
  makeChandelier(m2Group, 0.0, 5.2, -50.8, 1.05);

  const m2GlowDefs = [
    [6.1, -2.5, -47.0, 1.4], [7.8, 3.5, -46.5, 2.0], [-6.5, 2.3, -46.5, 1.7],
    [-2.4, -3.1, -51.4, 1.3], [2.4, -3.1, -51.4, 1.3],
    [0.0, 4.8, -36.0, 4.2]
  ];
  const m2Glows = m2GlowDefs.map(([x, y, z, s], idx) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, opacity: 0.44, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    sp.position.set(x, y, z);
    sp.scale.set(s, s, 1);
    m2Group.add(sp);
    return { sp, base: s, phase: idx * 1.4 };
  });

  const MOTE_COUNT = 260;
  const mGeo = new THREE.BufferGeometry();
  const mPos = new Float32Array(MOTE_COUNT * 3);
  const mPhase = new Float32Array(MOTE_COUNT);
  for (let i = 0; i < MOTE_COUNT; i++) {
    mPos[i * 3 + 0] = (Math.random() - 0.5) * 22.0;
    mPos[i * 3 + 1] = (Math.random() - 0.5) * 12.0;
    mPos[i * 3 + 2] = -52.0 + Math.random() * 58.0;
    mPhase[i] = Math.random() * Math.PI * 2;
  }
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const motes = new THREE.Points(mGeo, new THREE.PointsMaterial({
    size: 0.14, map: glowTex, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  scene.add(motes);

  // =========================================================================
  // 5. THRESHOLD: WALNUT DOUBLE DOORS & SWINGING BRASS BELL
  // =========================================================================
  const DOOR_SCALE = 8.88 / 1376;
  const doorFrame = addPlane(scene, 'assets/door_frame.png', 4.96, 8.88, 0, 0, 6.00, { alphaTest: 0.08, depthWrite: true, renderOrder: 8 });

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
  // 6. 75-SECOND NATURAL STEADICAM 3D SPLINE
  // =========================================================================
  const KEYFRAMES = [
    // Enter through Walnut Doors into Botanical Conservatory
    { t: 0.0,  x: 0.0,   y: 0.0,   z: 14.2,  lx: 0.0,   ly: 0.0,   lz: -10.0, door: 0.0 },
    { t: 2.0,  x: 0.0,   y: 0.0,   z: 8.8,   lx: 0.0,   ly: 0.35,  lz: -12.0, door: 1.0 },
    { t: 4.5,  x: 0.0,   y: 0.60,  z: 3.6,   lx: 0.0,   ly: 0.85,  lz: -12.0, door: 1.0 },
    // Left Wing: Sage Baroque Oval Mirror (QS. Ar-Rum : 21)
    { t: 7.5,  x: -2.10, y: 0.88,  z: -0.95, lx: -3.88, ly: 0.88,  lz: -7.02, door: 1.0 },
    { t: 10.2, x: -2.10, y: 0.88,  z: -0.95, lx: -3.88, ly: 0.88,  lz: -7.02, door: 1.0 },
    // Glide across Dina & Botanical Orchid Cloud (clean margin, centered cloud!)
    { t: 12.6, x: -1.25, y: 0.25,  z: -2.5,  lx: -1.35, ly: 0.25,  lz: -9.60, door: 1.0 },
    { t: 14.8, x: -1.25, y: 0.25,  z: -2.6,  lx: -1.35, ly: 0.25,  lz: -9.60, door: 1.0 },
    // Glide smoothly to Zulfan & Botanical Berry Cloud
    { t: 16.8, x: 1.25,  y: -0.05, z: -2.5,  lx: 1.35,  ly: -0.08, lz: -9.60, door: 1.0 },
    { t: 19.0, x: 1.25,  y: -0.05, z: -2.6,  lx: 1.35,  ly: -0.08, lz: -9.60, door: 1.0 },
    // Wide Conservatory Vista + Glimpse of Archway Couple Ahead
    { t: 21.0, x: 0.0,   y: 0.15,  z: 1.2,   lx: 0.0,   ly: 0.0,   lz: -14.5, door: 1.0 },
    // Fluted Limestone Akad Stele (head-on)
    { t: 23.6, x: 2.62,  y: 0.45,  z: -6.04, lx: 4.38,  ly: 0.45,  lz: -11.30, door: 1.0 },
    { t: 26.0, x: 2.62,  y: 0.45,  z: -6.04, lx: 4.38,  ly: 0.45,  lz: -11.30, door: 1.0 },
    // Centerpiece #1: Standing Bridal Couple Figure & Floating "Doa & Harapan" Cloud in Transition!
    { t: 28.0, x: 0.0,   y: -0.15, z: -8.6,  lx: 0.0,   ly: -0.15, lz: -15.55, door: 1.0 },
    { t: 30.8, x: 0.0,   y: 0.35,  z: -10.0, lx: 0.0,   ly: 0.40,  lz: -15.40, door: 1.0 },
    // Graceful Arc Right Around Couple Figure through Open Velvet Archway into Room 2!
    { t: 32.5, x: 1.75,  y: 0.15,  z: -15.6, lx: 0.45,  ly: 0.15,  lz: -24.2, door: 1.0 },
    // Station 1: Borderless Save The Date & D-Day '14' Pop Emphasis (ease gently closer!)
    { t: 34.4, x: 0.0,   y: 0.05,  z: -18.2, lx: 0.0,   ly: 0.05,  lz: -24.2, door: 1.0 },
    { t: 37.2, x: 0.0,   y: 0.05,  z: -17.3, lx: 0.0,   ly: 0.05,  lz: -24.2, door: 1.0 },
    // Steadicam Curve Left Around Borderless Calendar -> Enter Dark Gallery Aisle
    { t: 38.8, x: -2.2,  y: 0.35,  z: -23.0, lx: 0.0,   ly: 2.15,  lz: -34.2, door: 1.0 },
    // "Our Moments" Luminous Cloud Title Hold
    { t: 40.4, x: 0.0,   y: 1.25,  z: -25.8, lx: 0.0,   ly: 2.25,  lz: -34.2, door: 1.0 },
    { t: 41.8, x: 0.0,   y: 1.25,  z: -26.0, lx: 0.0,   ly: 2.25,  lz: -34.2, door: 1.0 },
    // Smooth Sinuous Forward Glide Through 4 Prewed Mirrors (natural center-aisle flow, zero clipping!)
    { t: 43.4, x: -1.60, y: 0.25,  z: -27.2, lx: -5.35, ly: 0.28,  lz: -31.8, door: 1.0 },
    { t: 44.6, x: -1.55, y: 0.25,  z: -27.6, lx: -5.35, ly: 0.28,  lz: -31.8, door: 1.0 },
    { t: 46.2, x: 1.60,  y: 0.05,  z: -30.2, lx: 5.35,  ly: 0.08,  lz: -34.8, door: 1.0 },
    { t: 47.4, x: 1.55,  y: 0.05,  z: -30.6, lx: 5.35,  ly: 0.08,  lz: -34.8, door: 1.0 },
    { t: 49.0, x: -1.60, y: 0.25,  z: -33.4, lx: -5.35, ly: 0.28,  lz: -38.0, door: 1.0 },
    { t: 50.2, x: -1.55, y: 0.25,  z: -33.8, lx: -5.35, ly: 0.28,  lz: -38.0, door: 1.0 },
    { t: 51.8, x: 1.60,  y: 0.05,  z: -36.4, lx: 5.35,  ly: 0.08,  lz: -41.0, door: 1.0 },
    { t: 53.0, x: 1.55,  y: 0.05,  z: -36.8, lx: 5.35,  ly: 0.08,  lz: -41.0, door: 1.0 },
  // Advance cleanly past Mirror 4 -> Station 3 (Right Wing): Resepsi Cloud + Red Poppy Lamps + Maps Button
    { t: 54.6, x: 3.90,  y: 0.72,  z: -42.3, lx: 4.10,  ly: 0.72,  lz: -47.5, door: 1.0 },
    { t: 57.2, x: 3.90,  y: 0.72,  z: -42.3, lx: 4.10,  ly: 0.72,  lz: -47.5, door: 1.0 },
    // Station 4 (Left Wing): Smoked Filigree Plaque (Tanda Kasih)
    { t: 59.0, x: -3.60, y: 0.28,  z: -42.2, lx: -4.38, ly: 0.28,  lz: -47.45, door: 1.0 },
    { t: 61.6, x: -3.60, y: 0.28,  z: -42.2, lx: -4.38, ly: 0.28,  lz: -47.45, door: 1.0 },
    // Centerpiece #2: Twin White Swans on Dark Reflection Pool (Finale!)
    { t: 63.4, x: 0.0,   y: -0.45, z: -44.2, lx: 0.0,   ly: -1.45, lz: -51.4, door: 1.0 },
    { t: 66.8, x: 0.0,   y: -0.35, z: -44.6, lx: 0.0,   ly: -1.40, lz: -51.4, door: 1.0 },
    // Grand Pull-Out: Swing smoothly around Calendar & Couple -> Close Doors
    { t: 69.2, x: -2.6,  y: 0.70,  z: -25.0, lx: 0.0,   ly: 0.75,  lz: -36.0, door: 1.0 },
    { t: 71.2, x: 1.75,  y: 0.15,  z: -15.6, lx: 0.0,   ly: 0.35,  lz: -24.0, door: 1.0 },
    { t: 73.2, x: 0.0,   y: 0.02,  z: 7.4,   lx: 0.0,   ly: 0.20,  lz: -10.0, door: 1.0 },
    { t: 75.0, x: 0.0,   y: 0.0,   z: 14.2,  lx: 0.0,   ly: 0.0,   lz: -10.0, door: 0.0 }
  ];

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  function sampleCamera(tSec) {
    const t = Math.max(0, Math.min(TOTAL_DURATION, tSec));
    let i = 0;
    while (i < KEYFRAMES.length - 2 && t > KEYFRAMES[i + 1].t) i++;
    const k0 = KEYFRAMES[Math.max(0, i - 1)];
    const k1 = KEYFRAMES[i];
    const k2 = KEYFRAMES[i + 1];
    const k3 = KEYFRAMES[Math.min(KEYFRAMES.length - 1, i + 2)];
    const u = smoothstep(0, 1, (t - k1.t) / Math.max(0.001, k2.t - k1.t));
    return {
      x:  catmullRom(k0.x,  k1.x,  k2.x,  k3.x,  u),
      y:  catmullRom(k0.y,  k1.y,  k2.y,  k3.y,  u),
      z:  catmullRom(k0.z,  k1.z,  k2.z,  k3.z,  u),
      lx: k1.lx + (k2.lx - k1.lx) * u,
      ly: k1.ly + (k2.ly - k1.ly) * u,
      lz: k1.lz + (k2.lz - k1.lz) * u,
      door: k1.door + (k2.door - k1.door) * u
    };
  }

  // =========================================================================
  // 7. RAYCASTING FOR CLICKABLE 3D BUTTONS (MAPS & COPY REKENING)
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
  // 8. AUDIO & BULLETPROOF MUTE + STATE MACHINE + SKIP FOR REPEAT VISITORS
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
  // 9. SMOOTH KINETIC SCROLL + SWIPE + INTERACTIVE SCRUBBER
  // =========================================================================
  let touchStartY = null;
  let touchStartX = null;
  let touchLastY = null;
  let touchLastX = null;
  let touchLastMs = 0;
  let touchMoved = false;
  let scrubVelocity = 0;

  function applySimDelta(deltaSec) {
    simTime = Math.max(2.0, Math.min(TOTAL_DURATION, simTime + deltaSec));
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
    const stepSec = delta * 0.015; // Tuned calmer scroll & swipe sensitivity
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

  // Direct Scrubber on the Right Moment Thread (I — II)
  let scrubbingThread = false;
  let snapCameraLook = false;
  function scrubFromClientY(clientY) {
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

  // Tap Stage: First check 3D Raycaster buttons (Maps / Copy Rekening), else Toggle Play/Pause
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
  // 10. RSVP & WISHES (WITH SENDER-ONLY DELETE) + LIVE CALENDAR D-DAY REFRESH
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

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      dynamicCanvases.forEach(fn => fn());
    });
  }
  setInterval(() => {
    if (m2Group.visible) calendarMirrorCue.redraw();
  }, 1000);

  // =========================================================================
  // 11. RENDER & ANIMATION LOOP (WITH SMOOTHED LOOKAT & PROXIMITY CLOUD FADE)
  // =========================================================================
  const bellProjVec = new THREE.Vector3();
  const smoothLookVec = new THREE.Vector3(0, 0, -10);
  let lastDdayRedrawMs = 0;

  function animate(nowMs) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.14, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    const wc = nowMs * 0.001;
    calAnimPhase = wc;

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

    // Apply kinetic glide inertia after touch swipe/scroll lift
    if (Math.abs(scrubVelocity) > 0.02 && touchStartY === null && (appState === 'PLAYING' || appState === 'PAUSED')) {
      applySimDelta(scrubVelocity * dt);
      scrubVelocity *= Math.exp(-dt * 6.5);
    }

    // Swinging Brass Bell Physics
    let bellAngle = Math.sin(wc * 1.4) * 0.025;
    if (bellAnimAge > 0 && bellAnimAge < 3.8) {
      bellAnimAge += dt;
      bellAngle += Math.sin(bellAnimAge * 11.2) * Math.exp(-bellAnimAge * 1.05) * 0.46;
    }
    bellPivot.rotation.z = bellAngle;

    // Smooth Steadicam Camera Pose & Gentle Eased LookAt
    const pose = sampleCamera(simTime);
    camera.position.set(pose.x, pose.y, pose.z);
    if (appState === 'PLAYING' && !snapCameraLook) {
      const alphaLook = 1 - Math.exp(-dt * 8.0);
      smoothLookVec.lerp({ x: pose.lx, y: pose.ly, z: pose.lz }, alphaLook);
      camera.lookAt(smoothLookVec);
    } else {
      snapCameraLook = false;
      smoothLookVec.set(pose.lx, pose.ly, pose.lz);
      camera.lookAt(pose.lx, pose.ly, pose.lz);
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

    // Room Visibility, Fog Depth Veil & Couple Threshold Smooth Dissolution
    const doorsClosed = pose.door < 0.02 && pose.z > 12.2;
    m1Group.visible = !doorsClosed && pose.z > -16.8;
    m2Group.visible = !doorsClosed;
    thresholdGroup.visible = !doorsClosed && pose.z > -19.8;

    const m2Mix = smoothstep(-14.5, -18.5, pose.z);
    scene.fog.near = 10.5 + 4.5 * m2Mix;
    scene.fog.far = 25.0 + 13.0 * m2Mix;

    coupleMesh.material.opacity = smoothstep(-19.2, -16.2, pose.z);
    coupleHaloMat.opacity = 0.68 * coupleMesh.material.opacity;

    // Distance-Driven Ethereal Cloud Auto-Reveal / Auto-Fade
    for (const node of cloudFadeNodes) {
      const dist = camera.position.distanceTo(node.pos);
      let op = 1 - smoothstep(node.fadeFull, node.fadeStart, dist);
      if (node.timeFn) op *= node.timeFn(simTime);
      node.mat.opacity = Math.max(0, Math.min(1, op));
      node.mesh.visible = node.mat.opacity > 0.015;
    }

    // Smooth D-Day '14' pulse refresh while looking at Calendar
    if (simTime >= 32.5 && simTime <= 39.2 && (nowMs - lastDdayRedrawMs > 90)) {
      lastDdayRedrawMs = nowMs;
      calendarMirrorCue.redraw();
    }

    const inMoment2 = pose.z < -15.4;
    stageWrap.classList.toggle('mode-dark', inMoment2);

    // Subtle Living Motion on Botanicals & Pendant Lamps
    m1Ginkgo.rotation.z = Math.sin(wc * 0.95) * 0.03;
    m1OrchidL.rotation.z = Math.sin(wc * 0.65) * 0.012;
    m2LampsRed.rotation.z = Math.sin(wc * 0.6) * 0.015;
    m2LampGreen.rotation.z = Math.cos(wc * 0.55) * 0.018;

    m2Glows.forEach(g => {
      const f = 0.88 + 0.12 * Math.sin(wc * 5.4 + g.phase) + 0.06 * Math.cos(wc * 11.2 + g.phase);
      g.sp.scale.set(g.base * f, g.base * f, 1);
      g.sp.material.opacity = 0.42 * f;
    });

    const posAttr = mGeo.attributes.position;
    for (let i = 0; i < MOTE_COUNT; i++) {
      posAttr.array[i * 3 + 1] += Math.sin(wc * 0.75 + mPhase[i]) * 0.0014;
    }
    posAttr.needsUpdate = true;

    syncAudioVolume(simTime);

    const progressPct = Math.max(0, Math.min(100, ((simTime - 1.8) / (TOTAL_DURATION - 1.8)) * 100));
    threadFill.style.height = `${progressPct.toFixed(1)}%`;
    lblM1.classList.toggle('active', !inMoment2);
    lblM2.classList.toggle('active', inMoment2);

    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
})();
