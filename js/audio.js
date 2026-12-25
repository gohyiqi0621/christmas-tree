window.XmasTree = window.XmasTree || {};

(function (ns) {
  // Pure Web Audio API Crystalline Christmas Music-Box & Celesta Synthesizer
  // Zero external audio files — opt-in only, gentle lullaby arrangement of Silent Night + sparkling wish chimes!

  let ctx = null;
  let master = null;
  let reverb = null;
  let enabled = false;
  let timer = null;
  let stepIdx = 0;

  // MIDI note -> Hz
  function midiToHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // Gentle music-box arrangement of Silent Night (F major, warm dreamy lullaby cadence)
  // Format: [melodyMidi, bassMidiOrNull, beatDurationSec]
  const SCORE = [
    [72, 53, 0.78], [74, null, 0.26], [72, null, 0.52], [69, 60, 1.56],
    [72, 53, 0.78], [74, null, 0.26], [72, null, 0.52], [69, 60, 1.56],
    [79, 55, 1.04], [79, null, 0.52], [76, 60, 1.56],
    [77, 53, 1.04], [77, null, 0.52], [72, 60, 1.56],
    [74, 58, 1.04], [74, null, 0.52], [77, 65, 0.78], [76, null, 0.26], [74, null, 0.52],
    [72, 53, 0.78], [74, null, 0.26], [72, null, 0.52], [69, 60, 1.56],
    [74, 58, 1.04], [74, null, 0.52], [77, 65, 0.78], [76, null, 0.26], [74, null, 0.52],
    [72, 53, 0.78], [74, null, 0.26], [72, null, 0.52], [69, 60, 1.56],
    [79, 60, 1.04], [79, null, 0.52], [82, 58, 0.78], [79, null, 0.26], [76, null, 0.52],
    [77, 53, 1.56], [81, 60, 1.56],
    [77, 53, 0.52], [72, null, 0.52], [69, 57, 0.52], [72, 60, 0.78], [70, null, 0.26], [67, null, 0.52],
    [65, 53, 2.60],
  ];

  function createImpulseResponse(audioCtx, duration, decay) {
    const rate = audioCtx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = audioCtx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  function ensureContext() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.0001;

    // Lush winter hall reverb + warm dry blend
    reverb = ctx.createConvolver();
    reverb.buffer = createImpulseResponse(ctx, 2.8, 2.6);

    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    const dry = ctx.createGain();
    dry.gain.value = 0.72;

    master.connect(dry);
    master.connect(reverb);
    reverb.connect(wet);
    dry.connect(ctx.destination);
    wet.connect(ctx.destination);
  }

  // Synthesize one crystalline music-box tine pluck (pure sine + delicate 2.756x bell overtone)
  function playTine(midi, vol, duration, delaySec) {
    if (!ctx || !enabled) return;
    const now = ctx.currentTime + (delaySec || 0);
    const hz = midiToHz(midi);

    // Primary pure tone
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(hz, now);

    // Metallic music-box bell shimmer harmonic
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(hz * 2.756, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(vol, now + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(vol * 0.16, now + 0.006);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(0.45, duration * 0.35));

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(master);
    g2.connect(master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  function scheduleNext() {
    if (!enabled) return;
    const note = SCORE[stepIdx % SCORE.length];
    stepIdx++;

    playTine(note[0], 0.15, 2.4, 0);
    if (note[1]) {
      playTine(note[1], 0.085, 2.8, 0.02);
    }

    timer = window.setTimeout(scheduleNext, note[2] * 1000);
  }

  function setEnabled(on) {
    enabled = !!on;
    if (enabled) {
      ensureContext();
      if (!ctx) { enabled = false; return false; }
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0.85, now, 0.25);
      if (!timer) scheduleNext();
    } else {
      if (timer) { clearTimeout(timer); timer = null; }
      if (ctx && master) {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.0001, now, 0.12);
      }
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  // Ascending crystalline shimmer arpeggio when user clicks the tree to make a wish!
  function playWishChime() {
    if (!enabled || !ctx) return;
    const notes = [77, 81, 84, 88, 93]; // Fmaj9 crystalline upward sparkle
    for (let i = 0; i < notes.length; i++) {
      playTine(notes[i], 0.085, 1.8, i * 0.075);
    }
  }

  ns.audio = {
    toggle,
    setEnabled,
    playWishChime,
    isEnabled: () => enabled,
  };
})(window.XmasTree);
