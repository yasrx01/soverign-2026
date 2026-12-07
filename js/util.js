/* Small shared helpers */
(function () {
  const U = {};
  U.$ = (sel, root = document) => root.querySelector(sel);
  U.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  U.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  U.num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  U.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.uid = () => Math.random().toString(36).slice(2, 10);
  U.deep = (o) => JSON.parse(JSON.stringify(o));
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  U.money = (bn) => {
    if (!Number.isFinite(bn)) return '—';
    if (bn >= 1000) return '$' + (bn / 1000).toFixed(bn >= 10000 ? 1 : 2) + 'T';
    if (bn >= 1) return '$' + bn.toFixed(bn >= 100 ? 0 : 1) + 'B';
    return '$' + Math.round(bn * 1000) + 'M';
  };
  U.pop = (n) => {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return Math.round(n / 1e3) + 'K';
    return String(n);
  };
  U.signed = (v, digits = 0) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(digits);

  // red -> amber -> green scale for 0..100
  U.stabColor = (v) => {
    const t = U.clamp(v, 0, 100) / 100;
    const stops = [[0, [150, 30, 30]], [0.3, [205, 70, 50]], [0.55, [224, 165, 38]], [0.75, [130, 180, 70]], [1, [50, 185, 110]]];
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
        const k = (t - t0) / (t1 - t0);
        const c = c0.map((x, j) => Math.round(x + (c1[j] - x) * k));
        return `rgb(${c[0]},${c[1]},${c[2]})`;
      }
    }
    return 'rgb(50,185,110)';
  };

  U.flagHTML = (nation, cls = '') => {
    const code = nation?.iso2;
    const letters = U.esc((nation?.id || '??').slice(0, 3));
    if (code && !nation.customFlag) {
      return `<img class="${cls}" src="https://flagcdn.com/w160/${code.toLowerCase()}.png" alt="" loading="lazy"
        onerror="this.outerHTML='<div class=&quot;emblem ${cls}&quot;>${letters}</div>'">`;
    }
    return `<div class="emblem ${cls}">${letters}</div>`;
  };

  U.toast = (msg, kind = '', ms) => {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = msg;
    el.title = 'Click to dismiss';
    el.style.cursor = 'pointer';
    const life = ms || (kind === 'err' ? 15000 : 4200);
    const kill = () => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); };
    el.onclick = kill;
    U.$('#toasts').appendChild(el);
    setTimeout(kill, life);
  };

  U.paragraphs = (text) => String(text || '').split(/\n{1,}/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${U.esc(p)}</p>`).join('');

  U.download = (filename, text) => {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  S26.U = U;
})();
