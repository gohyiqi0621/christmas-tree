window.XmasTree = window.XmasTree || {};

(function (ns) {
  // Background Christmas song (HTML5 Audio) with gentle volume fades + subtle wish chime
  const SONG_SRC = 'audio/bgm.mp3';
  const TARGET_VOL = 0.78;

  const bgm = new Audio(SONG_SRC);
  bgm.loop = true;
  bgm.preload = 'auto';
  bgm.playsInline = true;
  bgm.volume = 0;

  let wantPlay = false;
  let playing = false;
  let userMuted = false;
  let fadeRaf = 0;
  let onChangeCb = null;

  // Lightweight lazy Web Audio context for soft crystalline wish sparkles (G major)
  let chimeCtx = null;

  function notify() {
    if (onChangeCb) onChangeCb(playing);
  }

  bgm.addEventListener('pause', function () {
    if (wantPlay && !bgm.ended) {
      wantPlay = false;
      playing = false;
      notify();
    }
  });

  function fadeTo(target, durationMs, onDone) {
    if (fadeRaf) {
      cancelAnimationFrame(fadeRaf);
      fadeRaf = 0;
    }
    const startVol = bgm.volume;
    const startMs = performance.now();
    if (durationMs <= 0) {
      try { bgm.volume = target; } catch (_) {}
      if (onDone) onDone();
      return;
    }
    function step(now) {
      const p = Math.min(1, (now - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - p, 2);
      try { bgm.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * eased)); } catch (_) {}
      if (p < 1) {
        fadeRaf = requestAnimationFrame(step);
      } else {
        fadeRaf = 0;
        if (onDone) onDone();
      }
    }
    fadeRaf = requestAnimationFrame(step);
  }

  function setEnabled(on, fromUser) {
    const want = !!on;
    if (fromUser) userMuted = !want;

    if (want) {
      if (wantPlay && !bgm.paused) return true;
      wantPlay = true;
      if (bgm.paused) {
        try { bgm.volume = 0; } catch (_) {}
      }
      // Must call play() synchronously inside user gesture for iOS Safari / mobile unlock
      let playPromise;
      try {
        playPromise = bgm.play();
      } catch (_) {
        wantPlay = false;
        playing = false;
        notify();
        return false;
      }

      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(function () {
          if (!wantPlay) {
            bgm.pause();
            return;
          }
          playing = true;
          fadeTo(TARGET_VOL, 900);
          notify();
        }).catch(function () {
          // Blocked by browser autoplay policy until first user tap/click
          wantPlay = false;
          playing = false;
          notify();
        });
      } else {
        playing = true;
        fadeTo(TARGET_VOL, 900);
        notify();
      }
      return true;
    }

    wantPlay = false;
    playing = false;
    notify();
    fadeTo(0, 220, function () {
      if (!wantPlay) bgm.pause();
    });
    return false;
  }

  function toggle() {
    return setEnabled(!(wantPlay || playing), true);
  }

  function tryAutoStart() {
    if (!wantPlay && !playing && !userMuted) {
      setEnabled(true, false);
    }
  }

  function unlockFromGesture() {
    if (!wantPlay && !playing && !userMuted) {
      setEnabled(true, false);
    }
  }

  // Soft high-register sparkle arpeggio (D6, G6, B6, D7) when sending a wish
  function playWishChime() {
    if (!playing) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!chimeCtx) chimeCtx = new AudioCtx();
    if (chimeCtx.state === 'suspended') chimeCtx.resume().catch(function () {});

    const freqs = [1174.66, 1567.98, 1975.53, 2349.32];
    const base = chimeCtx.currentTime;
    for (let i = 0; i < freqs.length; i++) {
      const t0 = base + i * 0.065;
      const osc = chimeCtx.createOscillator();
      const gain = chimeCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.028, t0 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
      osc.connect(gain);
      gain.connect(chimeCtx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.2);
    }
  }

  ns.audio = {
    toggle,
    setEnabled,
    tryAutoStart,
    unlockFromGesture,
    playWishChime,
    onChange: function (fn) { onChangeCb = fn; },
    isEnabled: function () { return playing; },
  };
})(window.XmasTree);
