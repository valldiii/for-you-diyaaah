(() => {
  "use strict";

  const canvas = document.getElementById("scene-canvas");
  const ctx = canvas.getContext("2d");
  const audio = document.getElementById("bg-music");
  const btnReplay = document.getElementById("btn-replay");
  const btnSound = document.getElementById("btn-sound");
  const iconSoundOn = document.getElementById("icon-sound-on");
  const iconSoundOff = document.getElementById("icon-sound-off");
  const soundLabel = document.getElementById("sound-label");
  const envelopePrompt = document.getElementById("envelope-prompt");
  const pauseBadge = document.getElementById("pause-badge");

  const MAIN_MESSAGE = "For You diyaah";
  const SUB_MESSAGE = "In every little moment, you make my world bloom.";

  const OPENING_DUR = 2.5;
  const ENV_OPEN_DUR = 2.0;
  const ROSE_DUR = 5.2;
  const MSG_DUR = 3.0;

  const SCENE = {
    OPENING: 0,
    ENVELOPE_IDLE: 1,
    ENVELOPE_OPENING: 2,
    ROSE_BLOOMING: 3,
    FINAL_MESSAGE: 4,
  };

  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
  const easeInOutCubic = (t) => {
    t = clamp(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  // Load 4 original user photos (relative paths for GitHub Pages)
  const photoPaths = [
    "assets/photos/photo_1.jpg",
    "assets/photos/photo_2.jpg",
    "assets/photos/photo_3.jpg",
    "assets/photos/photo_4.jpg",
  ];
  const photos = photoPaths.map((src) => {
    const img = new Image();
    img.src = src;
    return img;
  });

  // Exact Python-exported botanical rose layers (relative paths for GitHub Pages)
  const roseOuterImg = new Image();
  roseOuterImg.src = "assets/images/rose_outer.png";
  const roseMidImg = new Image();
  roseMidImg.src = "assets/images/rose_mid.png";
  const roseBudImg = new Image();
  roseBudImg.src = "assets/images/rose_bud.png";

  const titleSparkles = Array.from({ length: 14 }, (_, i) => ({
    xOff: ((i * 73) % 480) - 240,
    yOff: ((i * 37) % 120) - 60,
    phase: i * 0.9,
    speed: 1.8 + (i % 4) * 0.35,
    r: 1.6 + (i % 3) * 0.7,
  }));

  // Twinkling stars
  const stars = Array.from({ length: 130 }, (_, i) => {
    const s = Math.sin(i * 12.9898) * 43758.5453;
    const r1 = s - Math.floor(s);
    const s2 = Math.sin(i * 78.233) * 19341.123;
    const r2 = s2 - Math.floor(s2);
    return {
      x: r1,
      y: r2,
      speed: 0.004 + (i % 7) * 0.0018,
      radius: i % 5 === 0 ? 1.8 : 1.1,
      phase: i * 0.7,
    };
  });

  // Upward floating memory polaroids around the rose
  const floatingMemories = [
    { imgIdx: 0, xFrac: 0.14, y: 0.88, spd: 0.048, sway: 12, phase: 0.0, rot: -0.12 },
    { imgIdx: 1, xFrac: 0.86, y: 0.68, spd: 0.052, sway: 11, phase: 1.5, rot: 0.11 },
    { imgIdx: 2, xFrac: 0.20, y: 0.45, spd: 0.042, sway: 10, phase: 3.1, rot: 0.09 },
    { imgIdx: 3, xFrac: 0.80, y: 0.24, spd: 0.049, sway: 12, phase: 4.4, rot: -0.11 },
    { imgIdx: 1, xFrac: 0.13, y: 0.20, spd: 0.045, sway: 10, phase: 2.2, rot: 0.12 },
    { imgIdx: 0, xFrac: 0.86, y: 0.96, spd: 0.050, sway: 11, phase: 5.1, rot: -0.09 },
  ];

  // State
  let state = SCENE.OPENING;
  let elapsed = 0;
  let sceneTime = 0;
  let paused = false;
  let muted = false;
  let musicStarted = false;
  let envHovered = false;
  let hoverBlend = 0;
  let openProgress = 0;
  let mouseX = -999;
  let mouseY = -999;

  function uiScale() {
    return Math.min(vw / 1100, vh / 760);
  }

  function startMusicOnce() {
    if (musicStarted) return;
    musicStarted = true;
    audio.volume = muted ? 0 : 0.7;
    const p = audio.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {});
    }
  }

  function triggerEnvelopeOpen() {
    if (state !== SCENE.ENVELOPE_IDLE) return;
    state = SCENE.ENVELOPE_OPENING;
    sceneTime = 0;
    envelopePrompt.classList.add("hidden");
    startMusicOnce();
  }

  function replay() {
    state = SCENE.OPENING;
    sceneTime = 0;
    paused = false;
    openProgress = 0;
    musicStarted = false;
    audio.pause();
    audio.currentTime = 0;
    pauseBadge.classList.add("hidden");
    envelopePrompt.classList.add("hidden");
  }

  function toggleMute() {
    muted = !muted;
    audio.muted = muted;
    audio.volume = muted ? 0 : 0.7;
    iconSoundOn.classList.toggle("hidden", muted);
    iconSoundOff.classList.toggle("hidden", !muted);
    soundLabel.textContent = muted ? "Muted" : "Sound";
  }

  function togglePause() {
    paused = !paused;
    pauseBadge.classList.toggle("hidden", !paused);
    if (musicStarted) {
      if (paused) audio.pause();
      else audio.play().catch(() => {});
    }
  }

  function getEnvelopeRect() {
    const s = Math.max(0.56, Math.min(1.05, uiScale()));
    const w = 390 * s;
    const h = 250 * s;
    const floatY = Math.sin(elapsed * 1.6) * 8 * (1 - openProgress * 0.6);
    const scale = 1 + 0.025 * hoverBlend;
    const cw = w * scale;
    const ch = h * scale;
    const cx = vw * 0.5;
    const cy = vh * 0.52 + floatY;
    return { cx, cy, w: cw, h: ch, left: cx - cw / 2, top: cy - ch / 2, right: cx + cw / 2, bottom: cy + ch / 2 };
  }

  function drawPolaroid(img, cx, cy, maxH, angleRad, alpha) {
    if (!img.complete || img.naturalWidth === 0 || alpha <= 0.01) return;
    const ratio = img.naturalWidth / img.naturalHeight;
    let ph = maxH;
    let pw = ph * ratio;
    const maxW = maxH * 0.92;
    if (pw > maxW) {
      pw = maxW;
      ph = pw / ratio;
    }
    const padS = Math.max(5, maxH * 0.06);
    const padB = Math.max(13, maxH * 0.16);
    const cardW = pw + padS * 2;
    const cardH = ph + padS + padB;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);

    // Soft drop shadow
    ctx.shadowColor = "rgba(8, 2, 10, 0.55)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = "#faf4f0";
    ctx.beginPath();
    ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 5);
    ctx.fill();

    // Champagne hairline border
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(226, 192, 138, 0.78)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Untouched original photo
    ctx.drawImage(img, -pw / 2, -cardH / 2 + padS, pw, ph);
    ctx.restore();
  }

  function drawEnvelope(alpha) {
    if (alpha <= 0.01) return;
    const r = getEnvelopeRect();
    ctx.save();
    ctx.globalAlpha = alpha;

    // Warm hover glow
    const glowR = r.w * 0.75;
    const g = ctx.createRadialGradient(r.cx, r.cy, 10, r.cx, r.cy, glowR);
    const ga = 0.22 + 0.25 * hoverBlend;
    g.addColorStop(0, `rgba(235, 138, 156, ${ga})`);
    g.addColorStop(1, "rgba(235, 138, 156, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(r.cx, r.cy, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Drop shadow & maroon inner lining
    ctx.shadowColor = "rgba(6, 1, 8, 0.65)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = "#601024";
    ctx.beginPath();
    ctx.roundRect(r.left, r.top, r.w, r.h, 6);
    ctx.fill();
    ctx.shadowColor = "transparent";

    // Inner warm glow as flap opens
    if (openProgress > 0.05) {
      const ig = ctx.createRadialGradient(r.cx, r.top + r.h * 0.12, 4, r.cx, r.top + r.h * 0.12, r.w * 0.48);
      ig.addColorStop(0, `rgba(255, 200, 185, ${0.65 * easeOutCubic(openProgress)})`);
      ig.addColorStop(1, "rgba(255, 200, 185, 0)");
      ctx.fillStyle = ig;
      ctx.fillRect(r.left, r.top, r.w, r.h);
    }

    const flapAngle = easeInOutCubic(openProgress) * Math.PI;
    const tipY = r.top + Math.cos(flapAngle) * (r.h * 0.56);

    // Open flap behind pocket
    if (flapAngle > Math.PI * 0.5) {
      ctx.fillStyle = "#480b1b";
      ctx.beginPath();
      ctx.moveTo(r.left + 2, r.top + 2);
      ctx.lineTo(r.right - 2, r.top + 2);
      ctx.lineTo(r.cx, tipY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#e4be76";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Front pocket flaps
    const foldY = r.cy + r.h * 0.08;
    ctx.fillStyle = "#e0a6b2";
    ctx.beginPath();
    ctx.moveTo(r.left, r.top);
    ctx.lineTo(r.cx, foldY);
    ctx.lineTo(r.left, r.bottom);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#c88896";
    ctx.beginPath();
    ctx.moveTo(r.right, r.top);
    ctx.lineTo(r.cx, foldY);
    ctx.lineTo(r.right, r.bottom);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#eec0c8";
    ctx.beginPath();
    ctx.moveTo(r.left, r.bottom);
    ctx.lineTo(r.cx, foldY - 8);
    ctx.lineTo(r.right, r.bottom);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(228, 190, 118, 0.85)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(r.left, r.top, r.w, r.h, 6);
    ctx.stroke();

    // Closed flap in front + Heart wax seal
    if (flapAngle <= Math.PI * 0.5) {
      ctx.fillStyle = "#e8b2bd";
      ctx.beginPath();
      ctx.moveTo(r.left + 2, r.top + 2);
      ctx.lineTo(r.right - 2, r.top + 2);
      ctx.lineTo(r.cx, tipY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#e4be76";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const sealAlpha = clamp(1 - openProgress * 3.2);
      if (sealAlpha > 0.01) {
        const sealR = r.w * 0.088 * (1 + 0.04 * Math.sin(elapsed * 3.2) * (1 + hoverBlend));
        ctx.save();
        ctx.globalAlpha = alpha * sealAlpha;
        ctx.shadowColor = "rgba(20, 4, 10, 0.5)";
        ctx.shadowBlur = 10;
        ctx.fillStyle = "#9e1632";
        ctx.beginPath();
        ctx.arc(r.cx, tipY, sealR, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.strokeStyle = "rgba(228, 190, 118, 0.78)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Embossed heart inside seal
        ctx.fillStyle = "#e04264";
        const hs = sealR * 0.48;
        ctx.beginPath();
        ctx.moveTo(r.cx, tipY + hs * 0.75);
        ctx.bezierCurveTo(r.cx - hs * 1.3, tipY - hs * 0.1, r.cx - hs * 0.8, tipY - hs * 1.1, r.cx, tipY - hs * 0.35);
        ctx.bezierCurveTo(r.cx + hs * 0.8, tipY - hs * 1.1, r.cx + hs * 1.3, tipY - hs * 0.1, r.cx, tipY + hs * 0.75);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function drawRose(cx, cy, scale, stemGrow, bloom) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Warm pink & champagne aura (matching Python Rose)
    if (bloom > 0.05) {
      const auraA = easeOutCubic(bloom) * (0.85 + 0.15 * Math.sin(elapsed * 1.4));
      const ag = ctx.createRadialGradient(0, 0, 12, 0, 0, 275);
      ag.addColorStop(0, `rgba(245, 202, 152, ${0.28 * auraA})`);
      ag.addColorStop(0.42, `rgba(235, 118, 138, ${0.30 * auraA})`);
      ag.addColorStop(1, "rgba(235, 118, 138, 0)");
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, 275, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stem + glow + thorns + compound 3-leaflet branches + calyx
    if (stemGrow > 0.01) {
      const steps = Math.max(2, Math.floor(40 * stemGrow));
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / 40;
        const u = 1 - t;
        const sx = u * u * u * -8 + 3 * u * u * t * -28 + 3 * u * t * t * 18;
        const sy = u * u * u * 265 + 3 * u * u * t * 185 + 3 * u * t * t * 98 + t * t * t * 42;
        pts.push([sx, sy]);
      }

      // Subtle warm glow along stem
      for (let i = 0; i < pts.length; i += 8) {
        const [gx, gy] = pts[i];
        const sg = ctx.createRadialGradient(gx, gy, 2, gx, gy, 42);
        sg.addColorStop(0, "rgba(255, 175, 165, 0.16)");
        sg.addColorStop(1, "rgba(255, 175, 165, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(gx, gy, 42, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = "#20522e";
      ctx.lineWidth = 9.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();

      ctx.strokeStyle = "#448a52";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Thorns
      [
        [0.26, -1],
        [0.48, 1],
        [0.72, -1],
      ].forEach(([tp, side]) => {
        if (stemGrow > tp + 0.06) {
          const idx = Math.min(pts.length - 1, Math.floor(tp * 40));
          const [tx, ty] = pts[idx];
          ctx.fillStyle = "#20522e";
          ctx.beginPath();
          ctx.moveTo(tx + side * 4, ty - 5.5);
          ctx.lineTo(tx + side * 15, ty - 2);
          ctx.lineTo(tx + side * 4, ty + 4.5);
          ctx.closePath();
          ctx.fill();
        }
      });

      // Compound 3-leaflet rose branches (matching Python Reference 1)
      const drawBranch = (idxRatio, side, sc) => {
        const g = easeOutCubic(clamp((stemGrow - idxRatio) / 0.28));
        if (g <= 0.02) return;
        const idx = Math.min(pts.length - 1, Math.floor(idxRatio * 40));
        const [bx, by] = pts[idx];
        const s = sc * g;
        const tipX = bx + side * 66 * s;
        const tipY = by - 22 * s;
        ctx.strokeStyle = "#20522e";
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        const leaflets = [
          [tipX, tipY, side * 0.25, 1.0],
          [lerp(bx, tipX, 0.55), lerp(by, tipY, 0.55), side * 0.95, 0.72],
          [lerp(bx, tipX, 0.55), lerp(by, tipY, 0.55), -side * 0.35 + (side < 0 ? Math.PI : 0), 0.68],
        ];
        leaflets.forEach(([lx, ly, ang, lsc]) => {
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(ang);
          const L = 64 * s * lsc;
          const W = 22 * s * lsc;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(L * 0.45, -W, L, 0);
          ctx.quadraticCurveTo(L * 0.45, W, 0, 0);
          ctx.fillStyle = "#1c4c2c";
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(L * 0.45, -W, L, 0);
          ctx.lineTo(0, 0);
          ctx.fillStyle = "#307242";
          ctx.fill();
          ctx.strokeStyle = "rgba(18, 42, 24, 0.85)";
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(L * 0.45, -W, L, 0);
          ctx.quadraticCurveTo(L * 0.45, W, 0, 0);
          ctx.stroke();
          ctx.strokeStyle = "#569a62";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(L * 0.92, 0);
          ctx.stroke();
          ctx.restore();
        });
      };
      drawBranch(0.42, -1, 0.92);
      drawBranch(0.64, 1, 1.0);

      // Calyx sepals
      if (stemGrow > 0.78) {
        const cg = easeOutCubic(clamp((stemGrow - 0.78) / 0.22));
        [-1.0, -0.35, 0.35, 1.0].forEach((angOff) => {
          ctx.fillStyle = "#307242";
          ctx.beginPath();
          ctx.moveTo(-10, 46);
          ctx.lineTo(Math.sin(angOff) * 44 * cg, 44 - Math.cos(angOff) * 18 * cg);
          ctx.lineTo(10, 46);
          ctx.closePath();
          ctx.fill();
        });
      }
    }

    // Exact Python 3-layer botanical rose bloom
    if (bloom > 0.01) {
      const breathe = 1 + 0.015 * Math.sin(elapsed * 1.3) * bloom;
      const outerP = easeOutCubic(clamp((bloom - 0.25) / 0.75));
      const midP = easeOutCubic(clamp((bloom - 0.12) / 0.75));
      const budP = easeOutCubic(clamp(bloom / 0.65));

      const drawLayerImg = (img, prog, yShift) => {
        if (prog <= 0.02 || !img.complete || img.naturalWidth === 0) return;
        const sc = (0.42 + 0.58 * prog) * 1.12 * breathe;
        const w = img.naturalWidth * sc;
        const h = img.naturalHeight * sc;
        ctx.save();
        ctx.globalAlpha = clamp(prog * 1.4);
        ctx.drawImage(img, -w / 2, yShift - h / 2, w, h);
        ctx.restore();
      };

      drawLayerImg(roseOuterImg, outerP, 4);
      drawLayerImg(roseMidImg, midP, 0);
      drawLayerImg(roseBudImg, budP, -6);

      // Tiny floating red petal wisps around the bloom
      if (outerP > 0.4) {
        const wa = easeOutCubic(clamp((outerP - 0.4) / 0.6));
        [
          [-112, -45, 0],
          [118, -28, 1.2],
          [-98, 32, 2.4],
          [105, 42, 3.6],
        ].forEach(([wx, wy, ph]) => {
          ctx.fillStyle = `rgba(196, 28, 52, ${0.78 * wa})`;
          ctx.beginPath();
          ctx.ellipse(wx + Math.sin(elapsed * 1.5 + ph) * 5, wy + Math.cos(elapsed * 1.2 + ph) * 6, 6, 4, 0, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }

    ctx.restore();
  }

  function drawFinalMessage(prog) {
    if (prog <= 0.01) return;
    const s = Math.max(0.55, Math.min(1.0, uiScale()));
    const writeP = easeInOutCubic(clamp(prog / 0.72));
    const vineP = easeOutCubic(clamp((prog - 0.22) / 0.65));
    const subP = easeOutCubic(clamp((prog - 0.55) / 0.45));

    const cx = vw * 0.5;
    const cy = vh * 0.75;
    const fontSize = Math.round(clamp(vw * 0.09, 42, 80));

    ctx.save();
    ctx.font = `600 ${fontSize}px "Dancing Script", "Brush Script MT", cursive`;
    const textW = ctx.measureText(MAIN_MESSAGE).width;
    ctx.restore();

    // 1. Single stemmed rose vine with leaves & ONE red rose encircling "For You diyaah"
    if (vineP > 0.02) {
      const rx = Math.max(210 * s, textW * 0.5 + 48 * s);
      const ry = Math.max(54 * s, fontSize * 0.66 + 18 * s);
      const startDeg = 105;
      const endDeg = -168;
      const totalPts = 72;
      const drawnPts = Math.max(2, Math.floor(totalPts * vineP));
      const vinePts = [];
      for (let i = 0; i <= drawnPts; i++) {
        const q = i / totalPts;
        const ang = ((lerp(startDeg, endDeg, q)) * Math.PI) / 180;
        const wave = Math.sin(q * Math.PI * 4) * 3 * s;
        vinePts.push([cx + Math.cos(ang) * (rx + wave), cy + Math.sin(ang) * (ry + wave * 0.5)]);
      }

      ctx.save();
      ctx.strokeStyle = "rgba(32, 82, 46, 0.92)";
      ctx.lineWidth = Math.max(2, 3.2 * s);
      ctx.lineCap = "round";
      ctx.beginPath();
      vinePts.forEach(([vx, vy], idx) => (idx === 0 ? ctx.moveTo(vx, vy) : ctx.lineTo(vx, vy)));
      ctx.stroke();

      ctx.strokeStyle = "rgba(68, 138, 82, 0.7)";
      ctx.lineWidth = Math.max(1, 1.3 * s);
      ctx.stroke();

      // Paired leaves along the single vine
      [0.14, 0.30, 0.48, 0.66, 0.84].forEach((lp) => {
        if (vineP > lp) {
          const lg = easeOutCubic(clamp((vineP - lp) / 0.16));
          const idx = Math.min(vinePts.length - 1, Math.floor(lp * totalPts));
          const [lx, ly] = vinePts[idx];
          const ang = ((lerp(startDeg, endDeg, lp)) * Math.PI) / 180;
          [-1, 1].forEach((side) => {
            ctx.save();
            ctx.translate(lx + Math.cos(ang + side * 0.65) * 11 * s, ly + Math.sin(ang + side * 0.65) * 11 * s);
            ctx.rotate(ang + side * 0.72);
            const L = 20 * s * (0.55 + 0.45 * lg);
            const W = 7.5 * s * (0.55 + 0.45 * lg);
            ctx.globalAlpha = 0.88 * lg;
            ctx.beginPath();
            ctx.moveTo(-L * 0.5, 0);
            ctx.quadraticCurveTo(0, -W, L * 0.5, 0);
            ctx.quadraticCurveTo(0, W, -L * 0.5, 0);
            ctx.fillStyle = "#1e502e";
            ctx.fill();
            ctx.strokeStyle = "#569a62";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(-L * 0.45, 0);
            ctx.lineTo(L * 0.45, 0);
            ctx.stroke();
            ctx.restore();
          });
        }
      });

      // ONE single red rose head at the vine tip
      if (vineP > 0.72 && roseBudImg.complete && roseBudImg.naturalWidth > 0) {
        const rp = easeOutCubic(clamp((vineP - 0.72) / 0.28));
        const [tx, ty] = vinePts[vinePts.length - 1];
        const rSz = 46 * s * (0.45 + 0.55 * rp);
        ctx.save();
        ctx.globalAlpha = 0.96 * rp;
        ctx.drawImage(roseBudImg, tx - rSz / 2, ty - rSz / 2, rSz, rSz * (roseBudImg.naturalHeight / roseBudImg.naturalWidth));
        ctx.restore();
      }
      ctx.restore();
    }

    // 2. Twinkling sparkles around the text
    if (vineP > 0.05) {
      for (const sp of titleSparkles) {
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * sp.speed + sp.phase));
        const sx = cx + sp.xOff * s;
        const sy = cy + sp.yOff * s;
        const sg = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, sp.r * 5);
        sg.addColorStop(0, `rgba(255, 232, 204, ${0.85 * vineP * tw})`);
        sg.addColorStop(1, "rgba(255, 232, 204, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, sp.r * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Main title write-on reveal (keeping exact Dancing Script font + multi-layer soft glow)
    ctx.save();
    ctx.font = `600 ${fontSize}px "Dancing Script", "Brush Script MT", cursive`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.beginPath();
    ctx.rect(cx - textW * 0.65, cy - fontSize * 1.1, textW * 1.3 * writeP, fontSize * 2.2);
    ctx.clip();

    const glowPulse = 0.85 + 0.15 * Math.sin(elapsed * 2.0);
    // Wide soft warm-pink/champagne outer halo
    ctx.shadowColor = `rgba(224, 148, 132, ${0.65 * glowPulse})`;
    ctx.shadowBlur = 34;
    ctx.fillStyle = "rgba(252, 226, 212, 0.45)";
    ctx.fillText(MAIN_MESSAGE, cx, cy);

    // Medium warm glow
    ctx.shadowColor = `rgba(242, 168, 152, ${0.75 * glowPulse})`;
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#fceede";
    ctx.fillText(MAIN_MESSAGE, cx, cy);

    // Crisp warm ivory foreground
    ctx.shadowBlur = 4;
    ctx.fillStyle = "#fff5eb";
    ctx.fillText(MAIN_MESSAGE, cx, cy);
    ctx.restore();

    // 4. Subtitle (unchanged)
    if (subP > 0.01) {
      ctx.save();
      ctx.globalAlpha = 0.92 * subP;
      const subSize = Math.round(clamp(vw * 0.025, 14, 21));
      ctx.font = `italic 400 ${subSize}px "Cormorant Garamond", Georgia, serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#e8ceca";
      ctx.fillText(SUB_MESSAGE, cx, cy + fontSize * 0.65 + 26 * s);
      ctx.restore();
    }
  }

  function render() {
    ctx.clearRect(0, 0, vw, vh);

    // Breathing warm dusty-rose & champagne ambient light
    const pulse = 0.75 + 0.25 * Math.sin(elapsed * 0.65);
    const ag = ctx.createRadialGradient(vw * 0.5, vh * 0.45, 20, vw * 0.5, vh * 0.45, Math.max(vw, vh) * 0.52);
    ag.addColorStop(0, `rgba(148, 52, 72, ${0.26 * pulse})`);
    ag.addColorStop(0.55, `rgba(112, 36, 56, ${0.12 * pulse})`);
    ag.addColorStop(1, "rgba(18, 5, 10, 0)");
    ctx.fillStyle = ag;
    ctx.fillRect(0, 0, vw, vh);

    // Stars
    const starAlpha = state === SCENE.OPENING ? easeOutCubic(clamp((sceneTime - 0.2) / 1.4)) : 1;
    for (const st of stars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * 1.8 + st.phase));
      ctx.fillStyle = `rgba(255, 240, 224, ${tw * starAlpha * 0.88})`;
      ctx.beginPath();
      ctx.arc(st.x * vw, st.y * vh, st.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Polaroids around envelope (desktop vs narrow mobile responsive layout)
    const isMobile = vw < 680;
    const cardH = isMobile ? clamp(vh * 0.14, 78, 112) : clamp(vh * 0.2, 110, 152);
    const envSpots = isMobile
      ? [
          [vw * 0.22, vh * 0.22, 0.12],
          [vw * 0.78, vh * 0.22, -0.11],
          [vw * 0.22, vh * 0.78, -0.09],
          [vw * 0.78, vh * 0.78, 0.11],
        ]
      : [
          [vw * 0.16, vh * 0.30, 0.12],
          [vw * 0.84, vh * 0.29, -0.11],
          [vw * 0.16, vh * 0.70, -0.09],
          [vw * 0.84, vh * 0.71, 0.11],
        ];

    if (state === SCENE.OPENING) {
      const envA = easeOutCubic(clamp((sceneTime - 1.4) / 1.1));
      if (envA > 0.01) {
        envSpots.forEach(([px, py, rot], idx) => drawPolaroid(photos[idx], px, py + Math.sin(elapsed * 1.2 + idx) * 6, cardH, rot, envA));
        drawEnvelope(envA);
      }
    } else if (state === SCENE.ENVELOPE_IDLE || state === SCENE.ENVELOPE_OPENING) {
      envSpots.forEach(([px, py, rot], idx) => drawPolaroid(photos[idx], px, py + Math.sin(elapsed * 1.2 + idx) * 6, cardH, rot, 1));
      drawEnvelope(1);
    } else {
      // Rose & Final Message
      let envA = 0;
      let photoFade = 0;
      let stemGrow = 1;
      let bloom = 1;
      let roseY = vh * 0.36;
      let msgProg = 0;
      let memAlpha = 1;

      if (state === SCENE.ROSE_BLOOMING) {
        const t = clamp(sceneTime / ROSE_DUR);
        envA = 1 - easeOutCubic(clamp(sceneTime / 1.3));
        photoFade = 1 - easeOutCubic(clamp(sceneTime / 1.6));
        stemGrow = easeOutCubic(clamp(t / 0.45));
        bloom = easeInOutCubic(clamp((t - 0.22) / 0.72));
        roseY = lerp(vh * 0.44, vh * 0.36, easeOutCubic(clamp(t / 0.65)));
        memAlpha = easeOutCubic(clamp((t - 0.32) / 0.45));
      } else {
        const drift = easeInOutCubic(clamp(sceneTime / 1.4));
        roseY = lerp(vh * 0.36, vh * 0.26, drift);
        msgProg = clamp((sceneTime - 0.25) / MSG_DUR);
      }

      if (photoFade > 0.01) {
        envSpots.forEach(([px, py, rot], idx) => drawPolaroid(photos[idx], px, py + Math.sin(elapsed * 1.2 + idx) * 6, cardH, rot, photoFade));
      }
      if (envA > 0.01) drawEnvelope(envA);

      // Upward floating memory polaroids on safe side corridors
      const memH = isMobile ? 64 : 84;
      for (const m of floatingMemories) {
        const inF = clamp((0.96 - m.y) / 0.14);
        const outF = clamp((m.y - 0.08) / 0.14);
        const ma = Math.min(inF, outF) * memAlpha;
        if (ma > 0.01) {
          const mx = m.xFrac * vw + Math.sin(elapsed * 0.7 + m.phase) * m.sway;
          drawPolaroid(photos[m.imgIdx], mx, m.y * vh, memH, m.rot, ma * 0.9);
        }
      }

      const roseScale = Math.max(0.6, Math.min(1.08, uiScale() * 1.02));
      drawRose(vw * 0.5, roseY, roseScale, stemGrow, bloom);
      if (msgProg > 0.01) drawFinalMessage(msgProg);
    }
  }

  let lastTs = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    if (!paused) {
      elapsed += dt;
      sceneTime += dt;
      for (const st of stars) {
        st.y -= st.speed * dt;
        if (st.y < -0.02) st.y = 1.02;
      }
      if (state === SCENE.ROSE_BLOOMING || state === SCENE.FINAL_MESSAGE) {
        for (const m of floatingMemories) {
          m.y -= m.spd * dt;
          if (m.y < 0.04) m.y = 0.96;
        }
      }

      if (state === SCENE.OPENING && sceneTime >= OPENING_DUR) {
        state = SCENE.ENVELOPE_IDLE;
        sceneTime = 0;
        envelopePrompt.classList.remove("hidden");
      } else if (state === SCENE.ENVELOPE_OPENING) {
        openProgress = clamp(sceneTime / ENV_OPEN_DUR);
        if (sceneTime >= ENV_OPEN_DUR) {
          openProgress = 1;
          state = SCENE.ROSE_BLOOMING;
          sceneTime = 0;
        }
      } else if (state === SCENE.ROSE_BLOOMING && sceneTime >= ROSE_DUR) {
        state = SCENE.FINAL_MESSAGE;
        sceneTime = 0;
      }
    }

    const r = getEnvelopeRect();
    envHovered =
      state === SCENE.ENVELOPE_IDLE &&
      mouseX >= r.left &&
      mouseX <= r.right &&
      mouseY >= r.top &&
      mouseY <= r.bottom;
    hoverBlend += ((envHovered ? 1 : 0) - hoverBlend) * Math.min(1, dt * 10);
    canvas.style.cursor = envHovered ? "pointer" : "default";

    render();
    requestAnimationFrame(tick);
  }

  // Event listeners
  canvas.addEventListener("mousemove", (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });

  canvas.addEventListener("pointerdown", (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    if (state === SCENE.ENVELOPE_IDLE) {
      const r = getEnvelopeRect();
      if (mouseX >= r.left && mouseX <= r.right && mouseY >= r.top && mouseY <= r.bottom) {
        triggerEnvelopeOpen();
      }
    }
  });

  btnReplay.addEventListener("click", replay);
  btnSound.addEventListener("click", toggleMute);

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      togglePause();
    } else if (e.key === "r" || e.key === "R") {
      replay();
    } else if (e.key === "m" || e.key === "M") {
      toggleMute();
    } else if (e.key === "Enter") {
      triggerEnvelopeOpen();
    }
  });

  requestAnimationFrame(tick);
})();
