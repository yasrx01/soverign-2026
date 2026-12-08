/* Center console: dock navigation, turn seal, chamber menu, map lens */
(function () {
  const U = S26.U, G = S26.G, UI = S26.UI;
  const { $, $$ } = U;
  const C = {};
  const TITLES = {
    command: ['Executive', 'Command'],
    dossier: ['Intelligence', 'Dossier'],
    union: ['Integration', 'Union'],
    world: ['The world stage', 'World'],
  };
  const currentTab = () => ($('.tab-panel.on')?.id || 'tab-command').replace('tab-', '');

  // ---------- panels driven from the dock ----------
  C.open = (key) => {
    if (key === 'chronicle') { UI.setPanel('left', !UI.panels.left); return; }
    if (key === 'summit') { if (S26.Summit) S26.Summit.openSetup(); return; }
    if (UI.panels.right && currentTab() === key) { UI.setPanel('right', false); return; }
    UI.tab(key);
    UI.setPanel('right', true);
  };

  C.sync = () => {
    const tab = currentTab();
    const [eyebrow, title] = TITLES[tab] || TITLES.command;
    if ($('#right-title')) { $('#right-title').textContent = title; $('#right-eyebrow').textContent = eyebrow; }
    $$('#console [data-c]').forEach((b) => {
      const k = b.dataset.c;
      const on = k === 'chronicle' ? UI.panels.left : (UI.panels.right && k === tab);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  };

  // ---------- the turn seal ----------
  const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  C.roman = (n) => { let s = ''; for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; } return s || '0'; };
  C.render = () => {
    const st = G.state;
    const orb = $('#orb');
    if (!orb) return;
    if (!st) { orb.disabled = true; return; }
    orb.disabled = false;
    const c = { ...st.date };
    if (st.meta.pace === 'yearly') c.year++; else { c.q++; if (c.q > 4) { c.q = 1; c.year++; } }
    const n = (st.draftOrders || []).length;
    $('#orb-date').textContent = G.dateLabel(st, c);
    $('#orb-n').textContent = n ? `${n} order${n > 1 ? 's' : ''} sealed` : 'Hold course';
    $$('#orb .pip').forEach((p, i) => p.classList.toggle('lit', i < n));
    orb.classList.toggle('charged', n > 0);
    orb.setAttribute('aria-label', `Execute turn and advance to ${G.dateLabel(st, c)}, ${n} order${n === 1 ? '' : 's'} queued`);
    $('#crown-turn').textContent = 'Turn ' + C.roman(st.turn);
    const pill = $('#ai-pill');
    $('#btn-chamber').classList.toggle('warn', !!pill && pill.classList.contains('off'));
    C.sync();
  };

  // ---------- wrap the existing UI so the console stays in step ----------
  const wrap = (name, after) => {
    const orig = UI[name];
    UI[name] = function (...args) { const r = orig.apply(this, args); after(...args); return r; };
  };
  wrap('renderAll', () => C.render());
  wrap('renderCommand', () => C.render());
  wrap('tab', () => C.sync());
  wrap('setPanel', () => C.sync());
  wrap('renderAIPill', () => C.render());

  // the map stays clear until the player asks for a panel
  UI.initPanels = () => {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('s26.ui') || 'null'); } catch (e) { saved = null; }
    UI.setPanel('left', saved ? !!saved.left : false, false);
    UI.setPanel('right', saved ? !!saved.right : false, false);
  };

  // ---------- chamber menu ----------
  const chamber = (open) => {
    const m = $('#chamber');
    const want = open ?? !m.classList.contains('open');
    m.classList.toggle('open', want);
    $('#btn-chamber').setAttribute('aria-expanded', want ? 'true' : 'false');
  };

  // ---------- lens key ----------
  const lensKey = (open) => {
    const l = $('#lens');
    const want = open ?? !l.classList.contains('open');
    l.classList.toggle('open', want);
    $('#lens-key').setAttribute('aria-expanded', want ? 'true' : 'false');
  };

  C.bind = () => {
    $$('#console [data-c]').forEach((b) => b.onclick = () => C.open(b.dataset.c));
    $('#orb').onclick = () => { if (G.state) UI.executeTurn(); };
    $$('.panel-x').forEach((b) => b.onclick = () => UI.setPanel(b.dataset.side, false));
    $('#btn-chamber').onclick = (e) => { e.stopPropagation(); chamber(); };
    $$('#chamber button, #chamber .ai-pill').forEach((b) => b.addEventListener('click', () => chamber(false)));
    document.addEventListener('click', (e) => { if (!e.target.closest('.chamber')) chamber(false); });
    $('#lens-key').onclick = () => lensKey();
    $('#tb-player').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#tb-player').click(); } });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      chamber(false);
      if (document.querySelector('.modal-backdrop.on, #chat-drawer.open, #summit-drawer.open')) return;
      if (UI.panels.right) UI.setPanel('right', false); else if (UI.panels.left) UI.setPanel('left', false);
    });
  };

  S26.Console = C;
  window.addEventListener('DOMContentLoaded', () => { C.bind(); C.render(); });
})();
