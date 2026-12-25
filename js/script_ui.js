window.XmasTree = window.XmasTree || {};

(function (ns) {
  const { T, CAM_STATE, clamp, easeInOutCubic } = ns.cfg;

  const codeLinesEl = document.getElementById('codeLines');
  const codeStatusEl = document.getElementById('codeStatus');
  const merryEl = document.getElementById('merryText');

  const CODE_SCRIPT = [
    { ln: 1, text: '# Christmas Eve', start: 0.08, end: 0.45 },
    { ln: 2, text: 'tree = Pine(color="pink")', start: 0.50, end: 1.05 },
    { ln: 3, text: '', start: 1.08, end: 1.10 },
    { ln: 4, text: 'light = gift.open()', start: T.OPEN, end: T.OPEN + 0.55 },
    { ln: 5, text: 'await light.spiral()', start: T.OPEN + 0.65, end: T.OPEN + 1.38 },
    { ln: 6, text: 'dust = light.scatter()', start: T.SPIRAL_END, end: T.SPIRAL_END + 0.85 },
    { ln: 7, text: 'await dust.gather()', start: T.GATHER_START, end: T.GATHER_START + 0.85 },
    { ln: 8, text: '', start: T.IGNITE_START - 0.1, end: T.IGNITE_START - 0.08 },
    { ln: 9, text: 'tree.form_from(dust)', start: T.IGNITE_START, end: T.IGNITE_START + 0.90 },
    { ln: 10, text: 'await tree.wrap(ribbon)', start: T.RIBBON_START, end: T.RIBBON_START + 1.00 },
    { ln: 11, text: 'tree.top = Star(dust)', start: T.STAR_START, end: T.STAR_START + 0.90 },
    { ln: 12, text: 'snow.fall(color="pink")', start: T.SNOW_FULL, end: T.SNOW_FULL + 0.85 },
    { ln: 13, text: 'write("Merry Christmas")', start: T.WRITE_START, end: T.WRITE_START + 1.05 },
  ];

  let lastCodeKey = '';
  let statusShown = false;

  function highlightLine(str) {
    if (!str) return '';
    const esc = str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    if (esc.startsWith('#')) {
      return `<span class="tok-comment">${esc}</span>`;
    }
    return esc
      .replace(/&quot;([^&]*)&quot;/g, '<span class="tok-str">&quot;$1&quot;</span>')
      .replace(/\b(await)\b/g, '<span class="tok-kw">$1</span>')
      .replace(/\b(Pine|Star)\b/g, '<span class="tok-cls">$1</span>');
  }

  function resetUI() {
    lastCodeKey = '';
    statusShown = false;
    codeLinesEl.innerHTML = '';
    if (codeStatusEl) {
      codeStatusEl.classList.remove('ready');
      codeStatusEl.textContent = '';
    }
    merryEl.style.opacity = '0';
    merryEl.style.setProperty('--reveal', '-12%');
  }

  function updateUI(t) {
    // 1. Left christmas.py typewriter (retires blinking cursor cleanly once script finishes!)
    const scriptDone = t >= T.WRITE_END + 0.25;
    let activeIdx = -1;
    const rows = [];
    for (let i = 0; i < CODE_SCRIPT.length; i++) {
      const item = CODE_SCRIPT[i];
      if (t < item.start) break;
      activeIdx = i;
      const frac = item.end > item.start
        ? clamp((t - item.start) / (item.end - item.start), 0, 1)
        : 1;
      const chars = Math.floor(item.text.length * frac);
      rows.push({ ln: item.ln, text: item.text.slice(0, chars) });
    }

    const codeKey = rows.map(r => r.ln + ':' + r.text.length).join('|') + (scriptDone ? ':done' : '');
    if (codeKey !== lastCodeKey) {
      lastCodeKey = codeKey;
      codeLinesEl.innerHTML = rows.map((r, idx) => {
        const showCursor = !scriptDone && idx === activeIdx;
        const cursor = showCursor ? '<span class="code-cursor"></span>' : '';
        return (
          `<div class="code-row">` +
          `<span class="code-ln">${r.ln}</span>` +
          `<span class="code-text">${highlightLine(r.text)}${cursor}</span>` +
          `</div>`
        );
      }).join('');
    }

    // Quiet, restrained interactive hint once the scene finishes forming
    if (codeStatusEl && scriptDone && !statusShown) {
      statusShown = true;
      codeStatusEl.textContent = CAM_STATE.isPortrait
        ? 'drag to orbit · tap tree to wish'
        : 'drag to orbit · click tree to wish';
      codeStatusEl.classList.add('ready');
    }

    // 2. Right side: soft feathered calligraphic mask reveal (zero blunt letter slicing!)
    const wStart = T.WRITE_START + 0.20;
    if (t < wStart) {
      merryEl.style.opacity = '0';
      merryEl.style.setProperty('--reveal', '-12%');
    } else {
      const p = easeInOutCubic((t - wStart) / (T.WRITE_END - wStart));
      const pct = -10 + p * 124; // sweeps smoothly from -10% to 114% so final flourish glows in softly
      merryEl.style.opacity = '1';
      merryEl.style.setProperty('--reveal', pct.toFixed(2) + '%');
    }
  }

  ns.ui = {
    resetUI,
    updateUI,
  };
})(window.XmasTree);
