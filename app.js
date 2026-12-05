(() => {
  'use strict';

  const TOTAL_DURATION = 71.0;
  const WEDDING_TARGET_MS = new Date('2027-08-14T15:00:00+07:00').getTime();
  const VISIT_KEY = 'dina_zulfan_visited_v1';
  const WISHES_KEY = 'dina_zulfan_wishes_v1';
  const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=OLA+SPACE+The+GreenLake+ClubHouse+Lidah+Kulon+Surabaya';

  // =========================================================================
  // 1. DOM REFERENCES, GUEST BADGE & REPEAT-VISITOR SKIP BUTTON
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

  let hasVisitedBefore = false;
  try {
    hasVisitedBefore = localStorage.getItem(VISIT_KEY) === '1';
  } catch (_) {}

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
  scene.background = new THREE.Color(0x160c05);
  // Fase 3: fog — dinding jauh meredup, stasiun dekat menonjol. Near 18: kartu
  // teks (jarak 6-15 dari kamera) tidak tersentuh; far 55: dinding belakang
  // (jarak 40-69 dari pintu masuk) larut ke latar. Warna = background.
  scene.fog = new THREE.Fog(0x160c05, 18, 55);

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
      alphaTest = transparent ? 0.015 : 0,
      rotY = 0,
      rotX = 0,
      side = THREE.FrontSide
    } = options;
    const mat = new THREE.MeshBasicMaterial({
      map: loadTex(src),
      transparent,
      depthWrite: !transparent,
      alphaTest,
      side
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.rotation.x = rotX;
    parent.add(mesh);
    return mesh;
  }

  // High-DPI 3D Canvas Text Plane Factory (100% locked in 3D space!)
  const dynamicCanvases = [];
  function makeTextPlane(parent, cw, ch, worldW, worldH, x, y, z, rotY, drawFn) {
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
    parent.add(mesh);

    const redraw = () => {
      ctx.clearRect(0, 0, cw, ch);
      drawFn(ctx, cw, ch);
      tex.needsUpdate = true;
    };
    redraw();
    dynamicCanvases.push(redraw);
    return { mesh, redraw, mat };
  }

  // Helper to wrap text cleanly inside a Canvas2D width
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

  // Warm ivory linen plaque card helper so serif/script ink stays crisp over rich drapery
  function drawParchmentCard(ctx, w, h, alpha = 0.93) {
    ctx.save();
    ctx.fillStyle = `rgba(245, 245, 220, ${alpha})`;
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(14, 14, w - 28, h - 28, 34);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(128, 0, 0, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(26, 26, w - 52, h - 52, 24);
    ctx.stroke();
    ctx.restore();
  }

  // Dark backing card so light serif/script ink stays crisp over dark velvet (Moment 2, Phase 1)
  function drawDarkCard(ctx, w, h, alpha = 0.80) {
    ctx.save();
    ctx.fillStyle = `rgba(24, 13, 5, ${alpha})`;
    ctx.strokeStyle = 'rgba(194, 162, 101, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, 30);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Warm lamp halo anchored just behind a text station (Phase 1).
  // A flat additive plane (not a sprite) so its shape can match the text panel.
  const textHalos = [];
  function addTextHalo(parent, w, h, x, y, z, opacity = 0.55) {
    const mat = new THREE.MeshBasicMaterial({
      map: glowTex, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    textHalos.push({ mat, baseOp: opacity, phase: textHalos.length * 1.7 });
    return mesh;
  }

  // Fase 3: contact shadow palsu — elips gelap transparan di lantai di bawah
  // objek, supaya kartu/cermin/meja yang mengambang terasa menapak di lantai.
  // (MeshBasicMaterial tidak punya bayangan; ini trik paling murah.)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256; shadowCanvas.height = 256;
  const sctx = shadowCanvas.getContext('2d');
  const sg = sctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  sg.addColorStop(0.0, 'rgba(0, 0, 0, 0.55)');
  sg.addColorStop(0.6, 'rgba(0, 0, 0, 0.28)');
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
    parent.add(mesh);
    return mesh;
  }

  // Fase 3: chandelier gantung 3D — batang dari atap + 2 tingkat lengan lilin
  // dengan api glow. Geometri asli (bukan foto), jadi ber-parallax saat kamera
  // bergerak; api memakai glowTex yang sama dengan lampu lain.
  const goldMat = new THREE.MeshBasicMaterial({ color: 0xC2A265 });
  const bronzeMat = new THREE.MeshBasicMaterial({ color: 0x4A3220 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xFFF6DC });
  function makeChandelier(parent, x, bodyY, z, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, bodyY, z);
    g.scale.setScalar(scale);
    const rodLen = 9.2 - bodyY - 0.8; // atap y=9.2 sampai puncak chandelier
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
    // Dua tingkat lengan: ring + lilin + api glow di sekelilingnya.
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
          map: glowTex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false
        }));
        flame.position.set(cx, tier.y + tier.stick + 0.12, cz);
        flame.scale.set(0.34, 0.34, 1);
        g.add(flame);
      }
    }
    parent.add(g);
    return g;
  }

  // =========================================================================
  // 3. MOMENT 1: LUSH IVORY, BEIGE, DARK OLIVE & MAROON DRAPERY SANCTUARY
  // =========================================================================
  const m1Group = new THREE.Group();
  scene.add(m1Group);

  // Real Open Arched Drapery Partition at z = -15.2 (meets ceiling seamlessly!)
  addPlane(m1Group, 'assets/m1_archway_wall.png', 25.0, 14.8, 0, 0.55, -15.2, {
    transparent: true,
    alphaTest: 0.02,
    side: THREE.DoubleSide
  });

  // Seamless Single-Span Ivory Drapery Side Walls (no mirror seam line!)
  addPlane(m1Group, 'assets/momen1_akad.jpg', 24.0, 11.8, -6.9, 1.8, -4.5, { transparent: false, rotY: Math.PI / 2 });
  addPlane(m1Group, 'assets/momen1_akad.jpg', 24.0, 11.8, 6.9, 1.8, -4.5, { transparent: false, rotY: -Math.PI / 2 });
  // Ceilings & Real Photographic Travertine / Walnut Timber Floors (repeat smoothly!)
  addPlane(m1Group, 'assets/m1_ivory_canopy.jpg', 15.0, 22.8, 0, 7.2, -4.5, { transparent: false, rotX: Math.PI / 2 });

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

  // Asymmetric Drapery & Botanical Depth (placed strictly at corridor wings so center vista stays open!)
  addPlane(m1Group, 'assets/olive_drape.png', 3.8, 8.2, -5.7, 0.4, -6.4, { rotY: 0.34 });
  addPlane(m1Group, 'assets/olive_drape.png', 3.8, 8.2, 5.7, 0.4, -7.0, { rotY: -0.34 });
  addPlane(m1Group, 'assets/floral_maroon_sage.png', 2.8, 3.7, -5.1, -1.9, -6.5, { rotY: 0.28 });
  addPlane(m1Group, 'assets/floral_maroon_sage.png', 2.8, 3.7, 5.9, -2.0, -11.0, { rotY: -0.30 });
  addPlane(m1Group, 'assets/florals_bottom_left.png', 2.4, 3.7, -2.9, -2.1, -1.8);
  addPlane(m1Group, 'assets/florals_top_right.png', 2.6, 3.5, 2.8, 2.7, -2.0);

  // Fase 3: contact shadow di bawah stele & kartu nama (lantai M1 y=-3.8).
  addContactShadow(m1Group, 4.45, -11.3, 1.5, 0.9, -3.79);
  addContactShadow(m1Group, -1.85, -3.2, 1.3, 0.8, -3.79);
  addContactShadow(m1Group, 1.85, -3.3, 1.3, 0.8, -3.79);
  addContactShadow(m1Group, -3.88, -6.8, 1.6, 0.9, -3.79);

  // Asymmetric Left Sanctuary Mirror (hanging mid-corridor so center arch remains visible on arrival!)
  addPlane(m1Group, 'assets/mirror_sage_oval.png', 3.75, 5.48, -3.9, 0.95, -7.1, { rotY: 0.28 });
  makeTextPlane(m1Group, 1280, 1720, 2.55, 3.43, -3.88, 0.88, -7.02, 0.28, (ctx, w, h) => {
    // Backing krem opak: teks cermin butuh latar rata, bukan motif kaca sage
    drawParchmentCard(ctx, w, h, 0.94);
    ctx.textAlign = 'center';
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0A0500';
    ctx.font = '700 56px "Cormorant Garamond", serif';
    ctx.fillText('FIRMAN ALLAH SWT', w / 2, 230);

    ctx.font = '700 78px "Amiri", serif';
    ctx.fillStyle = '#0A0500';
    ctx.fillText('وَمِنْ اٰيٰتِهٖٓ اَنْ خَلَقَ لَكُمْ مِّنْ اَنْفُسِكُمْ', w / 2, 410);
    ctx.fillText('اَزْوَاجًا لِّتَسْكُنُوْٓا اِلَيْهَا وَجَعَلَ بَيْنَكُمْ', w / 2, 520);
    ctx.fillText('مَّوَدَّةً وَّرَحْمَةً', w / 2, 630);

    ctx.fillStyle = '#0A0500';
    ctx.font = 'italic 600 60px "Cormorant Garamond", serif';
    const nextY = drawWrapped(
      ctx,
      '“Dan di antara tanda-tanda kebesaran-Nya ialah Dia menciptakan pasangan-pasangan untukmu agar kamu cenderung dan merasa tenteram kepadanya, serta menjadikan di antaramu rasa kasih dan sayang.”',
      w / 2, 800, w * 0.76, 80
    );

    ctx.fillStyle = '#4A0000';
    ctx.font = '700 56px "Cormorant Garamond", serif';
    ctx.fillText('QS. AR-RUM : 21', w / 2, nextY + 56);
  });

  // Moment 1 Opening Title Mesh (compact fits cleanly inside mobile 9:16 margins!)
  const m1OpeningCue = makeTextPlane(m1Group, 1360, 740, 1.65, 0.89, 0.0, 1.05, -2.6, 0, (ctx, w, h) => {
    drawParchmentCard(ctx, w, h, 0.90);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 248, 230, 0.9)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#5E0000';
    ctx.font = '700 52px "Cormorant Garamond", serif';
    ctx.fillText('M O M E N  I  ·  A K A D  N I K A H', w / 2, 165);

    ctx.fillStyle = '#160B00';
    ctx.font = '400 155px "Alex Brush", cursive';
    ctx.fillText('Dina & Zulfan', w / 2, 385);

    ctx.fillStyle = '#3D4D1E';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('S A B T U ,  1 4  A G U S T U S  2 0 2 7', w / 2, 535);
  });

  // Staggered Ornate Portraits of Dina & Zulfan + High-Contrast Ivory Parchment Calligraphic Tablets
  addPlane(m1Group, 'assets/dina_framed.png', 2.25, 2.69, -1.85, 0.85, -10.4, { rotY: 0.12 });
  addPlane(m1Group, 'assets/yofi_framed.png', 2.25, 2.69, 1.85, 0.25, -10.4, { rotY: -0.12 });
  const m1Ginkgo = addPlane(m1Group, 'assets/ginkgo.png', 1.15, 2.04, -3.35, -0.35, -10.6, { rotY: 0.10 });

  makeTextPlane(m1Group, 1280, 680, 2.95, 1.57, -1.85, -1.45, -10.35, 0.12, (ctx, w, h) => {
    drawParchmentCard(ctx, w, h, 0.94);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 248, 230, 0.9)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#5E0000';
    ctx.font = '400 132px "Alex Brush", cursive';
    ctx.fillText('Dina', w / 2, 340);

    ctx.fillStyle = '#160B00';
    ctx.font = '700 56px "Cormorant Garamond", serif';
    ctx.fillText('FITRIA SURYA MADINA NASUTION', w / 2, 440);

    ctx.fillStyle = '#20160E';
    ctx.font = '600 54px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Putri Kedua dari Bapak Yahya Ansari Nasution & Ibu Kartika Maya Dewi', w / 2, 525, w * 0.76, 68);
  });

  makeTextPlane(m1Group, 1280, 680, 2.95, 1.57, 1.85, -2.05, -10.35, -0.12, (ctx, w, h) => {
    drawParchmentCard(ctx, w, h, 0.94);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 248, 230, 0.9)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#5E0000';
    ctx.font = '400 132px "Alex Brush", cursive';
    ctx.fillText('Zulfan', w / 2, 340);

    ctx.fillStyle = '#160B00';
    ctx.font = '700 56px "Cormorant Garamond", serif';
    ctx.fillText('MUHAMMAD ZULFAN FARISY', w / 2, 440);

    ctx.fillStyle = '#20160E';
    ctx.font = '600 54px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Putra Ketiga dari Bapak ... & Ibu ...', w / 2, 525, w * 0.76, 68);
  });

  // Unobstructed Right Wing: Fluted Limestone Akad Stele + Large Bold Text Physically Mounted on the Stone
  addPlane(m1Group, 'assets/m1_akad_pedestal.png', 4.30, 7.70, 4.45, -0.55, -11.5, { rotY: -0.32 });
  makeTextPlane(m1Group, 1024, 1400, 1.90, 2.60, 4.38, 0.45, -11.35, -0.32, (ctx, w, h) => {
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 248, 230, 0.9)';
    ctx.shadowBlur = 16;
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
  // 4. MOMENT 2: DARK ELEGANCE DRAPERY HALL & PREWED MIRROR GALLERY
  // =========================================================================
  const m2Group = new THREE.Group();
  scene.add(m2Group);

  // Parted Velvet Portal Curtains framing the far side of the open archway (z = -16.4)
  addPlane(m2Group, 'assets/m2_portal_curtains.png', 18.0, 10.12, 0, -0.1, -16.4, { side: THREE.DoubleSide });

  // Seamless Enclosing Moment 2 Velvet Drapery Hall (z = -15.2 down to -55.0)
  addPlane(m2Group, 'assets/m2_velvet_hall_wide.jpg', 44.0, 24.8, 0, 2.2, -55.0, { transparent: false });
  // Fase 3: atap M2 dibangun ulang. Foto canopy lama (chandelier tercetak datar
  // di atap) diganti (a) langit-langit kain gelap polos WARNA FLAT (bukan
  // tekstur velvet — teksturnya sendiri bergambar lipatan, lihat fix-up),
  // (b) 3 chandelier gantung 3D yang nyata, (c) strip cove emas di sambungan
  // atap-dinding. Foto canopy lama tidak lagi dipakai di scene.
  // Fix-up Fase 3: atap polos WARNA FLAT, bukan tekstur — olive_velvet_wall.jpg
  // itu sendiri bergambar lipatan + medallion, jadi atap tetap terbaca drapery.
  // Warna 0x4a4430 = rata-rata tekstur x tint lama, sedikit diangkat supaya
  // bidang flat tidak terbaca hitam pekat di bawah fog.
  const m2Ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(30.0, 41.0),
    new THREE.MeshBasicMaterial({ color: 0x4a4430 })
  );
  m2Ceil.rotation.x = Math.PI / 2;
  m2Ceil.position.set(0, 9.2, -35.0);
  m2Group.add(m2Ceil);
  // Chandelier gantung di atas lorong — badan y~5 supaya terbaca di frame
  // lebar (judul, Doa, pull-out); kamera tidak pernah naik di atas y=2.55.
  // (Panggilan makeChandelier ada di seksi 6, setelah glowTex dibuat.)
  // Cove emas tipis di sambungan atap-dinding (kiri, kanan, belakang, depan).
  const coveMat = new THREE.MeshBasicMaterial({ color: 0xD9BC7A });
  function addCove(w, x, y, z, rotY) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.18), coveMat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m2Group.add(m);
    return m;
  }
  addCove(41.0, -10.3, 8.9, -35.0, Math.PI / 2);
  addCove(41.0, 10.3, 8.9, -35.0, -Math.PI / 2);
  addCove(20.6, 0, 8.9, -54.8, 0);
  addCove(20.6, 0, 8.9, -15.4, Math.PI);
  // Fase 3: contact shadow di bawah cermin kalender, galeri, meja & plaque
  // (lantai M2 y=-3.81 -> shadow y=-3.80).
  addContactShadow(m2Group, 0.0, -23.5, 1.8, 0.9, -3.80);
  addContactShadow(m2Group, -5.6, -32.0, 1.6, 0.9, -3.80);
  addContactShadow(m2Group, 5.6, -33.6, 1.6, 0.9, -3.80);
  addContactShadow(m2Group, -5.6, -38.8, 1.6, 0.9, -3.80);
  addContactShadow(m2Group, 5.6, -40.2, 1.6, 0.9, -3.80);
  addContactShadow(m2Group, 7.1, -47.6, 2.2, 1.1, -3.80);
  addContactShadow(m2Group, -4.38, -47.2, 1.5, 0.9, -3.80);
  addContactShadow(m2Group, 0.0, -47.2, 1.8, 0.9, -3.80);
  addPlane(m2Group, 'assets/olive_velvet_wall.jpg', 43.0, 17.5, -10.4, 2.5, -34.8, { transparent: false, rotY: Math.PI / 2 });
  addPlane(m2Group, 'assets/drapery_hall_ref.jpg', 43.0, 17.5, 10.4, 2.5, -34.8, { transparent: false, rotY: -Math.PI / 2 });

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

  // Station 1: Central Vintage Mirror — Save The Date & Live Countdown + Aug 2027 Calendar (14 Highlighted)
  addPlane(m2Group, 'assets/monogram_zd_gold.png', 1.42, 1.35, 0.0, 2.65, -23.75);
  addPlane(m2Group, 'assets/mirror_vintage.png', 3.65, 4.36, 0.0, 0.0, -23.8);
  const calGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(2.40, 3.08),
    new THREE.MeshBasicMaterial({ color: 0x22130b })
  );
  calGlass.position.set(0.0, 0.0, -23.82);
  m2Group.add(calGlass);

  const calendarMirrorCue = makeTextPlane(m2Group, 1024, 1320, 2.36, 3.04, 0.0, 0.0, -23.76, 0, (ctx, w, h) => {
    // Backing gelap opak di dalam kanvas: latar teks jadi rata dan pekat
    drawDarkCard(ctx, w, h, 0.92);
    ctx.textAlign = 'center';
    // Halo terang menebalkan glif tipis di atas latar gelap
    ctx.shadowColor = 'rgba(255, 246, 220, 0.85)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#EAD9A0';
    ctx.font = '700 46px "Cormorant Garamond", serif';
    ctx.fillText('S A V E  T H E  D A T E', w / 2, 105);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '400 128px "Alex Brush", cursive';
    ctx.fillText('August 2027', w / 2, 230);

    // Calendar grid for August 2027 (Aug 1 = Sunday; Aug 14 = Saturday!)
    const cols = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const gx = 90, gw = w - 180, cellW = gw / 7;
    ctx.font = '700 46px "Cormorant Garamond", serif';
    ctx.fillStyle = '#EAD9A0';
    cols.forEach((d, idx) => ctx.fillText(d, gx + cellW * (idx + 0.5), 320));

    ctx.strokeStyle = 'rgba(234,217,160,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(gx, 345); ctx.lineTo(w - gx, 345); ctx.stroke();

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
          ctx.fillStyle = '#800000';
          ctx.beginPath(); ctx.arc(cx, cy - 12, 38, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#C2A265';
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 56px "Cormorant Garamond", serif';
          ctx.fillText('14', cx, cy + 4);
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 52px "Cormorant Garamond", serif';
          ctx.fillText(String(num), cx, cy + 2);
        }
      });
    });

    // Live Countdown inside bottom half of mirror!
    const diff = Math.max(0, WEDDING_TARGET_MS - Date.now());
    const vals = [
      { n: Math.floor(diff / 86400000), l: 'HARI' },
      { n: Math.floor((diff % 86400000) / 3600000), l: 'JAM' },
      { n: Math.floor((diff % 3600000) / 60000), l: 'MENIT' },
      { n: Math.floor((diff % 60000) / 1000), l: 'DETIK' }
    ];
    ctx.strokeStyle = 'rgba(234,217,160,0.6)';
    ctx.beginPath(); ctx.moveTo(gx, 890); ctx.lineTo(w - gx, 890); ctx.stroke();

    vals.forEach((v, idx) => {
      const vx = gx + (gw / 4) * (idx + 0.5);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 84px "Cormorant Garamond", serif';
      ctx.fillText(String(v.n).padStart(2, '0'), vx, 995);
      ctx.fillStyle = '#EAD9A0';
      ctx.font = '700 38px "Cormorant Garamond", serif';
      ctx.fillText(v.l, vx, 1045);
    });

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 44px "Cormorant Garamond", serif';
    ctx.fillText('SABTU, 14 AGUSTUS 2027 · SURABAYA', w / 2, 1175);
  });

  // Station 2: Galeri Foto Prewed di Dalam 4 Cermin Antik ("Our Moments") — Spaced Gallery
  addPlane(m2Group, 'assets/prewed_mirror_1.png', 2.85, 3.41, -5.6, 0.25, -32.2, { rotY: 0.34 });
  addPlane(m2Group, 'assets/prewed_mirror_2.png', 2.85, 3.41, 5.6, -0.20, -33.8, { rotY: -0.34 });
  addPlane(m2Group, 'assets/prewed_mirror_3.png', 2.85, 3.41, -5.6, 0.25, -39.0, { rotY: 0.34 });
  addPlane(m2Group, 'assets/prewed_mirror_4.png', 2.85, 3.41, 5.6, -0.20, -40.4, { rotY: -0.34 });

  // Florist & Drapery Props flanking the Mirror Gallery
  addPlane(m2Group, 'assets/floral_maroon_sage.png', 3.0, 4.0, -7.8, -1.7, -30.5, { rotY: 0.35 });
  addPlane(m2Group, 'assets/floral_pedestal.png', 2.8, 5.0, 7.8, -1.6, -37.2, { rotY: -0.32 });

  makeTextPlane(m2Group, 1280, 420, 4.2, 1.38, 0.0, 2.85, -35.5, 0, (ctx, w, h) => {
    drawDarkCard(ctx, w, h, 0.85);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(15, 8, 3, 0.95)';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#D9BC7A';
    ctx.font = '700 52px "Cormorant Garamond", serif';
    ctx.fillText('P H O T O  G A L L E R Y', w / 2, 110);
    ctx.fillStyle = '#F5F5DC';
    ctx.font = '400 165px "Alex Brush", cursive';
    ctx.fillText('Our Moments', w / 2, 275);
  });

  // Station 3 (Right Wing): Satin Table, Red Poppy Lamps, Resepsi & Clickable 3D Maps Mesh (Past All Mirrors!)
  addPlane(m2Group, 'assets/satin_table_alt.png', 4.4, 5.86, 7.1, -1.7, -48.0, { rotY: -0.22 });
  addPlane(m2Group, 'assets/m2_table_florals.png', 3.3, 5.9, 2.1, -1.9, -47.8, { rotY: 0.14 });
  // Fix-up Fase 3: lampu merah digeser jauh ke kanan + naik (6.6,3.9 -> 7.9,4.2).
  // Fix 61d6122 cuma ngasih celah tipis: di live (font Cormorant asli, lebih
  // lebar dari fallback di QA) huruf "I" terakhir RESEPSI masih ketutup shade,
  // apalagi dari sudut approach (parallax: lampu 0.7 di depan kartu). Tepi kiri
  // shade kini di x=6.8, ~0.5 clear dari ujung kanan kartu (~6.3).
  const m2LampsRed = addPlane(m2Group, 'assets/lamps-red.png', 2.2, 2.88, 7.9, 4.2, -46.8, { rotY: -0.18 });

  makeTextPlane(m2Group, 1280, 1150, 3.55, 3.18, 4.4, 1.05, -47.5, -0.18, (ctx, w, h) => {
    drawDarkCard(ctx, w, h, 0.80);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(15, 8, 3, 0.96)';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#D9BC7A';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('D A R K  E L E G A N C E  ·  R E S E P S I', w / 2, 190);

    ctx.fillStyle = '#F5F5DC';
    ctx.font = '400 170px "Alex Brush", cursive';
    ctx.fillText('Resepsi', w / 2, 360);

    ctx.fillStyle = '#D9BC7A';
    ctx.font = '700 64px "Cormorant Garamond", serif';
    ctx.fillText('Sabtu, 14 Agustus 2027 · 16.30–18.30 WIB', w / 2, 490);

    ctx.fillStyle = '#F5F5DC';
    ctx.font = '700 62px "Cormorant Garamond", serif';
    ctx.fillText('O L A  S P A C E', w / 2, 610);

    ctx.fillStyle = '#F3EDE0';
    ctx.font = '500 54px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'The GreenLake ClubHouse, Jl. Citra Utama Lidah Kulon 1, Blok C-6, Surabaya 60213', w / 2, 685, w * 0.76, 70);
  });

  // Dedicated Raycastable 3D Button for Google Maps!
  const btnMaps3D = makeTextPlane(m2Group, 760, 190, 2.55, 0.64, 4.4, -1.25, -47.2, -0.18, (ctx, w, h) => {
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
    ctx.font = '700 52px "Cormorant Garamond", serif';
    ctx.fillText('📍  LIHAT LOKASI', w / 2, h / 2 + 2);
  });

  // Station 4 (Left Wing): Vintage Silver Plaque (Tanda Kasih) + Green Lamp + Clickable 3D Copy Mesh
  addPlane(m2Group, 'assets/mandiri_plaque.png', 3.45, 5.73, -4.45, -0.05, -47.6, { rotY: 0.18 });
  const m2LampGreen = addPlane(m2Group, 'assets/lamp-green.png', 1.85, 2.55, -6.5, 2.95, -46.8, { rotY: 0.18 });

  makeTextPlane(m2Group, 1024, 1300, 2.50, 3.17, -4.38, 0.30, -47.45, 0.18, (ctx, w, h) => {
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255, 248, 230, 0.9)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#5E0000';
    ctx.font = '700 54px "Cormorant Garamond", serif';
    ctx.fillText('T A N D A  K A S I H', w / 2, 290);

    // Fase 4: body italic digelapin + ditebelin — di live sempat samar kena kilau plakat
    ctx.shadowColor = 'rgba(10, 5, 0, 0.9)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#0A0500';
    ctx.font = '600 italic 54px "Cormorant Garamond", serif';
    drawWrapped(ctx, 'Doa restu Anda adalah karunia berarti. Tanda kasih cashless melalui:', w / 2, 385, w * 0.76, 66);
    ctx.shadowColor = 'rgba(255, 248, 230, 0.9)';
    ctx.shadowBlur = 16;

    ctx.fillStyle = '#1b3e7e';
    ctx.font = '700 56px "Cormorant Garamond", serif';
    ctx.fillText('BANK MANDIRI', w / 2, 655);

    ctx.fillStyle = '#160B00';
    ctx.font = '700 88px "Cormorant Garamond", serif';
    ctx.fillText('1410019016658', w / 2, 775);

    ctx.font = '700 46px "Cormorant Garamond", serif';
    ctx.fillText('FITRIA SURYA MADINA NASUTION', w / 2, 860);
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
    ctx.font = '700 50px "Cormorant Garamond", serif';
    ctx.fillText(copyBtnLabel, w / 2, h / 2 + 2);
  });

  // Station 5: Upper Velvet Chandelier Canopy — Doa & Harapan
  makeTextPlane(m2Group, 1400, 1100, 3.85, 3.02, 0.0, 3.20, -47.4, 0, (ctx, w, h) => {
    // Fase 4: backing digelapin 0.80 -> 0.88 + body ditebelin — di live sempat samar
    drawDarkCard(ctx, w, h, 0.88);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(15, 8, 3, 0.96)';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#D9BC7A';
    ctx.font = '700 56px "Cormorant Garamond", serif';
    ctx.fillText('D O A  &  H A R A P A N', w / 2, 160);

    ctx.fillStyle = '#F5F5DC';
    ctx.font = '600 italic 64px "Cormorant Garamond", serif';
    const ny = drawWrapped(
      ctx,
      'Merupakan sebuah kehormatan besar bagi kami untuk merayakan hari istimewa ini bersama orang-orang terkasih. Atas kehadiran serta doa restu yang tulus, kami menghaturkan terima kasih yang sebesar-besarnya.',
      w / 2, 290, w * 0.76, 88
    );

    ctx.fillStyle = '#D9BC7A';
    ctx.font = '400 146px "Alex Brush", cursive';
    ctx.fillText('Dina & Zulfan', w / 2, ny + 125);
  });

  // =========================================================================
  // 5. THRESHOLD: WALNUT DOUBLE DOORS & SWINGING BRASS BELL
  // =========================================================================
  const DOOR_SCALE = 8.88 / 1376;
  const doorFrame = addPlane(scene, 'assets/door_frame.png', 4.96, 8.88, 0, 0, 6.00);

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
  // 6. CANDLELIGHT / LAMP GLOW SPRITES & FLOATING MOTES
  // =========================================================================
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64; glowCanvas.height = 64;
  const gctx = glowCanvas.getContext('2d');
  const gg = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gg.addColorStop(0.0, 'rgba(255, 248, 214, 1)');
  gg.addColorStop(0.35, 'rgba(255, 198, 118, 0.52)');
  gg.addColorStop(1.0, 'rgba(255, 170, 82, 0)');
  gctx.fillStyle = gg; gctx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(glowCanvas);

  const m2GlowDefs = [
    [2.5, -0.8, -47.6, 1.4], [5.8, -0.9, -46.8, 1.3],
    [5.2, 3.0, -46.5, 1.8], [5.9, 2.2, -46.5, 1.8], [-6.2, 2.4, -46.4, 1.6],
    [0.0, 4.5, -34.0, 4.5]
  ];
  // Phase 1: warm lamp halos just behind each Moment 2 text station, so the
  // light text sits on light instead of on busy dark velvet. Sized a little
  // larger than their text panel so a soft rim shows around the dark card.
  // (z is just behind the text plane, in front of the wall behind it.)
  addTextHalo(m2Group, 5.6, 2.6, 0.0, 2.85, -35.65, 0.50);   // Our Moments
  addTextHalo(m2Group, 4.8, 4.2, 4.4, 1.05, -47.65, 0.55);   // Resepsi
  addTextHalo(m2Group, 3.6, 4.2, -4.38, 0.30, -47.52, 0.35); // Tanda Kasih (light plaque: gentler)
  addTextHalo(m2Group, 5.2, 4.2, 0.0, 3.20, -47.55, 0.55);   // Doa & Harapan

  // Fase 3: 3 chandelier gantung 3D di atas lorong M2 (di sini karena
  // makeChandelier memakai glowTex yang baru dibuat di atas).
  makeChandelier(m2Group, 0.0, 5.0, -28.0, 1.0);
  makeChandelier(m2Group, -4.5, 4.8, -36.0, 0.9);
  makeChandelier(m2Group, 4.5, 5.0, -44.0, 1.0);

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
    mPos[i * 3 + 2] = -42.0 + Math.random() * 50.0;
    mPhase[i] = Math.random() * Math.PI * 2;
  }
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const motes = new THREE.Points(mGeo, new THREE.PointsMaterial({
    size: 0.14, map: glowTex, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  scene.add(motes);

  // =========================================================================
  // 7. 71-SECOND 3D CINEMATIC SPLINE (THROUGH REAL ARCHWAY INTO MIRRORS)
  // =========================================================================
  const KEYFRAMES = [
    // Doors open & fly cleanly into Moment 1 Ivory/Olive Drapery Sanctuary
    { t: 0.0,  x: 0.0,   y: 0.0,   z: 14.2,  lx: 0.0,   ly: 0.0,   lz: -10.0, door: 0.0 },
    { t: 2.0,  x: 0.0,   y: 0.0,   z: 8.8,   lx: 0.0,   ly: 0.3,   lz: -12.0, door: 1.0 },
    { t: 4.5,  x: 0.0,   y: 0.65,  z: 3.4,   lx: 0.0,   ly: 0.90,  lz: -12.0, door: 1.0 },
    // QS mirror: head-on + closer (jarak 7.7 -> 5.2, teks ~13 -> ~17px di HP)
    { t: 7.5,  x: -2.12, y: 0.88,  z: -0.90, lx: -3.88, ly: 0.88,  lz: -7.02, door: 1.0 },
    { t: 10.2, x: -2.12, y: 0.88,  z: -0.90, lx: -3.88, ly: 0.88,  lz: -7.02, door: 1.0 },
    // Zoom-in to Dina (Left)
    { t: 12.6, x: -1.65, y: 0.0,   z: -3.3,  lx: -1.85, ly: -0.25, lz: -10.4, door: 1.0 },
    { t: 14.8, x: -1.65, y: -0.05, z: -3.4,  lx: -1.85, ly: -0.30, lz: -10.4, door: 1.0 },
    // Pan across to Zulfan (Right)
    { t: 16.8, x: 1.65,  y: -0.55, z: -3.3,  lx: 1.85,  ly: -0.80, lz: -10.4, door: 1.0 },
    { t: 19.0, x: 1.65,  y: -0.60, z: -3.4,  lx: 1.85,  ly: -0.85, lz: -10.4, door: 1.0 },
    // Pull-back Asymmetric Couple Framing (lookAt diangkat: lantai lebih sedikit)
    { t: 21.0, x: 0.0,   y: 0.10,  z: 1.8,   lx: 0.0,   ly: 0.20,  lz: -10.4, door: 1.0 },
    // Stele: head-on + closer (jarak 7.1 -> 5.6, teks venue ~10 -> ~14px di HP)
    { t: 23.6, x: 2.62,  y: 0.45,  z: -6.04, lx: 4.38,  ly: 0.45,  lz: -11.35, door: 1.0 },
    { t: 26.2, x: 2.62,  y: 0.45,  z: -6.04, lx: 4.38,  ly: 0.45,  lz: -11.35, door: 1.0 },
    // Center & Fly Straight Through Real Open Arched Portal (z = -15.2) into Moment 2!
    { t: 28.4, x: 0.0,   y: 0.15,  z: -7.8,  lx: 0.0,   ly: 0.50,  lz: -23.8, door: 1.0 },
    { t: 30.2, x: 0.0,   y: 0.10,  z: -12.0, lx: 0.0,   ly: 0.50,  lz: -23.8, door: 1.0 },
    // Moment 2 Station 1: Calendar closer (jarak 7.8 -> 5.2, tanggal ~13 -> ~19px di HP)
    { t: 34.4, x: 0.0,   y: 0.10,  z: -17.9, lx: 0.0,   ly: 0.10,  lz: -23.8, door: 1.0 },
    { t: 36.2, x: 0.0,   y: 0.10,  z: -17.9, lx: 0.0,   ly: 0.10,  lz: -23.8, door: 1.0 },
    // Go AROUND the calendar mirror (kiri, x=-2.6 melewati tepi kirinya -1.825) — dulu TEMBUS di t37.4
    { t: 37.6, x: -2.6,  y: 0.25,  z: -22.5, lx: -5.6,  ly: 0.25,  lz: -32.2, door: 1.0 },
    { t: 38.8, x: -2.6,  y: 0.25,  z: -25.0, lx: 0.0,   ly: 2.85,  lz: -35.5, door: 1.0 },
    // Our Moments title focus FIRST, sebelum galeri prewed
    { t: 40.4, x: 0.0,   y: 1.60,  z: -25.1, lx: 0.0,   ly: 2.85,  lz: -35.5, door: 1.0 },
    { t: 42.4, x: 0.0,   y: 1.60,  z: -25.3, lx: 0.0,   ly: 2.85,  lz: -35.5, door: 1.0 },
    // Station 2: Prewed Mirror Gallery (1..4) — tiap cermin: datang + tahan 1.2 detik
    { t: 44.0, x: -1.4,  y: 0.25,  z: -28.5, lx: -5.6,  ly: 0.70,  lz: -32.2, door: 1.0 },
    { t: 45.2, x: -1.4,  y: 0.25,  z: -28.5, lx: -5.6,  ly: 0.70,  lz: -32.2, door: 1.0 },
    { t: 46.4, x: 1.4,   y: -0.20, z: -29.8, lx: 5.6,   ly: 0.25,  lz: -33.8, door: 1.0 },
    { t: 47.6, x: 1.4,   y: -0.20, z: -29.8, lx: 5.6,   ly: 0.25,  lz: -33.8, door: 1.0 },
    { t: 48.8, x: -1.4,  y: 0.25,  z: -32.0, lx: -5.6,  ly: 0.70,  lz: -39.0, door: 1.0 },
    { t: 50.0, x: -1.4,  y: 0.25,  z: -32.0, lx: -5.6,  ly: 0.70,  lz: -39.0, door: 1.0 },
    { t: 51.2, x: 1.4,   y: -0.20, z: -33.5, lx: 5.6,   ly: 0.25,  lz: -40.4, door: 1.0 },
    { t: 52.4, x: 1.4,   y: -0.20, z: -33.5, lx: 5.6,   ly: 0.25,  lz: -40.4, door: 1.0 },
    // Station 3 (Right Wing): Resepsi head-on + lebih tinggi (dulu miring, kiri kepotong 40%)
    { t: 54.0, x: 2.81,  y: 1.05,  z: -38.76,lx: 4.4,   ly: 1.05,  lz: -47.5, door: 1.0 },
    { t: 56.8, x: 2.81,  y: 1.05,  z: -38.76,lx: 4.4,   ly: 1.05,  lz: -47.5, door: 1.0 },
    // Station 4 (Left Wing): Tanda Kasih head-on + closer (jarak 8.4 -> 6.5, body ~12.5 -> ~16px)
    { t: 59.4, x: -3.22, y: 0.30,  z: -41.05,lx: -4.38, ly: 0.30,  lz: -47.45,door: 1.0 },
    { t: 62.2, x: -3.22, y: 0.30,  z: -41.05,lx: -4.38, ly: 0.30,  lz: -47.45,door: 1.0 },
    // Station 5: Rise to Doa in two steps (heading tidak lagi terpotong di atas)
    { t: 63.2, x: 0.0,   y: 1.00,  z: -39.8, lx: 0.0,   ly: 1.60,  lz: -47.4, door: 1.0 },
    { t: 65.0, x: 0.0,   y: 2.35,  z: -37.9, lx: 0.0,   ly: 3.00,  lz: -47.4, door: 1.0 },
    { t: 67.0, x: 0.0,   y: 2.40,  z: -37.8, lx: 0.0,   ly: 3.05,  lz: -47.4, door: 1.0 },
    // Grand Pull-Out: swing LEFT around the calendar mirror (dulu TEMBUS lagi di t63.1)
    { t: 68.0, x: -2.8,  y: 1.00,  z: -25.0, lx: 0.0,   ly: 1.00,  lz: -35.0, door: 1.0 },
    { t: 69.0, x: 0.0,   y: 0.10,  z: -13.5, lx: 0.0,   ly: 0.50,  lz: -24.0, door: 1.0 },
    { t: 70.0, x: 0.0,   y: 0.02,  z: 7.4,   lx: 0.0,   ly: 0.20,  lz: -10.0, door: 1.0 },
    { t: 71.0, x: 0.0,   y: 0.0,   z: 14.2,  lx: 0.0,   ly: 0.0,   lz: -10.0, door: 0.0 }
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
    // Position rides the Catmull-Rom spline (smooth flight path), but the
    // lookAt is a plain eased lerp. Catmull-Rom on the lookAt OVERSHOOTS during
    // holds (measured: up to 1.4 world on the gallery mirrors, 0.5 on Resepsi),
    // so the subject visibly drifts and clips mid-hold even though the camera
    // is meant to be still. With a lerp the lookAt is exactly the keyframe
    // value for the whole hold, and eases monotonically between stations.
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
  // 9. AUDIO & STATE MACHINE + SKIP FOR REPEAT VISITORS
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
    return nasheedAudio;
  }

  function syncAudioVolume(t) {
    if (!nasheedAudio) return;
    if (muted) { nasheedAudio.volume = 0; return; }
    const fadeIn = smoothstep(0.9, 2.8, t);
    const fadeOut = 1 - smoothstep(TOTAL_DURATION - 3.2, TOTAL_DURATION - 0.2, t);
    nasheedAudio.volume = Math.max(0, Math.min(1, fadeIn * fadeOut * 0.8));
  }

  // 'IDLE' | 'BELL_RING' | 'PLAYING' | 'PAUSED' | 'ENDED'
  let appState = 'IDLE';
  let simTime = 0;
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
    syncAudioVolume(simTime);
  });

  // Wheel & Touch Gestures
  let touchStartY = null;
  let touchStartX = null;
  let touchMoved = false;

  stageWrap.addEventListener('wheel', e => {
    if (appState === 'IDLE' || appState === 'BELL_RING') return;
    if (e.target.closest('.wishes-list, .end-panel')) return;
    e.preventDefault();
    const clampedDelta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120);
    simTime = Math.max(2.0, Math.min(TOTAL_DURATION, simTime + clampedDelta * 0.008));
    if (simTime >= TOTAL_DURATION && appState !== 'ENDED') {
      finishTourToEndSheet();
    } else if (simTime < TOTAL_DURATION && appState === 'ENDED') {
      endSheet.classList.remove('visible');
      appState = 'PAUSED';
      ambientControls.classList.add('visible');
      updateSkipVisibility();
    }
  }, { passive: false });

  stageWrap.addEventListener('touchstart', e => {
    if (appState === 'IDLE' || appState === 'BELL_RING') return;
    if (e.target.closest('.wishes-list, .end-panel, input, textarea, select')) return;
    touchStartY = e.touches[0].clientY;
    touchStartX = e.touches[0].clientX;
    touchMoved = false;
  }, { passive: true });

  stageWrap.addEventListener('touchmove', e => {
    if (touchStartY === null) return;
    if (e.target.closest('.wishes-list, .end-panel, input, textarea, select')) return;
    const dy = touchStartY - e.touches[0].clientY;
    const dx = touchStartX - e.touches[0].clientX;
    if (Math.abs(dy) > 6 || Math.abs(dx) > 6) touchMoved = true;
    const delta = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
    simTime = Math.max(2.0, Math.min(TOTAL_DURATION, simTime + delta * 0.038));
    touchStartY = e.touches[0].clientY;
    touchStartX = e.touches[0].clientX;
    if (simTime >= TOTAL_DURATION && appState !== 'ENDED') {
      finishTourToEndSheet();
    } else if (simTime < TOTAL_DURATION && appState === 'ENDED') {
      endSheet.classList.remove('visible');
      appState = 'PAUSED';
      ambientControls.classList.add('visible');
      updateSkipVisibility();
    }
  }, { passive: true });

  stageWrap.addEventListener('touchend', () => {
    touchStartY = null;
    touchStartX = null;
  });

  // Tap Stage: First check 3D Raycaster buttons (Maps / Copy Rekening), else Toggle Play/Pause
  stageWrap.addEventListener('click', e => {
    if (appState !== 'PLAYING' && appState !== 'PAUSED') return;
    if (touchMoved) { touchMoved = false; return; }
    if (e.target.closest('button, a, input, textarea, select, form, #door-ui, #end-sheet')) return;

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
  // 10. RSVP & WISHES + LIVE 3D CALENDAR COUNTDOWN REFRESH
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

  function renderWishes() {
    const items = loadWishes();
    if (!items.length) {
      wishesList.innerHTML = `<div class="wish-item" style="opacity:0.7;">Jadilah yang pertama menuliskan doa restu untuk Dina &amp; Zulfan.</div>`;
      return;
    }
    wishesList.innerHTML = items.slice(0, 12).map(w => `
      <div class="wish-item">
        <div style="font-weight:700; color:#C2A265;">${escapeHtml(w.name)} · <span style="font-weight:400; font-size:10.5px; opacity:0.85;">${escapeHtml(w.status)}</span></div>
        <div style="margin-top:2px; color:rgba(245,245,220,0.9);">${escapeHtml(w.wish)}</div>
      </div>
    `).join('');
  }
  renderWishes();

  rsvpForm.addEventListener('submit', e => {
    e.preventDefault();
    const name = rsvpName.value.trim();
    const status = rsvpStatus.value;
    const wish = rsvpWish.value.trim();
    if (!name || !wish) return;
    const list = loadWishes();
    list.unshift({ name, status, wish, ts: Date.now() });
    try { localStorage.setItem(WISHES_KEY, JSON.stringify(list)); } catch (_) {}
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

  // Redraw all 3D typography textures once Google Fonts finish loading!
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      dynamicCanvases.forEach(fn => fn());
    });
  }
  setInterval(() => {
    if (m2Group.visible) calendarMirrorCue.redraw();
  }, 1000);

  // =========================================================================
  // 11. RENDER & ANIMATION LOOP
  // =========================================================================
  const bellProjVec = new THREE.Vector3();

  function animate(nowMs) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.14, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    const wc = nowMs * 0.001;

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

    // Swinging Brass Bell Physics
    let bellAngle = Math.sin(wc * 1.4) * 0.025;
    if (bellAnimAge > 0 && bellAnimAge < 3.8) {
      bellAnimAge += dt;
      bellAngle += Math.sin(bellAnimAge * 11.2) * Math.exp(-bellAnimAge * 1.05) * 0.46;
    }
    bellPivot.rotation.z = bellAngle;

    // 3D Camera Spline & Dynamic LookAt
    const pose = sampleCamera(simTime);
    camera.position.set(pose.x, pose.y, pose.z);
    camera.lookAt(pose.lx, pose.ly, pose.lz);

    // Double Door 3D Swing
    const swingAngle = pose.door * 1.50;
    pivotLeft.rotation.y = swingAngle;
    pivotRight.rotation.y = -swingAngle;

    // Threshold Doorway Fade as Camera Enters/Exits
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

    // Physical Room Visibility: Momen I visible while camera is in front of archway; Momen II always visible behind the open arch!
    m1Group.visible = pose.z > -16.6;
    m2Group.visible = true;
    m1OpeningCue.mat.opacity = smoothstep(2.0, 3.6, simTime) * (1 - smoothstep(4.2, 5.2, simTime));

    const inMoment2 = pose.z < -15.4;
    stageWrap.classList.toggle('mode-dark', inMoment2);

    // Subtle Living Motion on Botanicals & Pendant Lamps
    m1Ginkgo.rotation.z = Math.sin(wc * 0.95) * 0.03;
    m2LampsRed.rotation.z = Math.sin(wc * 0.6) * 0.016;
    m2LampGreen.rotation.z = Math.cos(wc * 0.55) * 0.02;

    m2Glows.forEach(g => {
      const f = 0.88 + 0.12 * Math.sin(wc * 5.4 + g.phase) + 0.06 * Math.cos(wc * 11.2 + g.phase);
      g.sp.scale.set(g.base * f, g.base * f, 1);
      g.sp.material.opacity = 0.42 * f;
    });

    // Text halos breathe very gently so reading stays calm
    textHalos.forEach(g => {
      g.mat.opacity = g.baseOp * (0.96 + 0.04 * Math.sin(wc * 2.2 + g.phase));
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
