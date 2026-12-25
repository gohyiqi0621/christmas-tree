window.XmasTree = window.XmasTree || {};

(function (ns) {
  const {
    TAU, TREE, T, CAM_STATE,
    clamp, lerp, smoothstep, easeOutCubic, easeInOutCubic, mulberry32,
    projectWorld, getSpiralPath,
  } = ns.cfg;

  const spiralSparks = [];
  const boxEmbers = [];
  const fgPinkSnow = [];
  const pointerSparks = [];

  function initFX() {
    const rand = mulberry32(314159);

    spiralSparks.length = 0;
    for (let i = 0; i < 280; i++) {
      spiralSparks.push({
        f: rand(),
        dx: (rand() - 0.5) * 0.25,
        dy: -0.02 - rand() * 0.28,
        dz: (rand() - 0.5) * 0.25,
        r: 0.6 + Math.pow(rand(), 1.9) * 2.1,
        phase: rand() * TAU,
        isStar: rand() > 0.65,
        gold: rand() < 0.28,
      });
    }

    boxEmbers.length = 0;
    for (let i = 0; i < 42; i++) {
      boxEmbers.push({
        delay: rand() * 1.1,
        vx: (rand() - 0.5) * 0.65,
        vy: 0.55 + rand() * 1.15,
        vz: (rand() - 0.5) * 0.45,
        r: 1.0 + rand() * 2.2,
        phase: rand() * TAU,
        gold: rand() < 0.50,
      });
    }

    fgPinkSnow.length = 0;
    for (let i = 0; i < 28; i++) {
      fgPinkSnow.push({
        xFrac: rand(),
        yOffset: rand(),
        speed: 0.032 + rand() * 0.038,
        swayAmp: 0.010 + rand() * 0.018,
        swayFreq: 0.42 + rand() * 0.54,
        size: 2.8 + rand() * 3.8,
        phase: rand() * TAU,
        rotSpeed: (rand() - 0.5) * 0.55,
        alpha: 0.28 + rand() * 0.30,
        pinkTone: rand(),
      });
    }

    pointerSparks.length = 0;
  }

  function addPointerSpark(x, y, vx, vy) {
    if (pointerSparks.length > 52) pointerSparks.shift();
    pointerSparks.push({
      x, y,
      vx: vx * 0.14 + (Math.random() - 0.5) * 18,
      vy: vy * 0.14 - 8 - Math.random() * 18,
      life: 0,
      maxLife: 0.55 + Math.random() * 0.45,
      r: 1.4 + Math.random() * 2.2,
      gold: Math.random() < 0.36,
    });
  }

  function drawDiamondSpark(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 2.3);
    ctx.lineTo(x + r * 0.40, y - r * 0.40);
    ctx.lineTo(x + r * 2.3, y);
    ctx.lineTo(x + r * 0.40, y + r * 0.40);
    ctx.lineTo(x, y + r * 2.3);
    ctx.lineTo(x - r * 0.40, y + r * 0.40);
    ctx.lineTo(x - r * 2.3, y);
    ctx.lineTo(x - r * 0.40, y - r * 0.40);
    ctx.closePath();
    ctx.fill();
  }

  function drawTinySnowflake(ctx, x, y, r, rot, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.75, r * 0.13);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, -r);
      ctx.moveTo(0, -r * 0.56); ctx.lineTo(r * 0.28, -r * 0.78);
      ctx.moveTo(0, -r * 0.56); ctx.lineTo(-r * 0.28, -r * 0.78);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 0. Occasional Delicate Winter Shooting Star (流星) across the upper Starry Sky!
  function drawShootingStars(ctx, t) {
    if (t < 3.0) return;
    const W = CAM_STATE.viewW;
    const H = CAM_STATE.viewH;
    const meteors = [
      { period: 9.2, offset: 1.5, x0: 0.78, y0: 0.08, dx: -0.22, dy: 0.11, dur: 0.95 },
      { period: 13.4, offset: 6.8, x0: 0.26, y0: 0.12, dx: 0.18, dy: 0.09, dur: 0.85 },
    ];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < meteors.length; i++) {
      const m = meteors[i];
      const local = (t + m.offset) % m.period;
      if (local > m.dur) continue;
      const p = local / m.dur;
      const headP = easeOutCubic(p);
      const tailP = clamp(headP - 0.34 * Math.sin(p * Math.PI), 0, 1);
      const fade = Math.sin(p * Math.PI);

      const hx = (m.x0 + m.dx * headP) * W;
      const hy = (m.y0 + m.dy * headP) * H;
      const tx = (m.x0 + m.dx * tailP) * W;
      const ty = (m.y0 + m.dy * tailP) * H;

      const grad = ctx.createLinearGradient(tx, ty, hx, hy);
      grad.addColorStop(0, 'rgba(255, 224, 240, 0)');
      grad.addColorStop(0.65, `rgba(255, 232, 212, ${0.42 * fade})`);
      grad.addColorStop(1, `rgba(255, 255, 255, ${0.92 * fade})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      drawDiamondSpark(ctx, hx, hy, 2.6 * fade, `rgba(255, 252, 245, ${0.95 * fade})`);
    }
    ctx.restore();
  }

  // 1. Soft Reflective Midnight-Ice Floor & Shimmering Warm Pink Tree Reflection
  function drawReflectiveFloor(ctx, t) {
    const lit = smoothstep(T.IGNITE_START, T.FORM_END + 0.35, t);
    if (lit <= 0.01) return;

    const base = projectWorld(0, 0.01, 0);
    const rxPool = base.pxPerWorld * 3.25;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    ctx.save();
    ctx.translate(base.x, base.y + 4);
    ctx.scale(1, 0.16);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, rxPool);
    g.addColorStop(0, `rgba(255, 238, 228, ${0.46 * lit})`);
    g.addColorStop(0.28, `rgba(255, 148, 200, ${0.30 * lit})`);
    g.addColorStop(0.66, `rgba(185, 58, 128, ${0.11 * lit})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rxPool, 0, TAU);
    ctx.fill();
    ctx.restore();

    const bands = 18;
    const maxDrop = base.pxPerWorld * 0.92;
    for (let i = 0; i < bands; i++) {
      const f = i / bands;
      const y = base.y + 4 + f * maxDrop;
      const halfW = lerp(base.pxPerWorld * 1.80, base.pxPerWorld * 0.28, f)
                  * (0.94 + 0.06 * Math.sin(t * 1.8 + i * 0.9));
      const shift = Math.sin(t * 2.1 + i * 0.75) * (2 + f * 6);
      const a = (1 - f) * (1 - f) * 0.15 * lit * (0.78 + 0.22 * Math.sin(t * 2.6 + i));
      const rg = ctx.createLinearGradient(base.x - halfW + shift, y, base.x + halfW + shift, y);
      rg.addColorStop(0, 'rgba(255, 128, 188, 0)');
      rg.addColorStop(0.32, `rgba(255, 144, 198, ${a})`);
      rg.addColorStop(0.5, `rgba(255, 234, 224, ${a * 1.45})`);
      rg.addColorStop(0.68, `rgba(255, 144, 198, ${a})`);
      rg.addColorStop(1, 'rgba(255, 128, 188, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(base.x - halfW + shift, y, halfW * 2, 2.5);
    }

    ctx.restore();
  }

  function isFrontFacing(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
  }

  function fillQuad(ctx, a, b, c, d, fillStyle, strokeStyle, lineW) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath();
    if (fillStyle) { ctx.fillStyle = fillStyle; ctx.fill(); }
    if (strokeStyle) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineW || 0.85; ctx.stroke(); }
  }

  // 2. Translucent Frosted-Crystal Lantern Gift Box (replaces fake opaque sticker with glowing glass & starlight!)
  function drawCrystalGiftBox(ctx, t) {
    const discDip = smoothstep(T.SPIRAL_END, T.SPIRAL_END + 0.45, t) * (1 - smoothstep(T.IGNITE_START, T.FORM_END, t));
    const lit = smoothstep(T.IGNITE_START, T.FORM_END, t);
    const openUp = easeOutCubic((t - T.OPEN) / 0.55);
    const closeDown = smoothstep(T.SPIRAL_END - 0.2, T.SPIRAL_END + 0.6, t);
    const openAmount = clamp(openUp * (1.0 - closeDown), 0, 1);

    const anticipate = smoothstep(0.45, T.OPEN, t) * (1.0 - smoothstep(T.OPEN, T.OPEN + 0.2, t));
    const shakeX = anticipate * Math.sin(t * 28.0) * 0.007;

    const alpha = clamp(1.0 - discDip * 0.90, 0.10, 1.0);
    if (alpha <= 0.02) return;

    const yaw = 0.56;
    const hw = 0.185;
    const bh = 0.240;
    const lw = 0.200;
    const lh = 0.066;
    const rw = 0.036;
    const boxZ = 0.42;

    function bodyPt(lx, ly, lz) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return projectWorld(lx * c - lz * s + shakeX, ly, lx * s + lz * c + boxZ);
    }

    const hingeAngle = openAmount * 0.88;
    const lidLift = openAmount * 0.065;
    function lidPt(lx, ly, lz) {
      const py = ly - bh;
      const pz = lz + lw;
      const ch = Math.cos(hingeAngle), sh = Math.sin(hingeAngle);
      const ry = py * ch + pz * sh + bh + lidLift;
      const rz = -py * sh + pz * ch - lw;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return projectWorld(lx * c - rz * s + shakeX, ry, lx * s + rz * c + boxZ);
    }

    const coreCenter = bodyPt(0, bh * 0.55, 0);
    const basePt = bodyPt(0, 0.01, 0);
    const candlePulse = 0.86 + 0.14 * Math.sin(t * 2.8);

    ctx.save();
    ctx.globalAlpha = alpha;

    // A) Warm mirrored lantern puddle reflected softly on the midnight ice directly below the crystal box!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(basePt.x, basePt.y + 4);
    ctx.scale(1, 0.28);
    const refR = basePt.pxPerWorld * 0.58;
    const refGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, refR);
    const glowLvl = lerp(0.32, 0.72, Math.max(lit, openAmount)) * candlePulse;
    refGrad.addColorStop(0, `rgba(255, 232, 198, ${0.65 * glowLvl})`);
    refGrad.addColorStop(0.42, `rgba(255, 148, 202, ${0.32 * glowLvl})`);
    refGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = refGrad;
    ctx.beginPath();
    ctx.arc(0, 0, refR, 0, TAU);
    ctx.fill();
    ctx.restore();

    // B) Back-facing translucent frosted glass walls (gives authentic hollow 3D crystal depth!)
    const bodyFaces = [
      { pts: [bodyPt(-hw, 0, hw), bodyPt(hw, 0, hw), bodyPt(hw, bh, hw), bodyPt(-hw, bh, hw)],
        rib: [bodyPt(-rw, 0, hw + 0.001), bodyPt(rw, 0, hw + 0.001), bodyPt(rw, bh, hw + 0.001), bodyPt(-rw, bh, hw + 0.001)], bright: true },
      { pts: [bodyPt(hw, 0, hw), bodyPt(hw, 0, -hw), bodyPt(hw, bh, -hw), bodyPt(hw, bh, hw)],
        rib: [bodyPt(hw + 0.001, 0, rw), bodyPt(hw + 0.001, 0, -rw), bodyPt(hw + 0.001, bh, -rw), bodyPt(hw + 0.001, bh, rw)], bright: false },
      { pts: [bodyPt(hw, 0, -hw), bodyPt(-hw, 0, -hw), bodyPt(-hw, bh, -hw), bodyPt(hw, bh, -hw)],
        rib: [bodyPt(rw, 0, -hw - 0.001), bodyPt(-rw, 0, -hw - 0.001), bodyPt(-rw, bh, -hw - 0.001), bodyPt(rw, bh, -hw - 0.001)], bright: false },
      { pts: [bodyPt(-hw, 0, -hw), bodyPt(-hw, 0, hw), bodyPt(-hw, bh, hw), bodyPt(-hw, bh, -hw)],
        rib: [bodyPt(-hw - 0.001, 0, -rw), bodyPt(-hw - 0.001, 0, rw), bodyPt(-hw - 0.001, bh, rw), bodyPt(-hw - 0.001, bh, -rw)], bright: true },
    ];

    // Draw back faces first with faint translucent glass tint
    for (let i = 0; i < bodyFaces.length; i++) {
      const f = bodyFaces[i];
      if (isFrontFacing(f.pts[0], f.pts[1], f.pts[2])) continue;
      fillQuad(ctx, f.pts[0], f.pts[1], f.pts[2], f.pts[3],
        `rgba(255, 210, 232, ${lerp(0.04, 0.08, lit)})`,
        `rgba(255, 224, 240, ${lerp(0.10, 0.18, lit)})`, 0.6);
    }

    // C) Warm Golden-Rose Starlight Candle Core glowing INSIDE the crystal box!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const innerR = coreCenter.pxPerWorld * lerp(0.36, 0.56, Math.max(lit, openAmount));
    const innerG = ctx.createRadialGradient(coreCenter.x, coreCenter.y, 1, coreCenter.x, coreCenter.y, innerR);
    const coreInten = lerp(0.55, 0.92, Math.max(lit * 0.85, openAmount)) * candlePulse;
    innerG.addColorStop(0, `rgba(255, 252, 236, ${coreInten})`);
    innerG.addColorStop(0.32, `rgba(255, 210, 162, ${0.62 * coreInten})`);
    innerG.addColorStop(0.68, `rgba(255, 128, 192, ${0.28 * coreInten})`);
    innerG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = innerG;
    ctx.beginPath();
    ctx.arc(coreCenter.x, coreCenter.y, innerR, 0, TAU);
    ctx.fill();
    ctx.restore();

    // D) Volumetric golden-pink god-rays & rising embers erupting when the crystal lid swings open!
    if (openAmount > 0.02) {
      const core = bodyPt(0, bh + 0.01, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rays = [-0.46, -0.22, 0.0, 0.22, 0.46];
      for (let i = 0; i < rays.length; i++) {
        const ang = rays[i] + Math.sin(t * 2.2 + i) * 0.04;
        const len = core.pxPerWorld * (2.6 + (i % 2) * 1.1) * openAmount;
        const spread = core.pxPerWorld * (0.28 + Math.abs(rays[i]) * 0.32);
        const gx = core.x + Math.sin(ang) * len;
        const gy = core.y - Math.cos(ang) * len;
        const rg = ctx.createLinearGradient(core.x, core.y, gx, gy);
        rg.addColorStop(0, `rgba(255, 246, 224, ${0.55 * openAmount})`);
        rg.addColorStop(0.32, `rgba(255, 146, 202, ${0.26 * openAmount})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(core.x - 8, core.y); ctx.lineTo(core.x + 8, core.y);
        ctx.lineTo(gx + spread, gy); ctx.lineTo(gx - spread, gy);
        ctx.closePath();
        ctx.fill();
      }

      const openAge = Math.max(0, t - T.OPEN);
      for (let i = 0; i < boxEmbers.length; i++) {
        const e = boxEmbers[i];
        const age = openAge - e.delay;
        if (age < 0 || age > 2.2) continue;
        const ep = age / 2.2;
        const pt = bodyPt(e.vx * age + Math.sin(t * 3 + e.phase) * 0.04, bh + e.vy * age, e.vz * age);
        const ea = Math.sin(ep * Math.PI) * openAmount * 0.92;
        drawDiamondSpark(ctx, pt.x, pt.y, e.r * (1.1 - ep * 0.4), e.gold ? `rgba(255,224,150,${ea})` : `rgba(255,190,230,${ea})`);
      }
      ctx.restore();
    }

    // E) Front-facing Translucent Frosted Crystal Walls + Specular Glass Bevel + Silk-Light Ribbon Bands!
    for (let i = 0; i < bodyFaces.length; i++) {
      const f = bodyFaces[i];
      if (!isFrontFacing(f.pts[0], f.pts[1], f.pts[2])) continue;
      const g = ctx.createLinearGradient(f.pts[3].x, f.pts[3].y, f.pts[1].x, f.pts[1].y);
      const topA = lerp(0.14, 0.28, lit) * (f.bright ? 1.15 : 0.78);
      const botA = lerp(0.08, 0.22, lit) * (f.bright ? 1.10 : 0.72);
      g.addColorStop(0, `rgba(255, 240, 248, ${topA})`);
      g.addColorStop(0.55, `rgba(255, 198, 224, ${botA})`);
      g.addColorStop(1, `rgba(255, 224, 198, ${topA * 0.95})`);

      const bevelEdge = `rgba(255, 240, 248, ${lerp(0.38, 0.72, lit) * (f.bright ? 1.0 : 0.7)})`;
      fillQuad(ctx, f.pts[0], f.pts[1], f.pts[2], f.pts[3], g, bevelEdge, 1.0);

      // Luminous silk-light vertical ribbon band (semi-translucent glowing rose-pink!)
      const ribG = ctx.createLinearGradient(0, f.rib[3].y, 0, f.rib[0].y);
      ribG.addColorStop(0, `rgba(255, 148, 202, ${lerp(0.32, 0.56, lit) * (f.bright ? 1.0 : 0.72)})`);
      ribG.addColorStop(0.5, `rgba(255, 198, 226, ${lerp(0.24, 0.44, lit) * (f.bright ? 1.0 : 0.72)})`);
      ribG.addColorStop(1, `rgba(255, 128, 186, ${lerp(0.28, 0.50, lit) * (f.bright ? 1.0 : 0.72)})`);
      fillQuad(ctx, f.rib[0], f.rib[1], f.rib[2], f.rib[3], ribG, `rgba(255, 232, 244, ${lerp(0.18, 0.36, lit)})`, 0.5);
    }

    // F) Hinged 3D Frosted Crystal Lid + Crossed Luminous Silk Ribbon + Sparkling Crystal Bow!
    const ly0 = bh - 0.012, ly1 = ly0 + lh;
    const lidSides = [
      { pts: [lidPt(-lw, ly0, lw), lidPt(lw, ly0, lw), lidPt(lw, ly1, lw), lidPt(-lw, ly1, lw)],
        rib: [lidPt(-rw, ly0, lw + 0.001), lidPt(rw, ly0, lw + 0.001), lidPt(rw, ly1, lw + 0.001), lidPt(-rw, ly1, lw + 0.001)], bright: true },
      { pts: [lidPt(lw, ly0, lw), lidPt(lw, ly0, -lw), lidPt(lw, ly1, -lw), lidPt(lw, ly1, lw)],
        rib: [lidPt(lw + 0.001, ly0, rw), lidPt(lw + 0.001, ly0, -rw), lidPt(lw + 0.001, ly1, -rw), lidPt(lw + 0.001, ly1, rw)], bright: false },
      { pts: [lidPt(lw, ly0, -lw), lidPt(-lw, ly0, -lw), lidPt(-lw, ly1, -lw), lidPt(lw, ly1, -lw)],
        rib: [lidPt(rw, ly0, -lw - 0.001), lidPt(-rw, ly0, -lw - 0.001), lidPt(-rw, ly1, -lw - 0.001), lidPt(rw, ly1, -lw - 0.001)], bright: false },
      { pts: [lidPt(-lw, ly0, -lw), lidPt(-lw, ly0, lw), lidPt(-lw, ly1, lw), lidPt(-lw, ly1, -lw)],
        rib: [lidPt(-lw - 0.001, ly0, -rw), lidPt(-lw - 0.001, ly0, rw), lidPt(-lw - 0.001, ly1, rw), lidPt(-lw - 0.001, ly1, -rw)], bright: true },
    ];

    for (let i = 0; i < lidSides.length; i++) {
      const f = lidSides[i];
      if (!isFrontFacing(f.pts[0], f.pts[1], f.pts[2])) continue;
      fillQuad(ctx, f.pts[0], f.pts[1], f.pts[2], f.pts[3],
        `rgba(255, 236, 246, ${lerp(0.16, 0.30, lit) * (f.bright ? 1.0 : 0.72)})`,
        `rgba(255, 244, 250, ${lerp(0.42, 0.76, lit)})`, 0.9);
      fillQuad(ctx, f.rib[0], f.rib[1], f.rib[2], f.rib[3],
        `rgba(255, 148, 202, ${lerp(0.32, 0.56, lit) * (f.bright ? 1.0 : 0.75)})`);
    }

    const lTop = [lidPt(-lw, ly1, lw), lidPt(lw, ly1, lw), lidPt(lw, ly1, -lw), lidPt(-lw, ly1, -lw)];
    if (isFrontFacing(lTop[0], lTop[1], lTop[2])) {
      fillQuad(ctx, lTop[0], lTop[1], lTop[2], lTop[3],
        `rgba(255, 244, 250, ${lerp(0.20, 0.34, lit)})`,
        `rgba(255, 248, 252, ${lerp(0.48, 0.82, lit)})`, 0.95);
      const topRib = `rgba(255, 168, 214, ${lerp(0.34, 0.58, lit)})`;
      fillQuad(ctx, lidPt(-rw, ly1 + 0.001, lw), lidPt(rw, ly1 + 0.001, lw), lidPt(rw, ly1 + 0.001, -lw), lidPt(-rw, ly1 + 0.001, -lw), topRib);
      fillQuad(ctx, lidPt(-lw, ly1 + 0.001, rw), lidPt(lw, ly1 + 0.001, rw), lidPt(lw, ly1 + 0.001, -rw), lidPt(-lw, ly1 + 0.001, -rw), topRib);
    }

    // G) Luminous Crystal-Silk Bow + Delicate Specular Diamond Glints on Bow & Bevel!
    const bow = lidPt(0, ly1 + 0.015, 0);
    const bs = bow.pxPerWorld * 0.16;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(bow.x, bow.y);
    ctx.rotate(-hingeAngle * 0.45);
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255, 138, 198, ${lerp(0.45, 0.78, lit)})`;
    ctx.lineWidth = Math.max(3.2, bs * 0.42);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.bezierCurveTo(-bs * 1.15, -bs * 1.35, -bs * 1.45, -bs * 0.05, -1, 0);
    ctx.moveTo(0, 0); ctx.bezierCurveTo(bs * 1.15, -bs * 1.35, bs * 1.45, -bs * 0.05, 1, 0);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 242, 248, ${lerp(0.55, 0.92, lit)})`;
    ctx.lineWidth = Math.max(1.2, bs * 0.16);
    ctx.stroke();
    // Crisp diamond sparkle perched right on the crystal bow knot!
    drawDiamondSpark(ctx, 0, -2, bs * 0.46 * (0.78 + 0.22 * Math.sin(t * 3.6)), `rgba(255, 248, 240, ${lerp(0.55, 0.95, lit)})`);
    ctx.restore();

    // Subtle anticipation shimmer along the closed crystal seam right before opening
    if (anticipate > 0.02) {
      const f1 = bodyPt(-hw, bh, hw), f2 = bodyPt(hw, bh, hw), f3 = bodyPt(hw, bh, -hw);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255, 232, 200, ${anticipate * 0.9})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(f1.x, f1.y); ctx.lineTo(f2.x, f2.y); ctx.lineTo(f3.x, f3.y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // 3. Delicate Crystalline 6-Point Star Flare (reacts brightly to Wish Pulse!)
  function drawCrystallineStarFlare(ctx, t) {
    if (t < T.STAR_START + 0.1) return;

    const raw = clamp((t - T.STAR_START) / (T.STAR_END - T.STAR_START), 0, 1);
    const rev = smoothstep(0.18, 0.95, raw);
    const starPt = projectWorld(0, TREE.starY, 0);

    const shockAge = t - (T.STAR_END - 0.25);
    if (shockAge > 0 && shockAge < 1.45) {
      const sp = shockAge / 1.45;
      const rShock = lerp(0.12, 1.85, easeOutCubic(sp)) * starPt.pxPerWorld;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255, 236, 205, ${(1 - sp) * 0.70})`;
      ctx.lineWidth = lerp(2.6, 0.4, sp);
      ctx.beginPath();
      ctx.arc(starPt.x, starPt.y, rShock, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    const wp = CAM_STATE.wishProgress;
    let wishBoost = 0;
    if (wp >= 0.72 && wp < 1.25) {
      const wNorm = (wp - 0.72) / 0.53;
      wishBoost = Math.sin(wNorm * Math.PI);
      const wR = lerp(0.14, 1.55, easeOutCubic(wNorm)) * starPt.pxPerWorld;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255, 224, 168, ${(1 - wNorm) * 0.65})`;
      ctx.lineWidth = lerp(2.2, 0.4, wNorm);
      ctx.beginPath();
      ctx.arc(starPt.x, starPt.y, wR, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    if (rev <= 0.01) return;

    const breathe = 0.94 + 0.06 * Math.sin(t * 2.8) + wishBoost * 0.24;
    const R = starPt.pxPerWorld * 0.36 * rev * breathe;

    ctx.save();
    ctx.translate(starPt.x, starPt.y);
    ctx.globalCompositeOperation = 'lighter';

    const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, R * 1.95);
    halo.addColorStop(0, `rgba(255, 255, 255, ${clamp(0.88 + wishBoost * 0.12, 0, 1) * rev})`);
    halo.addColorStop(0.24, `rgba(255, 232, 205, ${(0.54 + wishBoost * 0.12) * rev})`);
    halo.addColorStop(0.58, `rgba(255, 138, 198, ${0.18 * rev})`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.95, 0, TAU);
    ctx.fill();

    ctx.rotate(Math.sin(t * 0.45) * 0.08 + wishBoost * 0.15);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      const len = R * (i % 2 === 0 ? 1.52 : 1.02);
      const w = R * (i % 2 === 0 ? 0.085 : 0.06);
      const rg = ctx.createLinearGradient(0, -len, 0, len);
      rg.addColorStop(0, 'rgba(255,255,255,0)');
      rg.addColorStop(0.45, `rgba(255, 236, 214, ${0.70 * rev})`);
      rg.addColorStop(0.5, `rgba(255, 255, 255, ${0.98 * rev})`);
      rg.addColorStop(0.55, `rgba(255, 236, 214, ${0.70 * rev})`);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(0, -len); ctx.lineTo(w, 0); ctx.lineTo(0, len); ctx.lineTo(-w, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const hStreak = ctx.createLinearGradient(-R * 2.15, 0, R * 2.15, 0);
    hStreak.addColorStop(0, 'rgba(255, 210, 235, 0)');
    hStreak.addColorStop(0.5, `rgba(255, 242, 220, ${(0.40 + wishBoost * 0.32) * rev})`);
    hStreak.addColorStop(1, 'rgba(255, 210, 235, 0)');
    ctx.fillStyle = hStreak;
    ctx.fillRect(-R * 2.15, -1.1, R * 4.3, 2.2);

    ctx.restore();
  }

  // 4. Sweeping Silk Launch Spiral Filament from inside the opening crystal gift box
  function drawLaunchSpiral(ctx, t) {
    if (t < T.OPEN + 0.12 || t > T.SCATTER_END + 0.2) return;

    const u = clamp((t - (T.OPEN + 0.12)) / (T.SPIRAL_END - (T.OPEN + 0.12)), 0, 1);
    const fade = 1 - smoothstep(T.SPIRAL_END, T.SPIRAL_END + 0.55, t);
    if (fade <= 0.005) return;

    const samples = 200;
    const maxI = Math.floor(u * samples);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (maxI > 2) {
      const passes = [
        { w: 8.0, c: `rgba(255, 122, 190, ${0.20 * fade})` },
        { w: 3.0, c: `rgba(255, 222, 232, ${0.50 * fade})` },
        { w: 1.25, c: `rgba(255, 255, 255, ${0.98 * fade})` },
      ];
      for (let p = 0; p < passes.length; p++) {
        ctx.beginPath();
        for (let i = 0; i <= maxI; i++) {
          const pos = getSpiralPath(i / samples);
          const pt = projectWorld(pos.x, pos.y, pos.z);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = passes[p].c;
        ctx.lineWidth = passes[p].w;
        ctx.stroke();
      }
    }

    for (let i = 0; i < spiralSparks.length; i++) {
      const sp = spiralSparks[i];
      if (sp.f > u) continue;
      const age = (u - sp.f) * (T.SPIRAL_END - T.OPEN);
      const drift = clamp(age * 0.58, 0, 1.45);
      const pos = getSpiralPath(sp.f);
      const pt = projectWorld(pos.x + sp.dx * drift, pos.y + sp.dy * drift, pos.z + sp.dz * drift);
      const tw = 0.3 + 0.7 * Math.sin(t * 11 + sp.phase);
      const a = fade * clamp(1 - age * 0.4, 0, 1) * tw;
      if (a <= 0.02) continue;
      const col = sp.gold ? `rgba(255, 224, 155, ${a})` : `rgba(255, 212, 238, ${a})`;
      if (sp.isStar) drawDiamondSpark(ctx, pt.x, pt.y, sp.r * 1.15, col);
      else { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(pt.x, pt.y, sp.r * 0.7, 0, TAU); ctx.fill(); }
    }

    const head = getSpiralPath(u);
    const hp = projectWorld(head.x, head.y, head.z);
    const bloomR = lerp(34, 52, u) * fade;
    const grad = ctx.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, bloomR);
    grad.addColorStop(0, `rgba(255,255,255,${1.0 * fade})`);
    grad.addColorStop(0.22, `rgba(255,236,232,${0.88 * fade})`);
    grad.addColorStop(0.48, `rgba(255,122,190,${0.40 * fade})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(hp.x, hp.y, bloomR, 0, TAU);
    ctx.fill();
    drawDiamondSpark(ctx, hp.x, hp.y, 11 * fade, `rgba(255,255,255,${0.9 * fade})`);
    ctx.restore();
  }

  // 5. Crisp Dainty Foreground Pink Snow Crystals
  function drawForegroundPinkSnow(ctx, t) {
    const intensity = 0.20 + 0.80 * smoothstep(T.GATHER_START, T.SNOW_FULL + 0.6, t);
    const W = CAM_STATE.viewW;
    const H = CAM_STATE.viewH;
    const sizeScale = clamp(Math.min(W, H) / 720, 0.58, 1.1);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < fgPinkSnow.length; i++) {
      const f = fgPinkSnow[i];
      const yNorm = (f.yOffset + t * f.speed) % 1.0;
      const xNorm = (f.xFrac + Math.sin(t * f.swayFreq + f.phase) * f.swayAmp + CAM_STATE.windX * 0.04 + 1.0) % 1.0;
      const x = xNorm * W;
      const y = yNorm * (H + 36) - 18;
      const tw = 0.72 + 0.28 * Math.sin(t * 2.0 + f.phase);
      const col = f.pinkTone > 0.45 ? '#ffc2e2' : '#ffecf5';
      drawTinySnowflake(ctx, x, y, f.size * sizeScale, t * f.rotSpeed + f.phase, col, f.alpha * intensity * tw);
    }
    ctx.restore();
  }

  // 6. Feathered Calligraphic Stardust Trail + Interactive Cursor/Touch Sakura Wake
  function drawInteractiveAndWriteSparks(ctx, t, dt) {
    const step = Math.min(0.05, dt || 0.016);

    if (t >= T.WRITE_START + 0.20 && t <= T.WRITE_END + 0.15) {
      const p = clamp((t - (T.WRITE_START + 0.20)) / (T.WRITE_END - (T.WRITE_START + 0.20)), 0, 1);
      const fade = Math.sin(p * Math.PI);
      const W = CAM_STATE.viewW;
      const H = CAM_STATE.viewH;
      const ep = easeInOutCubic(p);
      const x = CAM_STATE.isPortrait
        ? lerp(W * 0.16, W * 0.84, ep)
        : lerp(W * 0.665, W * 0.945, ep);
      const y = (CAM_STATE.isPortrait ? H * 0.075 : H * 0.222) + Math.sin(p * Math.PI * 10) * 9;

      if (Math.random() < 0.65 && fade > 0.1) {
        addPointerSpark(x, y, 16, (Math.random() - 0.5) * 14);
      }

      if (fade > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawDiamondSpark(ctx, x, y, 4.4 * fade, `rgba(255, 248, 242, ${0.95 * fade})`);
        const g = ctx.createRadialGradient(x, y, 0, x, y, 20);
        g.addColorStop(0, `rgba(255, 255, 255, ${0.78 * fade})`);
        g.addColorStop(0.45, `rgba(255, 175, 212, ${0.38 * fade})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 20, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    if (pointerSparks.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = pointerSparks.length - 1; i >= 0; i--) {
      const s = pointerSparks[i];
      s.life += step;
      if (s.life >= s.maxLife) {
        pointerSparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * step;
      s.y += s.vy * step;
      s.vx *= 0.96;
      s.vy += 12 * step;
      const frac = s.life / s.maxLife;
      const a = Math.sin(frac * Math.PI) * (1 - frac * 0.35) * 0.85;
      const col = s.gold ? `rgba(255, 224, 160, ${a})` : `rgba(255, 194, 226, ${a})`;
      drawDiamondSpark(ctx, s.x, s.y, s.r * (1 - frac * 0.45), col);
    }
    ctx.restore();
  }

  function renderFX(ctx, t, dt) {
    ctx.clearRect(0, 0, CAM_STATE.viewW, CAM_STATE.viewH);
    drawShootingStars(ctx, t);
    drawReflectiveFloor(ctx, t);
    drawCrystalGiftBox(ctx, t);
    drawCrystallineStarFlare(ctx, t);
    drawLaunchSpiral(ctx, t);
    drawForegroundPinkSnow(ctx, t);
    drawInteractiveAndWriteSparks(ctx, t, dt);
  }

  ns.fx = {
    initFX,
    renderFX,
    addPointerSpark,
  };
})(window.XmasTree);
