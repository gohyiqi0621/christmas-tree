window.XmasTree = window.XmasTree || {};

(function (ns) {
  const {
    TAU, TREE, T, CAM_STATE,
    clamp, lerp, smoothstep, easeInOutCubic, mulberry32,
    getSpiralPath, pineRadiusAt,
  } = ns.cfg;

  let gl = null;
  let treeProg = null, dustProg = null, ribbonProg = null;
  let brightProg = null, blurProg = null, compProg = null;
  let treeVao = null, treeCount = 0;
  let dustVao = null, dustCount = 0;
  let ribbonVao = null, ribbonVertCount = 0;
  let emptyVao = null;

  const fbo = {
    w: 1, h: 1, bw: 1, bh: 1,
    sceneFB: null, sceneTex: null,
    bloomA_FB: null, bloomA_Tex: null,
    bloomB_FB: null, bloomB_Tex: null,
  };

  function makeVao(attribs) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (let i = 0; i < attribs.length; i++) {
      const a = attribs[i];
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, a.data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(a.loc);
      gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    return vao;
  }

  function createColorTarget(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return { fb, tex };
  }

  function rebuildFramebuffers(w, h) {
    [fbo.sceneTex, fbo.bloomA_Tex, fbo.bloomB_Tex].forEach(t => t && gl.deleteTexture(t));
    [fbo.sceneFB, fbo.bloomA_FB, fbo.bloomB_FB].forEach(b => b && gl.deleteFramebuffer(b));

    fbo.w = Math.max(2, w);
    fbo.h = Math.max(2, h);
    fbo.bw = Math.max(2, Math.floor(w * 0.5));
    fbo.bh = Math.max(2, Math.floor(h * 0.5));

    const sc = createColorTarget(fbo.w, fbo.h);
    const bA = createColorTarget(fbo.bw, fbo.bh);
    const bB = createColorTarget(fbo.bw, fbo.bh);
    fbo.sceneFB = sc.fb; fbo.sceneTex = sc.tex;
    fbo.bloomA_FB = bA.fb; fbo.bloomA_Tex = bA.tex;
    fbo.bloomB_FB = bB.fb; fbo.bloomB_Tex = bB.tex;
  }

  function sampleRibbonCurve(f) {
    const turns = 3.4;
    const y = lerp(0.18, TREE.height - 0.14, f);
    const envR = pineRadiusAt(f);
    const r = envR * 1.005 + 0.02;
    const angle = f * turns * TAU - Math.PI * 0.42;
    return [Math.cos(angle) * r, y, Math.sin(angle) * r];
  }

  function buildTreeParticles() {
    const rand = mulberry32(20261225);
    // 94,000 GPU particles: 30,000 plush warm sakura tufts + 62,000 fine snow needles (extra dense skirt!) + 2,000 fairy/glints
    const bodyCount = 30000;
    const frostCount = 62000;
    const accentCount = 2000;
    const total = bodyCount + frostCount + accentCount;
    treeCount = total;

    const treePos = new Float32Array(total * 3);
    const discPos = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const meta = new Float32Array(total * 4);
    const boughWaves = 9.5;

    for (let i = 0; i < total; i++) {
      const kind = i < bodyCount ? 0.0 : i < bodyCount + frostCount ? 1.0 : 2.0;
      const isFairy = kind > 1.5 && (i - bodyCount - frostCount) < 760;

      // Extra plush density along the bottom snowy skirt (first 6,000 frost needles cushion the bottom 14%!)
      const isSkirtBoost = kind === 1.0 && (i - bodyCount) < 6000;
      const u = isSkirtBoost ? (1.0 - Math.pow(rand(), 1.3) * 0.14) : Math.pow(rand(), 0.63);
      const hFrac = clamp(1.0 - u, 0.0, 0.996);

      const wavePhase = hFrac * boughWaves;
      let inWave = wavePhase - Math.floor(wavePhase);
      if (kind === 1.0 && !isSkirtBoost && rand() < 0.45) {
        inWave = Math.pow(inWave, 1.45);
      }
      const boughH = (Math.floor(wavePhase) + inWave) / boughWaves;

      const boughFlare = 0.78 + 0.26 * Math.pow(1.0 - inWave, 0.68);
      const branches = Math.round(lerp(15, 6, boughH));
      const angle = rand() * TAU;
      const boughSector = angle * branches + Math.floor(wavePhase) * 1.7;
      const frondScallop = 0.88 + 0.12 * Math.cos(boughSector);

      const maxR = pineRadiusAt(boughH) * boughFlare * frondScallop;
      const radial = kind < 0.5
        ? Math.pow(rand(), 0.50)
        : kind < 1.5
          ? (isSkirtBoost ? Math.pow(rand(), 0.52) : (0.20 + 0.80 * Math.pow(rand(), 0.34)))
          : (0.70 + 0.30 * Math.pow(rand(), 0.5));
      const r = radial * maxR;

      const droop = Math.pow(radial, 1.55) * lerp(0.32, 0.04, boughH);
      const fluffY = (rand() - 0.5) * lerp(0.14, 0.035, boughH);
      const y = clamp(0.07 + boughH * (TREE.height - 0.07) - droop + fluffY, 0.03, TREE.height + 0.02);

      treePos[i * 3 + 0] = Math.cos(angle) * r;
      treePos[i * 3 + 1] = y;
      treePos[i * 3 + 2] = Math.sin(angle) * r;

      const arm = Math.floor(rand() * 3);
      const dRad = Math.pow(rand(), 0.58) * 4.05;
      const dAng = (arm / 3) * TAU + dRad * 0.92 + (rand() - 0.5) * 2.0;
      const edgeThin = 1.0 - (dRad / 4.05) * 0.72;
      discPos[i * 3 + 0] = Math.cos(dAng) * dRad;
      discPos[i * 3 + 1] = 1.28 + (rand() - 0.5) * 0.50 * edgeThin;
      discPos[i * 3 + 2] = Math.sin(dAng) * dRad * 0.40;

      // Warmer, more romantic Sakura-Blush & Peach-Snow palette (less cold mauve-purple!)
      const boughShadow = smoothstep(0.95, 0.15, inWave);
      const frostCrest = smoothstep(0.40, 0.95, radial * 0.65 + boughShadow * 0.45);
      const innerWarmth = smoothstep(0.55, 0.05, radial) * 0.36;

      let cr, cg, cb;
      if (kind < 0.5) {
        cr = lerp(0.38, 1.00, boughShadow) + innerWarmth * 0.28;
        cg = lerp(0.10, 0.58, boughShadow) + innerWarmth * 0.18;
        cb = lerp(0.20, 0.75, boughShadow) + innerWarmth * 0.16;
        cr = clamp(lerp(cr, 1.00, frostCrest * 0.70), 0, 1);
        cg = clamp(lerp(cg, 0.91, frostCrest * 0.70), 0, 1);
        cb = clamp(lerp(cb, 0.94, frostCrest * 0.70), 0, 1);
      } else if (kind < 1.5) {
        const snowWhite = rand() < (0.38 + frostCrest * 0.38);
        if (snowWhite) {
          cr = 1.0;
          cg = lerp(0.91, 0.99, rand());
          cb = lerp(0.94, 0.99, rand());
        } else {
          const mp = rand();
          cr = 1.0;
          cg = lerp(0.54, 0.86, mp * 0.5 + frostCrest * 0.5);
          cb = lerp(0.72, 0.91, mp * 0.5 + frostCrest * 0.5);
        }
      } else if (isFairy) {
        // Warm romantic candlelight champagne-gold fairy lights!
        const gold = rand() < 0.78;
        cr = 1.0;
        cg = gold ? lerp(0.80, 0.92, rand()) : lerp(0.70, 0.84, rand());
        cb = gold ? lerp(0.42, 0.62, rand()) : lerp(0.82, 0.92, rand());
      } else {
        cr = 1.0; cg = 0.94; cb = 0.98;
      }

      colors[i * 3 + 0] = cr;
      colors[i * 3 + 1] = cg;
      colors[i * 3 + 2] = cb;

      const ptSize = kind < 0.5
        ? lerp(6.2, 3.4, boughH) * (0.75 + rand() * 0.45)
        : kind < 1.5
          ? (0.82 + Math.pow(rand(), 1.9) * 1.05)
          : isFairy
            ? (4.0 + rand() * 2.8)
            : (1.8 + rand() * 1.8);

      const phaseVal = isFairy ? rand() * 0.37 : (0.39 + rand() * 0.61);
      meta[i * 4 + 0] = ptSize;
      meta[i * 4 + 1] = phaseVal;
      meta[i * 4 + 2] = clamp(boughH * 0.80 + rand() * 0.20, 0, 1);
      meta[i * 4 + 3] = kind;
    }

    treeVao = makeVao([
      { loc: 0, size: 3, data: treePos },
      { loc: 1, size: 3, data: discPos },
      { loc: 2, size: 3, data: colors },
      { loc: 3, size: 4, data: meta },
    ]);
  }

  function buildDustSystem() {
    const rand = mulberry32(991225);
    const snowCount = 3000;
    const floorCount = 3200;
    const starCount = 1500;
    const ribbonSparkCount = 1600;
    const skyStarCount = 2400; // True Alpine Winter Starry Sky + Milky Way Band (星空!)
    const emberCount = 75;     // Slow-rising warm golden-rose Christmas Eve wish embers!

    const total = snowCount + floorCount + starCount + ribbonSparkCount + skyStarCount + emberCount;
    dustCount = total;

    const pos = new Float32Array(total * 3);
    const aux = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    const meta = new Float32Array(total * 4);

    let k = 0;

    // Group 0: 3,000 Optical-DoF Falling PINK SNOW
    for (let i = 0; i < snowCount; i++, k++) {
      const layer = rand();
      let z, sz;
      if (layer < 0.14) {
        z = lerp(2.6, 5.4, rand());
        sz = lerp(1.7, 3.2, rand());
      } else if (layer < 0.58) {
        z = lerp(-2.2, 2.6, rand());
        sz = lerp(1.1, 2.2, rand());
      } else {
        z = lerp(-6.8, -2.2, rand());
        sz = lerp(0.8, 1.7, rand());
      }

      pos[k * 3 + 0] = (rand() - 0.5) * 16.5;
      pos[k * 3 + 1] = rand() * 8.8 - 1.0;
      pos[k * 3 + 2] = z;

      aux[k * 3 + 0] = rand();
      aux[k * 3 + 1] = 0.0;
      aux[k * 3 + 2] = 0.0;

      const cPick = rand();
      if (cPick < 0.44) {
        col[k * 3 + 0] = 1.0;
        col[k * 3 + 1] = lerp(0.62, 0.80, rand());
        col[k * 3 + 2] = lerp(0.80, 0.91, rand());
      } else if (cPick < 0.78) {
        col[k * 3 + 0] = 1.0;
        col[k * 3 + 1] = lerp(0.82, 0.93, rand());
        col[k * 3 + 2] = lerp(0.89, 0.96, rand());
      } else {
        col[k * 3 + 0] = 1.0;
        col[k * 3 + 1] = lerp(0.94, 0.99, rand());
        col[k * 3 + 2] = lerp(0.96, 1.00, rand());
      }

      meta[k * 4 + 0] = sz;
      meta[k * 4 + 1] = rand();
      meta[k * 4 + 2] = rand();
      meta[k * 4 + 3] = 0.0;
    }

    // Group 1: Extra-Lush Glowing Floor Snow Skirt Pool
    for (let i = 0; i < floorCount; i++, k++) {
      const a = rand() * TAU;
      const r = Math.pow(rand(), 0.66) * 2.95;
      const brightness = lerp(0.32, 0.015, r / 2.95);

      pos[k * 3 + 0] = Math.cos(a) * r;
      pos[k * 3 + 1] = 0.015 + (rand() - 0.5) * 0.025;
      pos[k * 3 + 2] = Math.sin(a) * r;

      const innerW = smoothstep(2.0, 0.18, r);
      const warmCenter = smoothstep(0.95, 0.1, r) * 0.35;
      col[k * 3 + 0] = 1.0;
      col[k * 3 + 1] = clamp(lerp(0.46, 0.88, innerW) + warmCenter * 0.12, 0, 1);
      col[k * 3 + 2] = clamp(lerp(0.74, 0.94, innerW) - warmCenter * 0.14, 0, 1);

      meta[k * 4 + 0] = 2.2 + rand() * 5.2;
      meta[k * 4 + 1] = rand();
      meta[k * 4 + 2] = brightness;
      meta[k * 4 + 3] = 1.0;
    }

    // Group 2: Delicate 1,500-particle 3D Crystalline Star Topper
    const spikes = 6;
    for (let i = 0; i < starCount; i++, k++) {
      let lx, ly, lz;
      const part = rand();
      if (part < 0.72) {
        const spIdx = Math.floor(rand() * spikes);
        const baseAng = (spIdx / spikes) * TAU + Math.PI * 0.5;
        const tRay = Math.pow(rand(), 0.72);
        const rayLen = spIdx % 2 === 0 ? 0.30 : 0.22;
        const width = (1.0 - tRay) * 0.072;
        const side = (rand() - 0.5) * 2.0 * width;
        const depth = (rand() - 0.5) * 2.0 * width * 0.85;
        const cosA = Math.cos(baseAng), sinA = Math.sin(baseAng);
        lx = cosA * (tRay * rayLen) - sinA * side;
        ly = sinA * (tRay * rayLen) + cosA * side;
        lz = depth;
      } else if (part < 0.88) {
        const dir = rand() < 0.5 ? 1 : -1;
        const tZ = Math.pow(rand(), 0.75);
        const w = (1.0 - tZ) * 0.06;
        lx = (rand() - 0.5) * 2.0 * w;
        ly = (rand() - 0.5) * 2.0 * w;
        lz = dir * tZ * 0.18;
      } else {
        const a = rand() * TAU, p = Math.acos(2 * rand() - 1);
        const rr = 0.08 + rand() * 0.24;
        lx = rr * Math.sin(p) * Math.cos(a);
        ly = rr * Math.cos(p);
        lz = rr * Math.sin(p) * Math.sin(a);
      }

      pos[k * 3 + 0] = lx;
      pos[k * 3 + 1] = ly;
      pos[k * 3 + 2] = lz;

      const sAng = rand() * TAU;
      const sRad = 0.15 + rand() * 0.85;
      aux[k * 3 + 0] = Math.cos(sAng) * sRad;
      aux[k * 3 + 1] = 4.2 + rand() * 0.9;
      aux[k * 3 + 2] = Math.sin(sAng) * sRad;

      const cPick = rand();
      if (cPick < 0.50) {
        col[k * 3 + 0] = 1.0; col[k * 3 + 1] = 0.96; col[k * 3 + 2] = 0.99;
      } else if (cPick < 0.76) {
        col[k * 3 + 0] = 1.0; col[k * 3 + 1] = 0.86; col[k * 3 + 2] = 0.58;
      } else {
        col[k * 3 + 0] = 1.0; col[k * 3 + 1] = 0.74; col[k * 3 + 2] = 0.88;
      }

      meta[k * 4 + 0] = 1.0 + Math.pow(rand(), 1.8) * 1.8;
      meta[k * 4 + 1] = rand();
      meta[k * 4 + 2] = rand();
      meta[k * 4 + 3] = 2.0;
    }

    // Group 3: 1,600 Feathered Ribbon Trailing Stardust Motes
    for (let i = 0; i < ribbonSparkCount; i++, k++) {
      const f = rand();
      const base = sampleRibbonCurve(f);
      const tailBoost = (f < 0.15 || f > 0.82) ? 1.8 : 1.0;
      const spread = lerp(0.11, 0.035, f) * tailBoost;
      pos[k * 3 + 0] = base[0] + (rand() - 0.5) * spread;
      pos[k * 3 + 1] = base[1] + (rand() - 0.5) * spread;
      pos[k * 3 + 2] = base[2] + (rand() - 0.5) * spread;

      col[k * 3 + 0] = 1.0;
      col[k * 3 + 1] = rand() > 0.42 ? 0.91 : 0.64;
      col[k * 3 + 2] = rand() > 0.42 ? 0.96 : 0.83;

      meta[k * 4 + 0] = 0.90 + Math.pow(rand(), 1.8) * 1.65;
      meta[k * 4 + 1] = rand();
      meta[k * 4 + 2] = f;
      meta[k * 4 + 3] = 3.0;
    }

    // Group 4: 2,400 Astronomical Winter Starry Night Sky + Tilted Milky Way Band (星空!)
    // Placed on a huge celestial dome (R = 26..34) so stars parallax authentically during 360° orbit!
    for (let i = 0; i < skyStarCount; i++, k++) {
      const inMilkyWay = i < skyStarCount * 0.42;
      let az, elev;
      if (inMilkyWay) {
        // Gentle diagonal Milky Way ribbon arcing high across the winter sky
        az = rand() * TAU;
        const bandElev = 0.24 + 0.34 * Math.sin(az - 0.8);
        const spread = (rand() + rand() - 1.0) * 0.18;
        elev = clamp(bandElev + spread, 0.02, 1.38);
      } else {
        az = rand() * TAU;
        elev = Math.asin(Math.pow(rand(), 0.72)); // rich density above horizon up to zenith
      }

      const R = 26.0 + rand() * 8.0;
      pos[k * 3 + 0] = Math.cos(elev) * Math.cos(az) * R;
      pos[k * 3 + 1] = Math.sin(elev) * R + 0.8;
      pos[k * 3 + 2] = Math.cos(elev) * Math.sin(az) * R;

      // Astronomical star colors: diamond white, crisp ice-blue, warm golden starlight, delicate rose
      const temp = rand();
      if (temp < 0.46) {
        col[k * 3 + 0] = 0.96; col[k * 3 + 1] = 0.98; col[k * 3 + 2] = 1.00;
      } else if (temp < 0.74) {
        col[k * 3 + 0] = 0.78; col[k * 3 + 1] = 0.89; col[k * 3 + 2] = 1.00; // crisp blue-white star
      } else if (temp < 0.92) {
        col[k * 3 + 0] = 1.00; col[k * 3 + 1] = 0.90; col[k * 3 + 2] = 0.74; // warm champagne star
      } else {
        col[k * 3 + 0] = 1.00; col[k * 3 + 1] = 0.80; col[k * 3 + 2] = 0.90; // faint rose star
      }

      // Realistic winter constellation star magnitudes: rich crisp starry dome + glowing Milky Way ribbon!
      const isHero = !inMilkyWay && rand() < 0.12;
      const sz = isHero ? (2.8 + rand() * 2.2) : inMilkyWay ? (1.35 + rand() * 1.45) : (1.3 + Math.pow(rand(), 1.9) * 1.9);
      const bright = isHero ? (0.92 + rand() * 0.08) : inMilkyWay ? (0.48 + rand() * 0.45) : (0.50 + rand() * 0.48);

      meta[k * 4 + 0] = sz;
      meta[k * 4 + 1] = rand();
      meta[k * 4 + 2] = bright;
      meta[k * 4 + 3] = 4.0;
    }

    // Group 5: 75 Slow-Rising Warm Golden-Rose Christmas Eve Wish Embers drifting around the tree!
    for (let i = 0; i < emberCount; i++, k++) {
      aux[k * 3 + 0] = rand() * TAU;        // starting orbit angle
      aux[k * 3 + 1] = 1.15 + rand() * 1.65; // starting orbit radius
      aux[k * 3 + 2] = 0.0;

      const warmGold = rand() < 0.65;
      col[k * 3 + 0] = 1.0;
      col[k * 3 + 1] = warmGold ? lerp(0.82, 0.94, rand()) : lerp(0.66, 0.84, rand());
      col[k * 3 + 2] = warmGold ? lerp(0.48, 0.68, rand()) : lerp(0.84, 0.94, rand());

      meta[k * 4 + 0] = 2.4 + rand() * 2.8;
      meta[k * 4 + 1] = rand();
      meta[k * 4 + 2] = rand();
      meta[k * 4 + 3] = 5.0;
    }

    dustVao = makeVao([
      { loc: 0, size: 3, data: pos },
      { loc: 1, size: 3, data: aux },
      { loc: 2, size: 3, data: col },
      { loc: 3, size: 4, data: meta },
    ]);
  }

  function buildRibbonMesh() {
    const segs = 360;
    const verts = (segs + 1) * 2;
    ribbonVertCount = verts;

    const centers = new Float32Array(verts * 3);
    const tangents = new Float32Array(verts * 3);
    const uvs = new Float32Array(verts * 2);

    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const p = sampleRibbonCurve(f);
      const pNext = sampleRibbonCurve(Math.min(1, f + 0.002));
      const pPrev = sampleRibbonCurve(Math.max(0, f - 0.002));
      let tx = pNext[0] - pPrev[0];
      let ty = pNext[1] - pPrev[1];
      let tz = pNext[2] - pPrev[2];
      const len = Math.hypot(tx, ty, tz) || 1;
      tx /= len; ty /= len; tz /= len;

      for (let side = 0; side < 2; side++) {
        const idx = i * 2 + side;
        centers[idx * 3 + 0] = p[0];
        centers[idx * 3 + 1] = p[1];
        centers[idx * 3 + 2] = p[2];
        tangents[idx * 3 + 0] = tx;
        tangents[idx * 3 + 1] = ty;
        tangents[idx * 3 + 2] = tz;
        uvs[idx * 2 + 0] = f;
        uvs[idx * 2 + 1] = side === 0 ? -1.0 : 1.0;
      }
    }

    ribbonVao = makeVao([
      { loc: 0, size: 3, data: centers },
      { loc: 1, size: 3, data: tangents },
      { loc: 2, size: 2, data: uvs },
    ]);
  }

  function initGL(canvas) {
    gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not supported in this browser.');

    const s = ns.shaders;
    treeProg = s.createProgram(gl, s.TREE_VS, s.TREE_FS);
    dustProg = s.createProgram(gl, s.DUST_VS, s.DUST_FS);
    ribbonProg = s.createProgram(gl, s.RIBBON_VS, s.RIBBON_FS);
    brightProg = s.createProgram(gl, s.QUAD_VS, s.BRIGHT_FS);
    blurProg = s.createProgram(gl, s.QUAD_VS, s.BLUR_FS);
    compProg = s.createProgram(gl, s.QUAD_VS, s.COMPOSITE_FS);

    emptyVao = gl.createVertexArray();
    buildTreeParticles();
    buildDustSystem();
    buildRibbonMesh();
  }

  function resizeGL(w, h) {
    if (!gl) return;
    rebuildFramebuffers(w, h);
  }

  function drawSceneToFBO(t, dpr) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.sceneFB);
    gl.viewport(0, 0, fbo.w, fbo.h);
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const vp = CAM_STATE.viewProj;
    const eye = CAM_STATE.eye;

    const scatterP = clamp((t - (T.SPIRAL_END - 0.12)) / (T.SCATTER_END - T.SPIRAL_END), 0, 1);
    const formP = clamp((t - T.GATHER_START) / (T.FORM_END - T.GATHER_START), 0, 1);
    const igniteP = clamp((t - T.IGNITE_START) / (T.FORM_END - T.IGNITE_START), 0, 1);
    const ribbonP = easeInOutCubic((t - T.RIBBON_START) / (T.RIBBON_END - T.RIBBON_START));
    const starP = clamp((t - T.STAR_START) / (T.STAR_END - T.STAR_START), 0, 1);
    const snowAlpha = 0.24 + 0.76 * smoothstep(T.GATHER_START, T.SNOW_FULL, t);
    const floorAlpha = smoothstep(T.IGNITE_START, T.FORM_END + 0.35, t);
    // Starry sky shines serenely from the very beginning and deepens warmly as camera pulls back!
    const skyStarsAlpha = 0.62 + 0.38 * smoothstep(1.5, 7.5, t);
    const spin = formP > 0 ? (t - T.GATHER_START) * 0.11 : 0;
    const burst = getSpiralPath(1);

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);

    // 1. Starry Night Sky (星空) + Optical-DoF Falling Pink Snow + Floor Pool + Rising Warm Embers
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(dustProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(dustProg, 'uViewProj'), false, vp);
    gl.uniform3f(gl.getUniformLocation(dustProg, 'uCamEye'), eye[0], eye[1], eye[2]);
    gl.uniform2f(gl.getUniformLocation(dustProg, 'uWind'), CAM_STATE.windX, CAM_STATE.windY);
    gl.uniform1f(gl.getUniformLocation(dustProg, 'uTime'), t);
    gl.uniform1f(gl.getUniformLocation(dustProg, 'uDpr'), dpr);
    gl.uniform1f(gl.getUniformLocation(dustProg, 'uSnowAlpha'), snowAlpha);
    gl.uniform1f(gl.getUniformLocation(dustProg, 'uFloorAlpha'), floorAlpha);
    gl.uniform1f(gl.getUniformLocation(dustProg, 'uStarProg'), 0.0);
    gl.uniform1f(gl.getUniformLocation(dustProg, 'uRibbonProg'), -1.0);
    gl.uniform1f(gl.getUniformLocation(dustProg, 'uSpin'), spin);
    gl.uniform1f(gl.getUniformLocation(dustProg, 'uWishPulse'), CAM_STATE.wishProgress);
    gl.uniform1f(gl.getUniformLocation(dustProg, 'uSkyStarsAlpha'), skyStarsAlpha);
    gl.bindVertexArray(dustVao);
    gl.drawArrays(gl.POINTS, 0, dustCount);

    // 2. 94,000-Particle Warm Sakura-Blush Pine Tree + Champagne Fairy Lights!
    if (scatterP > 0.005) {
      gl.useProgram(treeProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(treeProg, 'uViewProj'), false, vp);
      gl.uniform3f(gl.getUniformLocation(treeProg, 'uCamEye'), eye[0], eye[1], eye[2]);
      gl.uniform1f(gl.getUniformLocation(treeProg, 'uTime'), t);
      gl.uniform1f(gl.getUniformLocation(treeProg, 'uScatter'), scatterP);
      gl.uniform1f(gl.getUniformLocation(treeProg, 'uForm'), formP);
      gl.uniform1f(gl.getUniformLocation(treeProg, 'uIgnite'), igniteP);
      gl.uniform1f(gl.getUniformLocation(treeProg, 'uSpin'), spin);
      gl.uniform1f(gl.getUniformLocation(treeProg, 'uDpr'), dpr);
      gl.uniform1f(gl.getUniformLocation(treeProg, 'uWishPulse'), CAM_STATE.wishProgress);
      gl.uniform3f(gl.getUniformLocation(treeProg, 'uBurstOrigin'), burst.x, burst.y, burst.z);
      gl.bindVertexArray(treeVao);

      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(gl.getUniformLocation(treeProg, 'uPass'), 0.0);
      gl.drawArrays(gl.POINTS, 0, treeCount);

      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.uniform1f(gl.getUniformLocation(treeProg, 'uPass'), 1.0);
      gl.drawArrays(gl.POINTS, 0, treeCount);

      gl.uniform1f(gl.getUniformLocation(treeProg, 'uPass'), 2.0);
      gl.drawArrays(gl.POINTS, 0, treeCount);
    }

    // 3. Feathered Warm Silk Ribbon hugging the snow-laden pine
    if (ribbonP > 0.005) {
      gl.useProgram(ribbonProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(ribbonProg, 'uViewProj'), false, vp);
      gl.uniform3f(gl.getUniformLocation(ribbonProg, 'uCamEye'), eye[0], eye[1], eye[2]);
      gl.uniform1f(gl.getUniformLocation(ribbonProg, 'uSpin'), spin);
      gl.uniform1f(gl.getUniformLocation(ribbonProg, 'uProgress'), ribbonP);
      gl.uniform1f(gl.getUniformLocation(ribbonProg, 'uTime'), t);
      gl.uniform1f(gl.getUniformLocation(ribbonProg, 'uWidth'), 0.21);
      gl.bindVertexArray(ribbonVao);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, ribbonVertCount);
    }

    // 4. Feathered ribbon trailing stardust + Delicate 3D Crystalline Star Topper
    if (ribbonP > 0.005 || starP > 0.005) {
      gl.useProgram(dustProg);
      gl.uniform1f(gl.getUniformLocation(dustProg, 'uSnowAlpha'), 0.0);
      gl.uniform1f(gl.getUniformLocation(dustProg, 'uFloorAlpha'), 0.0);
      gl.uniform1f(gl.getUniformLocation(dustProg, 'uSkyStarsAlpha'), 0.0);
      gl.uniform1f(gl.getUniformLocation(dustProg, 'uStarProg'), starP);
      gl.uniform1f(gl.getUniformLocation(dustProg, 'uRibbonProg'), ribbonP > 0.005 ? ribbonP : -1.0);
      gl.bindVertexArray(dustVao);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, dustCount);
    }

    gl.bindVertexArray(null);
  }

  function runCinemaBloomPostProcess(t) {
    gl.disable(gl.BLEND);
    gl.bindVertexArray(emptyVao);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.bloomA_FB);
    gl.viewport(0, 0, fbo.bw, fbo.bh);
    gl.useProgram(brightProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fbo.sceneTex);
    gl.uniform1i(gl.getUniformLocation(brightProg, 'uTex'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(blurProg);
    const uDir = gl.getUniformLocation(blurProg, 'uDir');
    gl.uniform1i(gl.getUniformLocation(blurProg, 'uTex'), 0);

    for (let pass = 0; pass < 2; pass++) {
      const spread = pass === 0 ? 1.0 : 1.9;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.bloomB_FB);
      gl.bindTexture(gl.TEXTURE_2D, fbo.bloomA_Tex);
      gl.uniform2f(uDir, spread / fbo.bw, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.bloomA_FB);
      gl.bindTexture(gl.TEXTURE_2D, fbo.bloomB_Tex);
      gl.uniform2f(uDir, 0.0, spread / fbo.bh);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    const atmos = smoothstep(T.IGNITE_START - 0.5, T.FORM_END + 0.8, t);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, fbo.w, fbo.h);
    gl.useProgram(compProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fbo.sceneTex);
    gl.uniform1i(gl.getUniformLocation(compProg, 'uScene'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, fbo.bloomA_Tex);
    gl.uniform1i(gl.getUniformLocation(compProg, 'uBloom'), 1);
    gl.uniform1f(gl.getUniformLocation(compProg, 'uAtmos'), atmos);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
  }

  function renderGL(t, dpr) {
    if (!gl) return;
    drawSceneToFBO(t, dpr);
    runCinemaBloomPostProcess(t);
  }

  ns.glScene = {
    initGL,
    resizeGL,
    renderGL,
  };
})(window.XmasTree);
