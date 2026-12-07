/* Union flag generator: layout pattern + two colours + emblem, rendered as inline SVG */
(function () {
  const F = {};
  let uid = 0;

  F.PATTERNS = [['hbands', 'Two bands'], ['tri-h', 'Tricolor'], ['tri-v', 'Vertical'], ['cross', 'Nordic cross'], ['diag', 'Diagonal'], ['saltire', 'Saltire'], ['chevron', 'Chevron'], ['disc', 'Disc']];
  F.EMBLEMS = [['none', 'None'], ['star', 'Star'], ['crescent', 'Crescent'], ['globe', 'Globe'], ['eagle', 'Eagle'], ['olive', 'Olive branch'], ['sun', 'Sun'], ['stars', 'Star ring']];
  F.PILLARS = ['Customs Union', 'Mutual Defense', 'Shared Currency', 'Unified Foreign Policy', 'Free Movement', 'Common Energy Market', 'Joint Courts & Law', 'Shared Space & Tech'];

  const lum = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return 0.5;
    const n = parseInt(m[1], 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  };
  const mixHex = (a, b) => {
    const pa = parseInt(String(a).slice(1), 16), pb = parseInt(String(b).slice(1), 16);
    const ch = (s) => Math.round((((pa >> s) & 255) + ((pb >> s) & 255)) / 2);
    return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('');
  };
  const darken = (hex, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

  F.defaultFor = (u) => {
    const base = /^#[0-9a-f]{6}$/i.test(u && u.color) ? u.color : '#86b4cc';
    return { pattern: 'tri-h', c1: darken(base, 0.62), c2: '#f2efe6', emblem: 'star' };
  };

  const starPath = (cx, cy, R, r = R * 0.4) => {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? r : R;
      d += (i ? 'L' : 'M') + (cx + rad * Math.cos(a)).toFixed(2) + ' ' + (cy + rad * Math.sin(a)).toFixed(2);
    }
    return d + 'Z';
  };

  // emblems are drawn inside a 100x100 box centred on 50,50
  const emblem = (name, col) => {
    switch (name) {
      case 'star': return `<path d="${starPath(50, 52, 44)}" fill="${col}"/>`;
      case 'crescent': {
        const id = 'cm' + (++uid);
        return `<mask id="${id}"><rect width="100" height="100" fill="#000"/><circle cx="50" cy="50" r="40" fill="#fff"/><circle cx="64" cy="46" r="33" fill="#000"/></mask><rect width="100" height="100" fill="${col}" mask="url(#${id})"/><path d="${starPath(70, 44, 11)}" fill="${col}"/>`;
      }
      case 'globe':
        return `<g fill="none" stroke="${col}" stroke-width="4.5" stroke-linecap="round"><circle cx="50" cy="50" r="38"/><ellipse cx="50" cy="50" rx="16" ry="38"/><path d="M12 50H88M17 31Q50 41 83 31M17 69Q50 59 83 69"/></g>`;
      case 'eagle':
        return `<g fill="${col}"><path d="M50 34C40 24 20 25 6 41c11-1 19 2 26 8-9 2-16 8-20 17 12-6 24-6 32 2l6 12 6-12c8-8 20-8 32-2-4-9-11-15-20-17 7-6 15-9 26-8C80 25 60 24 50 34z"/><circle cx="50" cy="26" r="7"/><path d="M45 25l-9 4 10 1z"/></g>`;
      case 'olive': {
        let g = `<g fill="${col}" stroke="${col}">`;
        for (const side of [-1, 1]) {
          g += `<path d="M50 90Q${50 + side * 38} 70 ${50 + side * 30} 20" fill="none" stroke-width="3.5" stroke-linecap="round"/>`;
          for (let i = 0; i < 6; i++) {
            const t = (i + 0.5) / 6;
            const x = 50 + side * (30 * Math.sin(t * 1.35) + 8 * t);
            const y = 90 - t * 70;
            const rot = side * (62 - t * 30);
            g += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="11" ry="4.6" transform="rotate(${rot} ${x.toFixed(1)} ${y.toFixed(1)})" stroke="none"/>`;
          }
        }
        return g + '</g>';
      }
      case 'sun': {
        let rays = '';
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          rays += `M${(50 + 26 * Math.cos(a)).toFixed(1)} ${(50 + 26 * Math.sin(a)).toFixed(1)}L${(50 + 44 * Math.cos(a)).toFixed(1)} ${(50 + 44 * Math.sin(a)).toFixed(1)}`;
        }
        return `<circle cx="50" cy="50" r="17" fill="${col}"/><path d="${rays}" stroke="${col}" stroke-width="5" stroke-linecap="round"/>`;
      }
      case 'stars': {
        let s = '';
        for (let i = 0; i < 9; i++) {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / 9;
          s += `<path d="${starPath(50 + 36 * Math.cos(a), 50 + 36 * Math.sin(a), 8.5)}" fill="${col}"/>`;
        }
        return s;
      }
      default: return '';
    }
  };

  // returns an SVG string; width/height in CSS px
  F.svg = (flag, w = 150, h = 100) => {
    const f = { pattern: 'tri-h', c1: '#3b5f7a', c2: '#f2efe6', emblem: 'star', ...(flag || {}) };
    const { c1, c2 } = f;
    let bg = '', ex = 75, ey = 50, under = c2, scale = 0.55;
    switch (f.pattern) {
      case 'hbands': bg = `<rect width="150" height="50" fill="${c1}"/><rect y="50" width="150" height="50" fill="${c2}"/>`; under = mixHex(c1, c2); break;
      case 'tri-v': bg = `<rect width="50" height="100" fill="${c1}"/><rect x="50" width="50" height="100" fill="${c2}"/><rect x="100" width="50" height="100" fill="${c1}"/>`; break;
      case 'cross': bg = `<rect width="150" height="100" fill="${c1}"/><rect x="42" width="22" height="100" fill="${c2}"/><rect y="39" width="150" height="22" fill="${c2}"/>`; ex = 53; scale = 0.34; break;
      case 'diag': bg = `<rect width="150" height="100" fill="${c2}"/><path d="M0 0H150L0 100Z" fill="${c1}"/>`; under = mixHex(c1, c2); break;
      case 'saltire': bg = `<rect width="150" height="100" fill="${c1}"/><path d="M0 0L150 100M150 0L0 100" stroke="${c2}" stroke-width="17"/>`; break;
      case 'chevron': bg = `<rect width="150" height="100" fill="${c1}"/><path d="M0 0L66 50L0 100Z" fill="${c2}"/>`; ex = 104; under = c1; break;
      case 'disc': bg = `<rect width="150" height="100" fill="${c1}"/><circle cx="75" cy="50" r="30" fill="${c2}"/>`; scale = 0.4; break;
      default: bg = `<rect width="150" height="34" fill="${c1}"/><rect y="33" width="150" height="34" fill="${c2}"/><rect y="66" width="150" height="34" fill="${c1}"/>`;
    }
    const ec = lum(under) > 0.55 ? '#1d2531' : '#fbf8ef';
    const size = 100 * scale;
    const em = f.emblem && f.emblem !== 'none'
      ? `<g transform="translate(${(ex - size / 2).toFixed(1)} ${(ey - size / 2).toFixed(1)}) scale(${scale})">${emblem(f.emblem, ec)}</g>` : '';
    return `<svg class="uflag" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 100" width="${w}" height="${h}" role="img" aria-label="Union flag">${bg}${em}</svg>`;
  };

  S26.Flags = F;
})();
