window.XmasTree = window.XmasTree || {};

(function (ns) {
  const TAU = Math.PI * 2;

  const TREE = {
    height: 4.95,
    baseRadius: 2.18,
    starY: 5.14,
  };

  // Master 13-beat choreography timeline (seconds)
  const T = {
    OPEN: 1.15,         // light = gift.open() -> 3D hinged lid opens + golden-pink god-rays
    SPIRAL_END: 3.55,   // await light.spiral() -> silk spiral filament + diamond sparks
    SCATTER_END: 5.25,  // dust = light.scatter() -> wide 3-arm sakura galaxy disc
    GATHER_START: 5.30, // await dust.gather() -> dark velvet pine silhouette
    IGNITE_START: 6.75, // tree.form_from(dust) -> ascending shockwave lights 90k frosted needles
    FORM_END: 8.65,
    RIBBON_START: 8.80, // await tree.wrap(ribbon) -> feathered pink silk ribbon hugs boughs
    RIBBON_END: 11.45,
    STAR_START: 11.45,  // tree.top = Star(dust) -> delicate 3D crystalline Christmas Star
    STAR_END: 13.00,
    SNOW_FULL: 12.20,   // snow.fall(color="pink") -> full optical-DoF falling pink snow
    WRITE_START: 13.10, // write("Merry Christmas") -> feathered calligraphic glow reveal
    WRITE_END: 15.85,
  };

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function easeOutCubic(t) {
    t = clamp(t, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOutCubic(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Shared 3D camera + interactive orbit & wish-pulse state
  const CAM_STATE = {
    viewW: 1280,
    viewH: 720,
    aspect: 1280 / 720,
    isPortrait: false,
    eye: new Float32Array([0, 2.5, 9.2]),
    lookY: 2.6,
    viewProj: new Float32Array(16),
    fovY: 42 * Math.PI / 180,
    near: 0.2,
    far: 55.0,
    // Interactive 360° orbit state (spring-damped!)
    orbitYaw: 0,
    orbitYawVel: 0,
    orbitPitch: 0,
    orbitPitchTarget: 0,
    // Cursor wind force pushing falling pink snow
    windX: 0,
    windY: 0,
    // Interactive "Make a Wish" rising light pulse (0..1.4, -1 when idle)
    wishProgress: -1,
    wishStartAnimT: -99,
  };

  function setViewport(cssW, cssH) {
    CAM_STATE.viewW = Math.max(1, cssW);
    CAM_STATE.viewH = Math.max(1, cssH);
    CAM_STATE.aspect = CAM_STATE.viewW / CAM_STATE.viewH;
    CAM_STATE.isPortrait = CAM_STATE.aspect < 0.9;
  }

  function buildLookAtViewProj(ex, ey, ez, lx, ly, lz, out) {
    const f = 1.0 / Math.tan(CAM_STATE.fovY * 0.5);
    const nf = 1.0 / (CAM_STATE.near - CAM_STATE.far);
    const P = [
      f / CAM_STATE.aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (CAM_STATE.far + CAM_STATE.near) * nf, -1,
      0, 0, 2 * CAM_STATE.far * CAM_STATE.near * nf, 0,
    ];

    let zx = ex - lx, zy = ey - ly, zz = ez - lz;
    const zLen = Math.hypot(zx, zy, zz) || 1;
    zx /= zLen; zy /= zLen; zz /= zLen;

    let rx = zz, ry = 0, rz = -zx;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen; rz /= rLen;

    const ux = zy * rz - zz * ry;
    const uy = zz * rx - zx * rz;
    const uz = zx * ry - zy * rx;

    const V = [
      rx, ux, zx, 0,
      ry, uy, zy, 0,
      rz, uz, zz, 0,
      -(rx * ex + ry * ey + rz * ez),
      -(ux * ex + uy * ey + uz * ez),
      -(zx * ex + zy * ey + zz * ez),
      1,
    ];

    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          P[0 * 4 + r] * V[c * 4 + 0] +
          P[1 * 4 + r] * V[c * 4 + 1] +
          P[2 * 4 + r] * V[c * 4 + 2] +
          P[3 * 4 + r] * V[c * 4 + 3];
      }
    }
  }

  // Step interactive spring physics & compute dynamic cinematic camera
  function updateCamera(t, dt, mx, my) {
    const step = Math.min(0.05, dt || 0.016);

    // Smooth inertial orbit damping (360° drag spin glides naturally to rest!)
    CAM_STATE.orbitYaw += CAM_STATE.orbitYawVel * step;
    CAM_STATE.orbitYawVel *= Math.exp(-3.6 * step);
    CAM_STATE.orbitPitch += (CAM_STATE.orbitPitchTarget - CAM_STATE.orbitPitch) * Math.min(1, 6.5 * step);

    // Decay snow wind gently
    CAM_STATE.windX *= Math.exp(-3.2 * step);
    CAM_STATE.windY *= Math.exp(-3.2 * step);

    // Advance "Make a Wish" rising light pulse if active
    if (CAM_STATE.wishStartAnimT >= 0) {
      const wAge = t - CAM_STATE.wishStartAnimT;
      if (wAge >= 0 && wAge < 2.2) {
        CAM_STATE.wishProgress = wAge / 1.85;
      } else {
        CAM_STATE.wishProgress = -1;
        CAM_STATE.wishStartAnimT = -99;
      }
    }

    const pull1 = easeInOutCubic((t - 1.55) / 3.5);
    const pull2 = easeInOutCubic((t - 5.2) / 3.7);
    const finaleBlend = smoothstep(8.5, 11.5, t);

    const portraitFactor = smoothstep(0.95, 0.46, CAM_STATE.aspect);
    const zMult = lerp(1.0, 1.72, portraitFactor);
    const lookShiftY = lerp(0.0, -0.82, portraitFactor);

    let baseY = lerp(1.02, 2.02, pull1);
    baseY = lerp(baseY, 2.52, pull2) + lerp(0.0, -0.30, portraitFactor);

    let radius = lerp(4.85, 8.15, pull1);
    radius = lerp(radius, 9.45, pull2) * zMult;

    let ly = lerp(0.56, 1.85, pull1);
    ly = lerp(ly, 2.68, pull2) + lookShiftY;

    // Combine subtle cinematic drift + user's 360° interactive orbit!
    const totalYaw = CAM_STATE.orbitYaw + Math.sin(t * 0.20) * 0.024 * finaleBlend + (mx || 0) * 0.042 * finaleBlend;
    const pitchOffset = clamp(CAM_STATE.orbitPitch + (my || 0) * 0.16 * finaleBlend, -0.75, 1.45);

    const ex = Math.sin(totalYaw) * radius;
    const ez = Math.cos(totalYaw) * radius;
    const ey = clamp(baseY + pitchOffset, 0.65, 5.2);

    CAM_STATE.eye[0] = ex;
    CAM_STATE.eye[1] = ey;
    CAM_STATE.eye[2] = ez;
    CAM_STATE.lookY = ly;

    buildLookAtViewProj(ex, ey, ez, 0, ly, 0, CAM_STATE.viewProj);
  }

  function triggerWish(animT) {
    CAM_STATE.wishStartAnimT = animT;
    CAM_STATE.wishProgress = 0;
  }

  function projectWorld(x, y, z) {
    const m = CAM_STATE.viewProj;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cz = m[2] * x + m[6] * y + m[10] * z + m[14];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    const invW = 1 / Math.max(0.001, cw);
    const focalPx = (CAM_STATE.viewH * 0.5) / Math.tan(CAM_STATE.fovY * 0.5);
    return {
      x: (cx * invW * 0.5 + 0.5) * CAM_STATE.viewW,
      y: (0.5 - cy * invW * 0.5) * CAM_STATE.viewH,
      ndcZ: cz * invW,
      w: cw,
      pxPerWorld: focalPx / Math.max(0.5, cw),
    };
  }

  function getSpiralPath(u) {
    const e = easeInOutCubic(u);
    const angle = lerp(-Math.PI * 0.72, Math.PI * 2.15, e);
    const rx = lerp(0.05, 2.85, Math.sin(e * Math.PI * 0.88)) * (1 - 0.5 * Math.pow(e, 1.8));
    const x = Math.sin(angle) * rx + lerp(0, 0.72, Math.pow(e, 2.2));
    const z = Math.cos(angle) * rx * 0.52 + lerp(0.42, 0.0, smoothstep(0, 0.25, e));
    const y = 0.28 + e * 3.38 + Math.sin(e * Math.PI * 2.0) * 0.16;
    return { x, y, z };
  }

  function pineRadiusAt(f) {
    const u = clamp(f, 0, 0.996);
    return TREE.baseRadius * Math.pow(1.0 - u * 0.965, 0.88);
  }

  updateCamera(0, 0.016, 0, 0);

  ns.cfg = {
    TAU,
    TREE,
    T,
    CAM_STATE,
    clamp,
    lerp,
    smoothstep,
    easeOutCubic,
    easeInOutCubic,
    mulberry32,
    setViewport,
    updateCamera,
    triggerWish,
    projectWorld,
    getSpiralPath,
    pineRadiusAt,
  };
})(window.XmasTree);
