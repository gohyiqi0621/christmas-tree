(function (ns) {
  const { CAM_STATE, setViewport, updateCamera, triggerWish, clamp } = ns.cfg;

  const stage = document.getElementById('stage');
  const glCanvas = document.getElementById('gl-canvas');
  const fxCanvas = document.getElementById('fx-canvas');
  const fxCtx = fxCanvas.getContext('2d');
  const soundBtn = document.getElementById('soundBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const replayBtn = document.getElementById('replayBtn');

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let dpr = 1;
  let animTime = prefersReducedMotion ? 16.5 : 0;
  let lastNow = 0;
  let paused = prefersReducedMotion;
  let frozenTime = null;

  // Smooth cursor parallax + 360° interactive drag orbit state
  let targetMX = 0, targetMY = 0;
  let curMX = 0, curMY = 0;
  let dragging = false;
  let pointerId = null;
  let downX = 0, downY = 0;
  let prevX = 0, prevY = 0;
  let movedDist = 0;
  let lastSparkMs = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = glCanvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));

    setViewport(cssW, cssH);

    glCanvas.width = w;
    glCanvas.height = h;
    fxCanvas.width = w;
    fxCanvas.height = h;

    ns.glScene.resizeGL(w, h);
    fxCtx.setTransform(w / cssW, 0, 0, h / cssH, 0, 0);
  }

  function renderFrame(t, dt) {
    curMX += (targetMX - curMX) * 0.05;
    curMY += (targetMY - curMY) * 0.05;
    updateCamera(t, dt, curMX, curMY);
    ns.glScene.renderGL(t, dpr);
    ns.fx.renderFX(fxCtx, t, dt);
    ns.ui.updateUI(t);
  }

  function setPaused(val) {
    paused = !!val;
    if (pauseBtn) {
      pauseBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      pauseBtn.setAttribute('aria-label', paused ? 'Resume animation' : 'Pause animation');
    }
  }

  function syncSoundButton(on) {
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    soundBtn.setAttribute('aria-label', on ? 'Mute background music' : 'Play background music');
  }

  function toggleSound() {
    ns.audio.toggle();
  }

  function resetAnimation() {
    frozenTime = null;
    animTime = 0;
    setPaused(false);
    // Gently return 360° orbit to center front on replay
    CAM_STATE.orbitYaw = 0;
    CAM_STATE.orbitYawVel = 0;
    CAM_STATE.orbitPitchTarget = 0;
    CAM_STATE.wishProgress = -1;
    CAM_STATE.wishStartAnimT = -99;
    ns.ui.resetUI();
    renderFrame(0, 0.016);
  }

  function fireWish() {
    if (animTime < 7.0) return; // active once tree has formed
    triggerWish(animTime);
    ns.audio.playWishChime();
  }

  function tick(now) {
    if (!lastNow) lastNow = now;
    const rawDt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    if (frozenTime !== null) {
      renderFrame(frozenTime, 0.016);
    } else {
      if (!paused) {
        animTime += rawDt;
      }
      // Keep interactive 360° orbit smooth even while timeline is paused!
      renderFrame(animTime, rawDt);
    }

    requestAnimationFrame(tick);
  }

  // Interactive Pointer / Touch: 360° Orbit Drag + Snow-Wind Swirl + Click-to-Wish!
  stage.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.controls')) return;
    ns.audio.unlockFromGesture();
    dragging = true;
    pointerId = e.pointerId;
    downX = prevX = e.clientX;
    downY = prevY = e.clientY;
    movedDist = 0;
    stage.classList.add('dragging');
    try { stage.setPointerCapture(pointerId); } catch (_) {}
  });

  stage.addEventListener('pointermove', function (e) {
    const r = stage.getBoundingClientRect();
    const lx = e.clientX - r.left;
    const ly = e.clientY - r.top;

    targetMX = (lx / r.width - 0.5) * 2;
    targetMY = (ly / r.height - 0.5) * -2;

    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;

    // Gentle snow-wind coupling + whisper-delicate cursor sparkle trail
    if (Math.hypot(dx, dy) > 1.5) {
      CAM_STATE.windX = clamp(CAM_STATE.windX + dx * 0.012, -2.6, 2.6);
      CAM_STATE.windY = clamp(CAM_STATE.windY - dy * 0.008, -1.5, 1.5);
      const nowMs = performance.now();
      if (nowMs - lastSparkMs > 36 && animTime > 2.0) {
        lastSparkMs = nowMs;
        ns.fx.addPointerSpark(lx, ly, dx * 4, dy * 4);
      }
    }

    if (dragging && e.pointerId === pointerId) {
      movedDist += Math.hypot(dx, dy);
      // 360° smooth orbit drag with inertial momentum!
      const yawDelta = -(dx / Math.max(240, r.width)) * Math.PI * 1.45;
      CAM_STATE.orbitYaw += yawDelta;
      CAM_STATE.orbitYawVel = clamp(yawDelta * 36, -6.5, 6.5);
      CAM_STATE.orbitPitchTarget = clamp(CAM_STATE.orbitPitchTarget + (dy / Math.max(240, r.height)) * 2.2, -0.65, 1.35);
    }

    prevX = e.clientX;
    prevY = e.clientY;
  });

  function endDrag(e) {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    stage.classList.remove('dragging');
    try { stage.releasePointerCapture(pointerId); } catch (_) {}
    // Short tap / click triggers the rising champagne-gold "Make a Wish" pulse!
    if (movedDist < 7) {
      fireWish();
    }
  }

  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('click', function (e) {
    if (!e.target.closest('.controls')) ns.audio.unlockFromGesture();
  });
  stage.addEventListener('touchend', function (e) {
    if (!e.target.closest('.controls')) ns.audio.unlockFromGesture();
  }, { passive: true });
  stage.addEventListener('pointerleave', function () {
    targetMX = 0;
    targetMY = 0;
  });

  // Keyboard shortcuts (accessible & unobtrusive)
  window.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'm' || e.key === 'M') { toggleSound(); return; }
    ns.audio.unlockFromGesture();
    if (e.code === 'Space') { e.preventDefault(); fireWish(); }
    else if (e.key === 'p' || e.key === 'P') setPaused(!paused);
    else if (e.key === 'r' || e.key === 'R') resetAnimation();
  });

  window.__seekTo = function (seconds) {
    frozenTime = seconds;
    renderFrame(seconds, 0.016);
  };

  ns.audio.onChange(syncSoundButton);
  ns.glScene.initGL(glCanvas);
  ns.fx.initFX();
  resize();
  if (prefersReducedMotion) {
    setPaused(true);
    renderFrame(animTime, 0.016);
  } else {
    resetAnimation();
    ns.audio.tryAutoStart();
  }

  window.addEventListener('resize', resize);
  soundBtn.addEventListener('click', toggleSound);
  pauseBtn.addEventListener('click', function () { setPaused(!paused); });
  replayBtn.addEventListener('click', resetAnimation);

  requestAnimationFrame(tick);
})(window.XmasTree);
