/* ==========================================================================
   ROG Flash 1.0 — 15-Second HD Multi-Shot Text-to-Video Studio Engine
   100% Browser-Native HTML5 Canvas + Web Audio + MediaRecorder (1280x720)
   Supports Hybrid Cloudflare AI Multi-Shot Keyframes + Procedural World Engine
   ========================================================================== */
(function (global) {
  'use strict';

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function analyzePrompt(prompt) {
    const p = String(prompt || '').toLowerCase();
    const has = (re) => re.test(p);

    let theme = 'cinematic';
    if (has(/cyberpunk|neon|futuristic|tokyo|blade runner|synthwave|hologram|sci-fi city/)) theme = 'cyberpunk';
    else if (has(/space|galaxy|nebula|planet|astronaut|cosmos|universe|mars|moon|orbit|stars/)) theme = 'space';
    else if (has(/ocean|sea|underwater|coral|whale|beach|wave|submarine|deep water/)) theme = 'ocean';
    else if (has(/forest|jungle|woods|tree|nature|waterfall|mountain|valley|river|garden/)) theme = 'forest';
    else if (has(/desert|dune|sahara|canyon|egypt|pyramid|sand/)) theme = 'desert';
    else if (has(/snow|winter|ice|glacier|arctic|blizzard|aurora|northern lights/)) theme = 'snow';
    else if (has(/fire|volcano|lava|inferno|dragon|explosion|flame|ember|hell/)) theme = 'fire';
    else if (has(/city|street|skyline|urban|downtown|traffic|bridge|building|metropolis/)) theme = 'city';
    else if (has(/magic|fantasy|castle|wizard|portal|mystic|ethereal|fairy|dream/)) theme = 'fantasy';

    let fx = 'dust';
    if (has(/rain|storm|thunder|lightning|monsoon|drizzle|wet/)) fx = 'rain';
    else if (has(/snow|blizzard|frost|winter|ice/)) fx = 'snow';
    else if (has(/fire|lava|ember|spark|volcano|explosion|battle|war/)) fx = 'embers';
    else if (has(/space|galaxy|star|nebula|cosmos|planet|aurora/)) fx = 'stars';
    else if (has(/underwater|submarine|coral|whale|deep sea|bubble/)) fx = 'bubbles';
    else if (has(/firefl|magic|fantasy|fairy|mystic|forest|enchanted/)) fx = 'fireflies';
    else if (theme === 'cyberpunk') fx = 'rain';
    else if (theme === 'space') fx = 'stars';
    else if (theme === 'snow') fx = 'snow';
    else if (theme === 'fire') fx = 'embers';
    else if (theme === 'forest') fx = 'fireflies';

    const hasLightning = has(/storm|lightning|thunder/);
    const highEnergy = has(/fast|action|chase|epic|explode|racing|battle|dynamic|speed|drift/);
    const isNight = has(/night|midnight|dark|moon|neon|cyberpunk|space|stars|noir|shadow/);
    const isWarm = has(/sunset|sunrise|golden|desert|fire|lava|autumn|warm|sun/);

    const palettes = {
      cyberpunk: { skyTop: '#060714', skyMid: '#150d2e', skyBot: '#2d1247', accent1: '#00f0ff', accent2: '#ff2a85', fog: 'rgba(190, 40, 220, 0.16)', grade: 'rgba(0, 220, 255, 0.06)', chord: [110, 130.81, 164.81, 196] },
      space:     { skyTop: '#02040a', skyMid: '#070f26', skyBot: '#131d3d', accent1: '#74b9ff', accent2: '#c084fc', fog: 'rgba(116, 185, 255, 0.14)', grade: 'rgba(90, 120, 255, 0.06)', chord: [98, 146.83, 196, 246.94] },
      ocean:     { skyTop: '#041421', skyMid: '#0b2f45', skyBot: '#13506b', accent1: '#5eead4', accent2: '#38bdf8', fog: 'rgba(94, 234, 212, 0.14)', grade: 'rgba(20, 184, 166, 0.06)', chord: [130.81, 164.81, 196, 246.94] },
      forest:    { skyTop: '#071412', skyMid: '#122c26', skyBot: '#21473b', accent1: '#86efac', accent2: '#fde68a', fog: 'rgba(134, 239, 172, 0.13)', grade: 'rgba(34, 120, 90, 0.06)', chord: [130.81, 164.81, 196, 261.63] },
      desert:    { skyTop: '#1c1018', skyMid: '#592927', skyBot: '#c46c3b', accent1: '#fbbf24', accent2: '#fb923c', fog: 'rgba(251, 191, 36, 0.16)', grade: 'rgba(234, 128, 52, 0.07)', chord: [146.83, 185, 220, 293.66] },
      snow:      { skyTop: '#08121f', skyMid: '#172e45', skyBot: '#3b5c78', accent1: '#bae6fd', accent2: '#5eead4', fog: 'rgba(186, 230, 253, 0.18)', grade: 'rgba(125, 211, 252, 0.06)', chord: [130.81, 155.56, 196, 233.08] },
      fire:      { skyTop: '#120606', skyMid: '#3b0f0a', skyBot: '#8c280e', accent1: '#fb923c', accent2: '#facc15', fog: 'rgba(251, 146, 60, 0.18)', grade: 'rgba(239, 68, 68, 0.07)', chord: [110, 130.81, 164.81, 220] },
      city:      { skyTop: '#0a1019', skyMid: '#1a2738', skyBot: '#334459', accent1: '#f59e0b', accent2: '#38bdf8', fog: 'rgba(56, 189, 248, 0.12)', grade: 'rgba(245, 158, 11, 0.05)', chord: [123.47, 146.83, 185, 220] },
      fantasy:   { skyTop: '#0d0921', skyMid: '#24144a', skyBot: '#4c1d73', accent1: '#e879f9', accent2: '#38bdf8', fog: 'rgba(232, 121, 249, 0.16)', grade: 'rgba(168, 85, 247, 0.06)', chord: [130.81, 164.81, 196, 246.94] },
      cinematic: isWarm
        ? { skyTop: '#141016', skyMid: '#3d2528', skyBot: '#8f553b', accent1: '#f5c78e', accent2: '#7fb3a8', fog: 'rgba(245, 199, 142, 0.14)', grade: 'rgba(217, 155, 95, 0.06)', chord: [130.81, 164.81, 196, 261.63] }
        : { skyTop: '#081214', skyMid: '#13282b', skyBot: '#244549', accent1: '#7fb3a8', accent2: '#d9b38c', fog: 'rgba(127, 179, 168, 0.14)', grade: 'rgba(127, 179, 168, 0.05)', chord: [110, 130.81, 164.81, 220] }
    };

    return {
      theme,
      fx,
      hasLightning,
      highEnergy,
      isNight,
      isWarm,
      palette: palettes[theme] || palettes.cinematic
    };
  }

  function loadImages(urls) {
    if (!Array.isArray(urls) || !urls.length) return Promise.resolve([]);
    return Promise.all(
      urls.map((src) => new Promise((resolve) => {
        if (!src) return resolve(null);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      }))
    ).then((arr) => arr.filter(Boolean));
  }

  function createParticles(count, fx, W, H, rng) {
    const items = [];
    for (let i = 0; i < count; i++) {
      const depth = 0.35 + rng() * 1.15;
      items.push({
        x: rng() * W,
        y: rng() * H,
        z: depth,
        vx: fx === 'rain' ? (-2.2 - rng() * 2.5) * depth : (rng() - 0.5) * (fx === 'snow' ? 1.4 : 0.9) * depth,
        vy: fx === 'rain' ? (16 + rng() * 14) * depth
          : fx === 'embers' || fx === 'bubbles' ? (-1.2 - rng() * 2.6) * depth
          : fx === 'snow' ? (1.2 + rng() * 2.2) * depth
          : (rng() - 0.5) * 0.7 * depth,
        size: fx === 'rain' ? (14 + rng() * 22) * depth
          : fx === 'stars' ? (0.8 + rng() * 2.4) * depth
          : fx === 'bubbles' ? (3 + rng() * 10) * depth
          : (1.5 + rng() * 4.2) * depth,
        phase: rng() * Math.PI * 2,
        speed: 0.8 + rng() * 2.4,
        alpha: 0.25 + rng() * 0.65
      });
    }
    return items;
  }

  function createWorldGeometry(seed, W, H) {
    const rng = createRng(seed ^ 0x9e3779b9);
    // 3 parallax mountain / dune ridge layers
    const ridges = [];
    for (let layer = 0; layer < 3; layer++) {
      const pts = [];
      const steps = 28;
      const baseY = H * (0.56 + layer * 0.11);
      const amp = H * (0.14 - layer * 0.025);
      for (let i = 0; i <= steps; i++) {
        const nx = i / steps;
        const hVal = Math.sin(nx * Math.PI * (2.5 + layer * 1.4) + rng() * 6.28) * amp * 0.55
          + Math.sin(nx * Math.PI * (6.2 + layer * 2.1) + layer * 2) * amp * 0.28
          + (rng() - 0.5) * amp * 0.35;
        pts.push({ x: nx * (W * 1.4) - W * 0.2, y: baseY - Math.abs(hVal) });
      }
      ridges.push(pts);
    }

    // 2 parallax skyscraper layers for city / cyberpunk
    const buildings = [];
    for (let layer = 0; layer < 2; layer++) {
      const row = [];
      let bx = -W * 0.2;
      while (bx < W * 1.3) {
        const bw = (layer === 0 ? 44 : 68) + rng() * (layer === 0 ? 54 : 84);
        const bh = H * (layer === 0 ? (0.24 + rng() * 0.34) : (0.18 + rng() * 0.28));
        const winRows = Math.floor(bh / 16);
        const winCols = Math.max(2, Math.floor(bw / 14));
        const litMask = [];
        for (let w = 0; w < winRows * winCols; w++) litMask.push(rng() > 0.42);
        row.push({ x: bx, w: bw, h: bh, hasSpire: rng() > 0.68, neonTop: rng() > 0.55, winRows, winCols, litMask });
        bx += bw + (layer === 0 ? 4 : 10) + rng() * 14;
      }
      buildings.push(row);
    }

    // Clouds / Nebula puffs
    const clouds = [];
    for (let i = 0; i < 14; i++) {
      clouds.push({
        x: rng() * W * 1.3 - W * 0.15,
        y: H * (0.1 + rng() * 0.42),
        rx: 120 + rng() * 220,
        ry: 38 + rng() * 75,
        vx: (0.12 + rng() * 0.35) * (rng() > 0.5 ? 1 : -1),
        alpha: 0.06 + rng() * 0.12
      });
    }

    // Bokeh foreground orbs
    const bokeh = [];
    for (let i = 0; i < 18; i++) {
      bokeh.push({
        x: rng() * W,
        y: rng() * H,
        r: 18 + rng() * 58,
        vx: (rng() - 0.5) * 0.65,
        vy: (rng() - 0.5) * 0.45,
        phase: rng() * Math.PI * 2,
        alpha: 0.04 + rng() * 0.08
      });
    }

    return { ridges, buildings, clouds, bokeh };
  }

  function createGrainPattern(ctx) {
    const gCan = document.createElement('canvas');
    gCan.width = 160;
    gCan.height = 160;
    const gCtx = gCan.getContext('2d');
    const imgData = gCtx.createImageData(160, 160);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 16;
    }
    gCtx.putImageData(imgData, 0, 0);
    return ctx.createPattern(gCan, 'repeat');
  }

  function drawProceduralWorld(ctx, W, H, t, actIndex, actProgress, analysis, geom) {
    const pal = analysis.palette;
    const panX = (actIndex === 0 ? lerp(-45, 45, actProgress)
      : actIndex === 1 ? lerp(55, -55, actProgress)
      : lerp(-30, 30, actProgress));
    const zoom = actIndex === 0 ? lerp(1.0, 1.12, easeInOutCubic(actProgress))
      : actIndex === 1 ? lerp(1.14, 1.04, easeInOutCubic(actProgress))
      : lerp(1.05, 1.22, easeOutQuart(actProgress));

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-W / 2, -H / 2);

    // 1. Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(0.55, pal.skyMid);
    skyGrad.addColorStop(1, pal.skyBot);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-100, -100, W + 200, H + 200);

    // 2. Celestial body / Horizon Sun / Planet
    const sunX = W * (actIndex === 1 ? 0.68 : 0.34) + panX * 0.2;
    const sunY = H * (analysis.theme === 'space' ? 0.36 : 0.44) - actProgress * 18;
    const sunR = analysis.theme === 'space' ? 115 : 88;
    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR * 3.8);
    halo.addColorStop(0, pal.accent1);
    halo.addColorStop(0.28, pal.fog);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Core disc
    const discGrad = ctx.createLinearGradient(sunX - sunR, sunY - sunR, sunX + sunR, sunY + sunR);
    discGrad.addColorStop(0, '#ffffff');
    discGrad.addColorStop(0.45, pal.accent1);
    discGrad.addColorStop(1, pal.accent2);
    ctx.globalAlpha = analysis.theme === 'space' ? 0.9 : 0.72;
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    // Planet ring for space theme
    if (analysis.theme === 'space') {
      ctx.save();
      ctx.translate(sunX, sunY);
      ctx.rotate(-0.28 + Math.sin(t * 0.2) * 0.03);
      ctx.strokeStyle = pal.accent2;
      ctx.lineWidth = 7;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(0, 0, sunR * 2.1, sunR * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 3. Drifting clouds / nebula puffs
    geom.clouds.forEach((c, idx) => {
      const cx = ((c.x + t * c.vx * 22 + panX * 0.35 + W * 1.5) % (W * 1.5)) - W * 0.25;
      const cy = c.y + Math.sin(t * 0.4 + idx) * 8;
      const cg = ctx.createRadialGradient(cx, cy, 10, cx, cy, c.rx);
      cg.addColorStop(0, idx % 2 === 0 ? pal.accent1 : pal.accent2);
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = c.alpha;
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // 4. Theme-specific architectural / landscape layers
    if (analysis.theme === 'cyberpunk' || analysis.theme === 'city') {
      geom.buildings.forEach((row, layer) => {
        const px = panX * (layer === 0 ? 0.45 : 0.9);
        ctx.fillStyle = layer === 0 ? '#0b1020' : '#060912';
        row.forEach((b) => {
          const bx = b.x + px;
          const by = H * 0.78 - b.h;
          ctx.fillRect(bx, by, b.w, b.h + 120);
          if (b.hasSpire) {
            ctx.fillRect(bx + b.w * 0.48, by - 36, 3, 36);
          }
          if (b.neonTop && analysis.theme === 'cyberpunk') {
            ctx.fillStyle = layer === 0 ? pal.accent2 : pal.accent1;
            ctx.fillRect(bx + 2, by, b.w - 4, 3);
            ctx.fillStyle = layer === 0 ? '#0b1020' : '#060912';
          }
          // Lit windows
          const winColor = layer === 0 ? pal.accent1 : pal.accent2;
          ctx.fillStyle = winColor;
          for (let r = 0; r < b.winRows; r++) {
            for (let c = 0; c < b.winCols; c++) {
              const idx = r * b.winCols + c;
              if (!b.litMask[idx]) continue;
              const flicker = 0.45 + 0.35 * Math.sin(t * 2.2 + idx * 1.7);
              ctx.globalAlpha = flicker * (layer === 0 ? 0.5 : 0.75);
              ctx.fillRect(bx + 6 + c * 14, by + 10 + r * 16, 7, 8);
            }
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = layer === 0 ? '#0b1020' : '#060912';
        });
      });

      // Wet reflective street / water foreground
      const streetGrad = ctx.createLinearGradient(0, H * 0.76, 0, H);
      streetGrad.addColorStop(0, '#070b14');
      streetGrad.addColorStop(1, '#03050a');
      ctx.fillStyle = streetGrad;
      ctx.fillRect(-100, H * 0.76, W + 200, H * 0.35);

      // Neon light streaks on wet road
      for (let i = 0; i < 14; i++) {
        const lx = ((i * 137 + t * (i % 2 === 0 ? 180 : -140)) % (W + 300)) - 150;
        const ly = H * (0.8 + (i % 4) * 0.045);
        ctx.strokeStyle = i % 2 === 0 ? pal.accent1 : pal.accent2;
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + (i % 2 === 0 ? 75 : -65), ly);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (analysis.theme === 'ocean') {
      // Animated multi-layer ocean waves
      for (let layer = 0; layer < 5; layer++) {
        const baseY = H * (0.56 + layer * 0.085);
        const speed = (0.7 + layer * 0.35) * (layer % 2 === 0 ? 1 : -1);
        ctx.beginPath();
        ctx.moveTo(-100, H + 100);
        for (let x = -100; x <= W + 100; x += 24) {
          const y = baseY
            + Math.sin(x * 0.008 + t * speed + layer) * (10 + layer * 4)
            + Math.cos(x * 0.017 - t * speed * 0.7) * 6;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W + 100, H + 100);
        ctx.closePath();
        ctx.fillStyle = layer === 4 ? '#03101a' : layer === 3 ? '#061c2c' : layer === 2 ? '#0a2a3e' : '#0f3952';
        ctx.globalAlpha = 0.85;
        ctx.fill();
        ctx.strokeStyle = pal.accent1;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = 0.22 + layer * 0.06;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (analysis.theme !== 'space') {
      // Multi-ridge parallax mountains / dunes / valleys
      const ridgeColors = [pal.skyMid, '#101c1f', '#070d0f'];
      geom.ridges.forEach((pts, layer) => {
        const px = panX * (0.35 + layer * 0.38);
        ctx.beginPath();
        ctx.moveTo(-200, H + 100);
        pts.forEach((pt) => {
          ctx.lineTo(pt.x + px, pt.y + Math.sin(t * 0.3 + layer) * 3);
        });
        ctx.lineTo(W + 200, H + 100);
        ctx.closePath();
        ctx.fillStyle = ridgeColors[layer];
        ctx.globalAlpha = 0.82 + layer * 0.08;
        ctx.fill();

        // Rim glow on ridge crest
        ctx.strokeStyle = layer === 0 ? pal.accent1 : pal.accent2;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.25;
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }

    // 5. Flowing Aurora / Energy Ribbons for fantasy / snow / fire / space
    if (['fantasy', 'snow', 'fire', 'space'].includes(analysis.theme)) {
      for (let r = 0; r < 2; r++) {
        ctx.beginPath();
        for (let x = -60; x <= W + 60; x += 28) {
          const y = H * (0.28 + r * 0.14)
            + Math.sin(x * 0.005 + t * (0.65 + r * 0.3) + r * 2) * 52
            + Math.cos(x * 0.011 - t * 0.4) * 24;
          if (x === -60) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = r === 0 ? pal.accent1 : pal.accent2;
        ctx.lineWidth = 32;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.12;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  function drawAiKeyframeShot(ctx, img, W, H, actIndex, actProgress, t, highEnergy) {
    // Cover-fit image with generous headroom for smooth 2.5D Ken Burns & handheld drift
    const imgRatio = img.width / img.height;
    const canRatio = W / H;
    let drawW, drawH;
    if (imgRatio > canRatio) {
      drawH = H;
      drawW = H * imgRatio;
    } else {
      drawW = W;
      drawH = W / imgRatio;
    }

    const e = easeInOutCubic(actProgress);
    let scale, tx, ty, rot;
    const shakeAmp = highEnergy ? 5.5 : 2.2;
    const driftX = Math.sin(t * 1.1) * shakeAmp + Math.cos(t * 0.45) * (shakeAmp * 0.7);
    const driftY = Math.cos(t * 0.9) * (shakeAmp * 0.8) + Math.sin(t * 0.35) * (shakeAmp * 0.6);

    if (actIndex === 0) {
      // Act 1: Cinematic push-in from wide to medium
      scale = lerp(1.06, 1.24, e);
      tx = lerp(-28, 22, e) + driftX;
      ty = lerp(12, -10, e) + driftY;
      rot = lerp(-0.008, 0.006, e);
    } else if (actIndex === 1) {
      // Act 2: Lateral parallax dolly sweep
      scale = lerp(1.22, 1.12, e);
      tx = lerp(38, -38, e) + driftX;
      ty = lerp(-12, 14, e) + driftY;
      rot = lerp(0.01, -0.008, e);
    } else {
      // Act 3: Dramatic climax pull-in with gentle rise
      scale = lerp(1.08, 1.28, easeOutQuart(actProgress));
      tx = lerp(-16, 16, e) + driftX;
      ty = lerp(18, -18, e) + driftY;
      rot = lerp(-0.006, 0.01, e);
    }

    ctx.save();
    ctx.translate(W / 2 + tx, H / 2 + ty);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  function drawAtmosphereAndPostFX(ctx, W, H, t, dt, durationSec, analysis, particles, geom, grainPattern) {
    const pal = analysis.palette;

    // 1. Volumetric God Rays / Light Shafts
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const angle = 0.35 + i * 0.16 + Math.sin(t * 0.25 + i) * 0.04;
      const rx = W * (0.2 + i * 0.22);
      const rayGrad = ctx.createLinearGradient(rx, 0, rx + Math.sin(angle) * H, H);
      rayGrad.addColorStop(0, i % 2 === 0 ? pal.accent1 : pal.accent2);
      rayGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.055 + 0.025 * Math.sin(t * 0.8 + i * 1.3);
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(rx - 40, -20);
      ctx.lineTo(rx + 60, -20);
      ctx.lineTo(rx + 210 + Math.sin(angle) * H * 0.45, H + 20);
      ctx.lineTo(rx + 40 + Math.sin(angle) * H * 0.45, H + 20);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Foreground Bokeh Orbs (parallax depth)
    geom.bokeh.forEach((b) => {
      b.x = (b.x + b.vx * dt * 30 + W + 120) % (W + 120) - 60;
      b.y = (b.y + b.vy * dt * 30 + H + 120) % (H + 120) - 60;
      const pulse = 0.6 + 0.4 * Math.sin(t * 1.4 + b.phase);
      const bg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      bg.addColorStop(0, pal.accent1);
      bg.addColorStop(0.6, pal.fog);
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = b.alpha * pulse;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. Physically animated weather / atmospheric particles
    const step = dt * 60;
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      if (analysis.fx === 'snow') {
        pt.x += (pt.vx + Math.sin(t * pt.speed + pt.phase) * 0.8) * step;
        pt.y += pt.vy * step;
      } else if (analysis.fx === 'fireflies' || analysis.fx === 'dust') {
        pt.x += (pt.vx + Math.sin(t * 0.9 + pt.phase) * 0.45) * step;
        pt.y += (pt.vy + Math.cos(t * 0.8 + pt.phase) * 0.35) * step;
      } else if (analysis.fx === 'stars') {
        // Gentle 3D warp drift
        pt.x += (pt.x - W / 2) * 0.0012 * pt.z * step;
        pt.y += (pt.y - H / 2) * 0.0012 * pt.z * step;
      } else {
        pt.x += pt.vx * step;
        pt.y += pt.vy * step;
      }

      // Wrap bounds
      if (pt.x < -30) pt.x = W + 25;
      if (pt.x > W + 30) pt.x = -25;
      if (pt.y < -30) pt.y = H + 25;
      if (pt.y > H + 30) pt.y = -25;

      const twinkle = 0.55 + 0.45 * Math.sin(t * pt.speed * 2 + pt.phase);
      ctx.globalAlpha = pt.alpha * twinkle;

      if (analysis.fx === 'rain') {
        ctx.strokeStyle = '#cfe8ff';
        ctx.lineWidth = 1.2 * pt.z;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x + pt.vx * 1.4, pt.y + pt.size);
        ctx.stroke();
      } else if (analysis.fx === 'bubbles') {
        ctx.strokeStyle = '#a5f3fc';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (analysis.fx === 'embers') {
        ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#fde047';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (analysis.fx === 'fireflies') {
        const fg = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, pt.size * 3.2);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.35, pal.accent1);
        fg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = analysis.fx === 'snow' ? '#f0f9ff' : pal.accent1;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Anamorphic horizontal lens flare sweep
    const flareY = H * 0.38 + Math.sin(t * 0.35) * 28;
    const flareGrad = ctx.createLinearGradient(0, flareY, W, flareY);
    flareGrad.addColorStop(0, 'rgba(0,0,0,0)');
    flareGrad.addColorStop(0.3, pal.accent1);
    flareGrad.addColorStop(0.5, '#ffffff');
    flareGrad.addColorStop(0.7, pal.accent2);
    flareGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.08 + 0.04 * Math.sin(t * 0.9);
    ctx.fillStyle = flareGrad;
    ctx.fillRect(0, flareY - 2, W, 4);

    // 5. Occasional storm lightning flash
    if (analysis.hasLightning) {
      const flashCycle = (t * 0.42) % 1;
      if (flashCycle > 0.94 && flashCycle < 0.965) {
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(0, 0, W, H);
      }
    }
    ctx.restore();

    // 6. Color grade tint + Film Grain
    ctx.fillStyle = pal.grade;
    ctx.fillRect(0, 0, W, H);

    if (grainPattern) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.translate((Math.random() * 80) | 0, (Math.random() * 80) | 0);
      ctx.fillStyle = grainPattern;
      ctx.fillRect(-80, -80, W + 160, H + 160);
      ctx.restore();
    }

    // 7. Cinematic radial vignette
    const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, W * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,6,8,0.68)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // 8. Subtle Cinema Letterbox Bars (clean 2.2:1 widescreen feel)
    const barH = Math.round(H * 0.068);
    ctx.fillStyle = '#040708';
    ctx.fillRect(0, 0, W, barH);
    ctx.fillRect(0, H - barH, W, barH);

    // 9. Smooth opening fade-in (0.7s) and closing fade-out (1.0s)
    let fadeAlpha = 0;
    if (t < 0.7) fadeAlpha = 1 - t / 0.7;
    else if (t > durationSec - 1.0) fadeAlpha = (t - (durationSec - 1.0)) / 1.0;
    if (fadeAlpha > 0) {
      ctx.fillStyle = `rgba(4,7,8,${clamp(fadeAlpha, 0, 1).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function createAmbientAudioStream(durationSec, chord) {
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      const ac = new AudioCtx();
      const dest = ac.createMediaStreamDestination();

      const master = ac.createGain();
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, ac.currentTime);
      filter.frequency.linearRampToValueAtTime(880, ac.currentTime + durationSec * 0.55);
      filter.frequency.linearRampToValueAtTime(280, ac.currentTime + durationSec);

      master.gain.setValueAtTime(0.0001, ac.currentTime);
      master.gain.linearRampToValueAtTime(0.14, ac.currentTime + 1.8);
      master.gain.setValueAtTime(0.14, ac.currentTime + Math.max(2, durationSec - 2.0));
      master.gain.linearRampToValueAtTime(0.0001, ac.currentTime + durationSec);

      filter.connect(master);
      master.connect(dest);

      const oscs = (chord || [110, 164.81, 220]).map((freq, idx) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, ac.currentTime);
        osc.detune.setValueAtTime((idx - 1.5) * 6, ac.currentTime);
        g.gain.value = 0.25 / (idx + 1);
        osc.connect(g);
        g.connect(filter);
        osc.start();
        osc.stop(ac.currentTime + durationSec + 0.3);
        return osc;
      });

      return {
        stream: dest.stream,
        cleanup: () => {
          try { oscs.forEach((o) => o.stop()); } catch {}
          try { ac.close(); } catch {}
        }
      };
    } catch {
      return null;
    }
  }

  function pickSupportedMimeType(hasAudio) {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = hasAudio
      ? [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm'
        ]
      : [
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm'
        ];
    for (const m of candidates) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
    }
    return '';
  }

  async function renderTextToVideo(options) {
    const prompt = String(options.prompt || 'Cinematic scene').trim();
    const durationSec = Math.max(15, Number(options.durationSec || 15));
    const W = Number(options.width || 1280);
    const H = Number(options.height || 720);
    const fps = Number(options.fps || 30);
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
    const previewCanvas = options.previewCanvas || null;

    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Your browser does not support MediaRecorder video export. Please use Chrome, Edge, or Firefox.');
    }

    onProgress('Analyzing prompt & preparing 3-act 15s HD storyboard...');
    const analysis = analyzePrompt(prompt);
    const seed = hashString(prompt);
    const rng = createRng(seed);
    const loadedImgs = await loadImages(options.keyframes || []);
    const hasAiFrames = loadedImgs.length > 0;

    // Main render canvas (reuse previewCanvas directly so user watches live filming!)
    const canvas = previewCanvas || document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { alpha: false });

    // Offscreen scratch buffer for smooth cross-dissolve transitions between Acts
    const scratch = document.createElement('canvas');
    scratch.width = W;
    scratch.height = H;
    const sCtx = scratch.getContext('2d', { alpha: false });

    const particles = createParticles(analysis.fx === 'rain' ? 160 : 95, analysis.fx, W, H, rng);
    const geom = createWorldGeometry(seed, W, H);
    const grainPattern = createGrainPattern(ctx);

    const videoStream = canvas.captureStream(fps);
    const audioRig = createAmbientAudioStream(durationSec, analysis.palette.chord);
    const combinedTracks = [...videoStream.getVideoTracks()];
    if (audioRig && audioRig.stream) {
      combinedTracks.push(...audioRig.stream.getAudioTracks());
    }
    const recordStream = new MediaStream(combinedTracks);

    const mimeType = pickSupportedMimeType(Boolean(audioRig));
    const recorderOpts = { videoBitsPerSecond: 5000000 };
    if (mimeType) recorderOpts.mimeType = mimeType;

    const recorder = new MediaRecorder(recordStream, recorderOpts);
    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const actDur = durationSec / 3; // 5.0 seconds per act
    const transDur = 0.85;

    return new Promise((resolve, reject) => {
      recorder.onerror = (ev) => {
        if (audioRig) audioRig.cleanup();
        reject(new Error((ev && ev.error && ev.error.message) || 'Video recording failed.'));
      };

      recorder.onstop = () => {
        if (audioRig) audioRig.cleanup();
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        if (!blob.size) {
          reject(new Error('Recorded video was empty.'));
          return;
        }
        resolve({
          url: URL.createObjectURL(blob),
          mimeType: blob.type,
          durationSec,
          usedAiKeyframes: hasAiFrames,
          keyframeCount: loadedImgs.length
        });
      };

      recorder.start(250);
      const startMs = performance.now();
      let lastMs = startMs;
      let lastUiUpdate = 0;

      function renderScene(targetCtx, actIdx, actProg, t) {
        if (hasAiFrames) {
          const img = loadedImgs[actIdx % loadedImgs.length];
          drawAiKeyframeShot(targetCtx, img, W, H, actIdx, actProg, t, analysis.highEnergy);
        } else {
          drawProceduralWorld(targetCtx, W, H, t, actIdx, actProg, analysis, geom);
        }
      }

      function tick(nowMs) {
        const elapsedSec = (nowMs - startMs) / 1000;
        const dt = clamp((nowMs - lastMs) / 1000, 0.001, 0.06);
        lastMs = nowMs;

        if (elapsedSec >= durationSec) {
          onProgress('Finalizing 15.0s HD video file...');
          try { recorder.stop(); } catch {}
          return;
        }

        const actIndex = Math.min(2, Math.floor(elapsedSec / actDur));
        const actTime = elapsedSec - actIndex * actDur;
        const actProgress = clamp(actTime / actDur, 0, 1);

        // Draw primary act
        renderScene(ctx, actIndex, actProgress, elapsedSec);

        // Smooth cinematic cross-dissolve + warm light-leak transition into next act
        if (actIndex < 2 && actTime > actDur - transDur) {
          const blend = easeInOutCubic(clamp((actTime - (actDur - transDur)) / transDur, 0, 1));
          renderScene(sCtx, actIndex + 1, blend * 0.08, elapsedSec);
          ctx.save();
          ctx.globalAlpha = blend;
          ctx.drawImage(scratch, 0, 0);
          // Warm anamorphic light-leak flash peaking at midpoint of dissolve
          const flash = Math.sin(blend * Math.PI) * 0.28;
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = flash;
          const lg = ctx.createLinearGradient(0, 0, W, H);
          lg.addColorStop(0, analysis.palette.accent1);
          lg.addColorStop(0.5, '#ffffff');
          lg.addColorStop(1, analysis.palette.accent2);
          ctx.fillStyle = lg;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }

        // Atmospheric particles, god rays, grain, vignette, cinema bars & fades
        drawAtmosphereAndPostFX(ctx, W, H, elapsedSec, dt, durationSec, analysis, particles, geom, grainPattern);

        if (nowMs - lastUiUpdate > 200) {
          lastUiUpdate = nowMs;
          const modeLabel = hasAiFrames ? 'AI Multi-Shot' : 'Cinematic Engine';
          onProgress(
            `Filming 15s HD Video (${modeLabel}) • Act ${actIndex + 1}/3 • ${elapsedSec.toFixed(1)}s / ${durationSec.toFixed(0)}s`
          );
        }

        requestAnimationFrame(tick);
      }

      requestAnimationFrame(tick);
    });
  }

  global.RogVideoEngine = {
    renderTextToVideo,
    analyzePrompt
  };
})(window);
