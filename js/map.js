/* Leaflet world map: three political overlays, unions, zoom-aware labels */
(function () {
  const U = S26.U, G = S26.G;
  const M = { overlay: 'sovereignty', selected: null, layers: {}, labels: [], unionLayer: null };
  const PLAYER_COLOR = '#dcb865';
  const LAND = '#1e2634';
  const BORDER = '#2a3446';
  const MAJOR = ['USA', 'CHN', 'RUS', 'IND', 'BRA', 'CAN', 'AUS', 'DEU', 'GBR', 'FRA', 'JPN', 'SAU', 'IRN', 'TUR', 'MEX', 'IDN', 'EGY', 'ZAF', 'NGA', 'ARG', 'KAZ', 'DZA', 'PAK', 'COD'];

  // ---------- colour helpers ----------
  const rgbOf = (c) => {
    if (/^#[0-9a-f]{6}$/i.test(c)) return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const m = /rgb\((\d+),\s*(\d+),\s*(\d+)/.exec(c || '');
    return m ? [+m[1], +m[2], +m[3]] : null;
  };
  const mix = (a, b, t) => {
    const x = rgbOf(a), y = rgbOf(b);
    if (!x || !y) return a;
    return '#' + x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join('');
  };
  M.soft = (c) => mix(c, LAND, 0.36);

  M.init = function () {
    const map = L.map('map', {
      zoomControl: false, worldCopyJump: false, minZoom: 2, maxZoom: 7, zoomSnap: 0.25, zoomDelta: 0.5,
      maxBounds: [[-75, -220], [88, 220]], maxBoundsViscosity: 0.8, attributionControl: true,
      renderer: L.svg({ padding: 0.5 }),
    }).setView([28, 15], 2.5);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.attributionControl.setPrefix(false).addAttribution('Borders: <a href="https://www.naturalearthdata.com/" target="_blank">Natural Earth</a> · <a href="https://leafletjs.com" target="_blank">Leaflet</a>');
    M.map = map;

    const grat = [];
    for (let lon = -180; lon <= 180; lon += 30) grat.push([[-85, lon], [85, lon]]);
    for (let lat = -60; lat <= 80; lat += 20) grat.push([[lat, -180], [lat, 180]]);
    L.polyline(grat, { color: '#8fb4d4', weight: 0.5, opacity: 0.05, interactive: false }).addTo(map);

    M.geo = L.geoJSON(window.WORLD_GEOJSON, {
      style: (f) => M.styleFor(f.properties.id),
      onEachFeature: (f, layer) => {
        const id = f.properties.id;
        M.layers[id] = layer;
        if (id === 'ATA') return;
        layer.on('mouseover', (e) => { M.hover(id, e); });
        layer.on('mousemove', (e) => M.moveHover(e));
        layer.on('mouseout', () => { M.unhover(id); });
        layer.on('click', () => S26.UI.selectNation(id));
      },
    }).addTo(map);

    // country labels: priority = major powers first, then by economy size
    for (const f of window.WORLD_GEOJSON.features) {
      const p = f.properties;
      if (!p.playable && p.id !== 'GRL') continue;
      const major = MAJOR.indexOf(p.id);
      const pri = major >= 0 ? major : 100 + (1e6 - (p.gdp || 0));
      const min = major >= 0 ? 2 : Math.max((p.minLabel || 5) + 0.4, 3.25);
      const icon = L.divIcon({ className: '', html: `<div class="map-label hide" data-id="${p.id}">${U.esc(p.name)}</div>`, iconSize: [0, 0] });
      const m = L.marker([p.ly, p.lx], { icon, interactive: false, keyboard: false }).addTo(map);
      M.labels.push({ id: p.id, min, pri, m, lat: p.ly, lng: p.lx });
    }
    M.unionLayer = L.layerGroup().addTo(map);
    map.on('zoomend', M.updateLabels);
    M.updateLabels();
  };

  // ---------- labels (zoom-aware, collision filtered) ----------
  M.updateLabels = function () {
    if (!M.map) return;
    const z = M.map.getZoom();
    const st = G.state;
    const placed = [];
    const clash = (b) => placed.some((p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0);
    const box = (pt, w, h) => ({ x0: pt.x - w / 2, x1: pt.x + w / 2, y0: pt.y - h / 2, y1: pt.y + h / 2 });

    // union names are always shown, and take priority
    M.unionLayer.clearLayers();
    const fedMembers = new Set();
    (st?.unions || []).forEach((u) => {
      if (u.stage === 'federation') u.members.forEach((c) => { fedMembers.add(c); G.realm(c).forEach((r) => fedMembers.add(r)); });
      const pts = u.members.map((c) => M.labels.find((l) => l.id === c)).filter(Boolean);
      if (!pts.length) return;
      const lat = pts.reduce((a, l) => a + l.lat, 0) / pts.length;
      const lng = pts.reduce((a, l) => a + l.lng, 0) / pts.length;
      const fed = u.stage === 'federation';
      const cls = 'map-label union' + (fed ? ' fed' : '');
      const icon = L.divIcon({ className: '', html: `<div class="${cls}" style="color:${mix(u.color, '#ffffff', 0.25)}">${U.esc(u.name)}</div>`, iconSize: [0, 0] });
      L.marker([lat, lng], { icon, interactive: false, keyboard: false }).addTo(M.unionLayer);
      placed.push(box(M.map.latLngToContainerPoint([lat, lng]), u.name.length * (fed ? 10 : 8.2) + 14, fed ? 22 : 18));
    });

    const sorted = M.labels.slice().sort((a, b) => a.pri - b.pri);
    sorted.forEach((l) => {
      const el = l.m.getElement()?.firstChild;
      if (!el) return;
      let show = false;
      const hidden = st && (G.ownerOf(l.id) !== l.id || fedMembers.has(l.id));
      if (st) {
        el.textContent = st.nations[l.id].name;
        el.classList.toggle('player', l.id === st.playerCode);
      }
      if (!hidden && l.min <= z) {
        const b = box(M.map.latLngToContainerPoint([l.lat, l.lng]), el.textContent.length * 7.4 + 12, 16);
        if (!clash(b)) { placed.push(b); show = true; }
      }
      el.classList.toggle('hide', !show);
    });
  };

  // ---------- colours ----------
  M.sovereignColor = function (id) {
    const st = G.state;
    if (!st) return LAND;
    const owner = G.ownerOf(id);
    const union = G.unionOf(owner);
    if (union) return union.color;
    if (owner === st.playerCode) return PLAYER_COLOR;
    const blocs = G.blocsOf(owner);
    const custom = blocs.find((b) => b.custom && G.isTerritorialBloc(b));
    if (custom) return custom.color;
    const terr = st.blocs.find((b) => !b.custom && b.members.includes(owner) && G.isTerritorialBloc(b));
    if (terr) return terr.color;
    for (const name in S26.SPHERES) if (S26.SPHERES[name].members.includes(owner)) return S26.SPHERES[name].color;
    if (blocs.find((b) => b.id === 'AU')) return '#6e5a36';
    return LAND;
  };

  M.fillFor = function (id) {
    const st = G.state;
    if (!st || id === 'ATA') return '#1a212d';
    const n = st.nations[id];
    if (M.overlay === 'stability') return M.soft(U.stabColor(n.stab));
    if (M.overlay === 'chokepoints') {
      const w = S26.Choke.worstFor(st, id);
      if (w) return M.soft(S26.Choke.STATUS[w].color);
      return G.ownerOf(id) === st.playerCode ? M.soft(PLAYER_COLOR) : LAND;
    }
    if (M.overlay === 'relations') {
      const owner = G.ownerOf(id);
      if (owner === st.playerCode) return M.soft(PLAYER_COLOR);
      return M.soft(G.relLabel(st.nations[owner].rel).color);
    }
    return M.soft(M.sovereignColor(id));
  };

  M.styleFor = function (id) {
    const st = G.state;
    const isPlayer = st && G.ownerOf(id) === st.playerCode;
    const sel = M.selected === id;
    const dependent = st && st.nations[id] && st.nations[id].owner !== id;
    const union = st && id !== 'ATA' && M.overlay === 'sovereignty' ? G.unionOf(id) : null;
    const fed = !!union && union.stage === 'federation';
    return {
      fillColor: M.fillFor(id),
      fillOpacity: id === 'ATA' ? 0.5 : (dependent ? 0.7 : (M.overlay === 'sovereignty' && M.sovereignColor(id) === LAND ? 0.9 : 0.82)),
      color: sel ? '#eef3fb' : (isPlayer ? '#e6c978' : (fed ? mix(union.color, '#ffffff', 0.35) : BORDER)),
      weight: sel ? 2 : (isPlayer ? 1.4 : (fed ? 0.9 : 0.6)),
      opacity: fed && !sel && !isPlayer ? 0.75 : 1,
      dashArray: fed && !sel ? '3 4' : null,
    };
  };

  M.refresh = function () {
    if (!M.geo) return;
    for (const id in M.layers) M.layers[id].setStyle(M.styleFor(id));
    if (M.selected && M.layers[M.selected]) M.layers[M.selected].bringToFront();
    M.updateLabels();
    M.renderLegend();
    if (S26.Choke) S26.Choke.refreshMarkers();
  };

  M.setOverlay = function (o) { M.overlay = o; M.refresh(); if (S26.Choke) S26.Choke.onOverlay(o); };

  M.select = function (id) {
    const prev = M.selected;
    M.selected = id;
    if (prev && M.layers[prev]) M.layers[prev].setStyle(M.styleFor(prev));
    if (id && M.layers[id]) { M.layers[id].setStyle(M.styleFor(id)); M.layers[id].bringToFront(); }
  };

  // fly to a nation, keeping it clear of any open floating panels
  const panelPad = () => {
    const w = (id, cls) => (document.body.classList.contains(cls) ? (U.$(id)?.offsetWidth || 0) + 28 : 0);
    return { l: w('#left', 'left-open'), r: w('#right', 'right-open') };
  };
  M.flyTo = function (id) {
    const l = M.layers[id];
    if (!l) return;
    const b = l.getBounds();
    const size = Math.max(b.getEast() - b.getWest(), b.getNorth() - b.getSouth());
    if (size > 120) { M.map.flyTo([28, 15], 2.5, { duration: 0.8 }); return; }
    const p = panelPad();
    M.map.flyToBounds(b, { paddingTopLeft: [p.l + 40, 70], paddingBottomRight: [p.r + 40, 60], maxZoom: 5, duration: 0.9 });
  };

  // ---------- hover ----------
  const hc = () => U.$('#hovercard');
  M.hover = function (id, e) {
    const st = G.state; if (!st) return;
    const l = M.layers[id];
    if (M.selected !== id) l.setStyle({ weight: 1.6, color: '#d6e6f5' });
    const n = st.nations[id];
    const owner = G.ownerOf(id);
    let line;
    if (M.overlay === 'stability') line = `Stability ${Math.round(n.stab)}%`;
    else if (M.overlay === 'chokepoints') line = S26.CHOKEPOINTS.filter((c) => c.holders.includes(id)).map((c) => c.short + ': ' + S26.Choke.STATUS[st.chokepoints[c.id].status].label).join(' · ') || 'No chokepoint on its coast';
    else if (M.overlay === 'relations') line = owner === st.playerCode ? 'Your territory' : `${G.relLabel(st.nations[owner].rel).label} (${st.nations[owner].rel > 0 ? '+' : ''}${Math.round(st.nations[owner].rel)})`;
    else {
      const b = G.blocsOf(owner).filter(G.isTerritorialBloc).map((x) => x.short);
      line = owner === st.playerCode ? 'Your realm' : (b.length ? b.join(' · ') : 'Unaligned');
    }
    const un = G.unionOf(id);
    const unionLine = un ? `<div class="hs" style="color:${un.color}">${U.esc(un.name)} · ${G.STAGE_LABEL[un.stage]}</div>` : '';
    const ownerLine = owner !== id ? `<div class="hs">Under ${U.esc(st.nations[owner].name)}</div>` : '';
    hc().innerHTML = `<div class="hn">${U.esc(n.name)}</div>${ownerLine}${unionLine}<div class="hs">${U.esc(line)}</div>`;
    hc().style.display = 'block';
    M.moveHover(e);
  };
  M.moveHover = function (e) {
    const p = e.containerPoint;
    const el = hc();
    const w = el.offsetWidth, h = el.offsetHeight;
    const W = M.map.getSize().x;
    el.style.left = (p.x + 16 + w > W ? p.x - w - 12 : p.x + 16) + 'px';
    el.style.top = Math.max(4, p.y - h - 8) + 'px';
  };
  M.unhover = function (id) {
    if (M.layers[id]) M.layers[id].setStyle(M.styleFor(id));
    hc().style.display = 'none';
  };

  // ---------- legend ----------
  M.renderLegend = function () {
    const st = G.state;
    const el = U.$('#legend');
    if (!st) { el.innerHTML = ''; return; }
    if (M.overlay === 'stability') {
      el.innerHTML = `<div class="lt">Domestic Stability</div><div class="grad"></div><div class="gl"><span>Collapse 0</span><span>50</span><span>100 Stable</span></div>`;
      return;
    }
    if (M.overlay === 'chokepoints') {
      const rows = [['#6fb48e', 'Open'], ['#d4a94e', 'Contested'], ['#d9766f', 'Blockaded']];
      el.innerHTML = `<div class="lt">Chokepoints &amp; Corridors</div>` + rows.map(([c, t]) => `<div class="li"><span class="sw" style="background:${M.soft(c)}"></span>${t}</div>`).join('') + `<div class="li muted" style="margin-top:6px;max-width:250px">Shaded states hold a chokepoint. Click a marker for access, bonuses and options.</div>`;
      return;
    }
    if (M.overlay === 'relations') {
      const rows = [[PLAYER_COLOR, 'Your realm'], ['#2fbf71', 'Allied (60+)'], ['#8fd16a', 'Friendly (20+)'], ['#7a8597', 'Neutral'], ['#e39b3b', 'Rival (−20)'], ['#e0453a', 'Hostile (−60)']];
      el.innerHTML = `<div class="lt">Relations with ${U.esc(st.nations[st.playerCode].name)}</div>` + rows.map(([c, t]) => `<div class="li"><span class="sw" style="background:${M.soft(c)}"></span>${t}</div>`).join('');
      return;
    }
    const used = new Map();
    (st.unions || []).forEach((u) => used.set(u.color, `${u.name} (${G.STAGE_LABEL[u.stage].toLowerCase()})`));
    if (!G.playerUnion()) used.set(PLAYER_COLOR, 'Your realm');
    for (const id in st.nations) {
      if (id === 'ATA') continue;
      const c = M.sovereignColor(id);
      if (used.has(c)) continue;
      const owner = G.ownerOf(id);
      const b = st.blocs.find((x) => x.color === c && x.members.includes(owner));
      let label = b ? b.short : null;
      if (!label) for (const nm in S26.SPHERES) if (S26.SPHERES[nm].color === c) label = nm;
      if (!label && c === '#6e5a36') label = 'African Union (other)';
      if (!label && c === LAND) label = 'Unaligned';
      if (label) used.set(c, label);
    }
    const items = [...used.entries()].map(([c, t]) => `<div class="li"><span class="sw" style="background:${M.soft(c)}"></span>${U.esc(t)}</div>`).join('');
    const own = G.playerUnion() ? `<div class="li"><span class="sw" style="background:none;box-shadow:inset 0 0 0 1.5px #e6c978"></span>Your realm (outline)</div>` : '';
    el.innerHTML = `<div class="lt">Sovereignty &amp; Blocs</div><div class="legend-cols">${items}${own}</div>`;
  };

  S26.Map = M;
})();
