/* Leaflet world map with three political overlays */
(function () {
  const U = S26.U, G = S26.G;
  const M = { overlay: 'sovereignty', selected: null, layers: {}, labels: [] };
  const PLAYER_COLOR = '#e8b84a';
  const UNALIGNED = '#343d4b';

  M.init = function () {
    const map = L.map('map', {
      zoomControl: false, worldCopyJump: false, minZoom: 2, maxZoom: 7, zoomSnap: 0.25, zoomDelta: 0.5,
      maxBounds: [[-75, -220], [88, 220]], maxBoundsViscosity: 0.8, attributionControl: true,
      renderer: L.svg({ padding: 0.5 }),
    }).setView([28, 15], 2.5);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.attributionControl.setPrefix(false).addAttribution('Borders: <a href="https://www.naturalearthdata.com/" target="_blank">Natural Earth</a> · <a href="https://leafletjs.com" target="_blank">Leaflet</a>');
    M.map = map;

    // graticule for the war-room feel
    const grat = [];
    for (let lon = -180; lon <= 180; lon += 30) grat.push([[-85, lon], [85, lon]]);
    for (let lat = -60; lat <= 80; lat += 20) grat.push([[lat, -180], [lat, 180]]);
    L.polyline(grat, { color: '#4cc2ff', weight: 0.5, opacity: 0.07, interactive: false }).addTo(map);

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

    // labels
    for (const f of window.WORLD_GEOJSON.features) {
      const p = f.properties;
      if (!p.playable && p.id !== 'GRL') continue;
      const icon = L.divIcon({ className: '', html: `<div class="map-label" data-id="${p.id}">${U.esc(p.name)}</div>`, iconSize: [0, 0] });
      const m = L.marker([p.ly, p.lx], { icon, interactive: false, keyboard: false }).addTo(map);
      M.labels.push({ id: p.id, min: p.minLabel || 5, m });
    }
    map.on('zoomend', M.updateLabels);
    map.on('click', (e) => { if (!e.originalEvent.defaultPrevented && e.originalEvent.target.id === 'map') { /* ocean click */ } });
    M.updateLabels();
  };

  M.updateLabels = function () {
    if (!M.map) return;
    const z = M.map.getZoom();
    const st = G.state;
    M.labels.forEach((l) => {
      const el = l.m.getElement()?.firstChild;
      if (!el) return;
      const owned = st && G.ownerOf(l.id) !== l.id;
      const show = !owned && l.min <= z + 0.9;
      el.classList.toggle('hide', !show);
      el.classList.toggle('player', !!st && G.ownerOf(l.id) === st.playerCode);
      if (st) el.textContent = st.nations[l.id].name;
    });
  };

  // ---------- colours ----------
  M.sovereignColor = function (id) {
    const st = G.state;
    if (!st) return UNALIGNED;
    const owner = G.ownerOf(id);
    if (owner === st.playerCode) return PLAYER_COLOR;
    const blocs = G.blocsOf(owner);
    const custom = blocs.find((b) => b.custom && G.isTerritorialBloc(b));
    if (custom) return custom.color;
    const terr = st.blocs.find((b) => !b.custom && b.members.includes(owner) && G.isTerritorialBloc(b));
    if (terr) return terr.color;
    for (const name in S26.SPHERES) if (S26.SPHERES[name].members.includes(owner)) return S26.SPHERES[name].color;
    if (blocs.find((b) => b.id === 'AU')) return '#6e5a36';
    return UNALIGNED;
  };

  M.fillFor = function (id) {
    const st = G.state;
    if (!st || id === 'ATA') return '#1a212b';
    const n = st.nations[id];
    if (M.overlay === 'stability') return U.stabColor(n.stab);
    if (M.overlay === 'relations') {
      const owner = G.ownerOf(id);
      if (owner === st.playerCode) return PLAYER_COLOR;
      return G.relLabel(st.nations[owner].rel).color;
    }
    return M.sovereignColor(id);
  };

  M.styleFor = function (id) {
    const st = G.state;
    const isPlayer = st && G.ownerOf(id) === st.playerCode;
    const sel = M.selected === id;
    const dependent = st && st.nations[id] && st.nations[id].owner !== id;
    return {
      fillColor: M.fillFor(id),
      fillOpacity: id === 'ATA' ? 0.5 : (dependent ? 0.62 : (M.overlay === 'sovereignty' && M.sovereignColor(id) === UNALIGNED ? 0.85 : 0.78)),
      color: sel ? '#ffffff' : (isPlayer ? '#ffd877' : '#0a0f16'),
      weight: sel ? 2.2 : (isPlayer ? 1.3 : 0.6),
      opacity: 1,
    };
  };

  M.refresh = function () {
    if (!M.geo) return;
    for (const id in M.layers) M.layers[id].setStyle(M.styleFor(id));
    if (M.selected && M.layers[M.selected]) M.layers[M.selected].bringToFront();
    M.updateLabels();
    M.renderLegend();
  };

  M.setOverlay = function (o) { M.overlay = o; M.refresh(); };

  M.select = function (id) {
    const prev = M.selected;
    M.selected = id;
    if (prev && M.layers[prev]) M.layers[prev].setStyle(M.styleFor(prev));
    if (id && M.layers[id]) { M.layers[id].setStyle(M.styleFor(id)); M.layers[id].bringToFront(); }
  };

  M.flyTo = function (id) {
    const l = M.layers[id];
    if (!l) return;
    const b = l.getBounds();
    const size = Math.max(b.getEast() - b.getWest(), b.getNorth() - b.getSouth());
    if (size > 120) { M.map.flyTo([28, 15], 2.5, { duration: 0.8 }); return; }
    M.map.flyToBounds(b, { padding: [60, 60], maxZoom: 5, duration: 0.9 });
  };

  // ---------- hover ----------
  const hc = () => U.$('#hovercard');
  M.hover = function (id, e) {
    const st = G.state; if (!st) return;
    const l = M.layers[id];
    if (M.selected !== id) l.setStyle({ weight: 1.6, color: '#cfe8ff' });
    const n = st.nations[id];
    const owner = G.ownerOf(id);
    let line;
    if (M.overlay === 'stability') line = `Stability ${Math.round(n.stab)}%`;
    else if (M.overlay === 'relations') line = owner === st.playerCode ? 'Your territory' : `${G.relLabel(st.nations[owner].rel).label} (${st.nations[owner].rel > 0 ? '+' : ''}${Math.round(st.nations[owner].rel)})`;
    else {
      const b = G.blocsOf(owner).filter(G.isTerritorialBloc).map((x) => x.short);
      line = owner === st.playerCode ? 'Your realm' : (b.length ? b.join(' · ') : 'Unaligned');
    }
    const ownerLine = owner !== id ? `<div class="hs">Under ${U.esc(st.nations[owner].name)}</div>` : '';
    hc().innerHTML = `<div class="hn">${U.esc(n.name)}</div>${ownerLine}<div class="hs">${U.esc(line)}</div>`;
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
    if (M.overlay === 'relations') {
      const rows = [['#e8b84a', 'Your realm'], ['#2fbf71', 'Allied (60+)'], ['#8fd16a', 'Friendly (20+)'], ['#7a8597', 'Neutral'], ['#e39b3b', 'Rival (−20)'], ['#e0453a', 'Hostile (−60)']];
      el.innerHTML = `<div class="lt">Relations with ${U.esc(st.nations[st.playerCode].name)}</div>` + rows.map(([c, t]) => `<div class="li"><span class="sw" style="background:${c}"></span>${t}</div>`).join('');
      return;
    }
    // sovereignty: show blocs that actually colour something
    const used = new Map();
    used.set(PLAYER_COLOR, 'Your realm');
    for (const id in st.nations) {
      if (id === 'ATA') continue;
      const c = M.sovereignColor(id);
      if (used.has(c)) continue;
      const owner = G.ownerOf(id);
      const b = st.blocs.find((x) => x.color === c && x.members.includes(owner));
      let label = b ? b.short : null;
      if (!label) for (const nm in S26.SPHERES) if (S26.SPHERES[nm].color === c) label = nm;
      if (!label && c === '#6e5a36') label = 'African Union (other)';
      if (!label && c === UNALIGNED) label = 'Unaligned';
      if (label) used.set(c, label);
    }
    const items = [...used.entries()].map(([c, t]) => `<div class="li"><span class="sw" style="background:${c}"></span>${U.esc(t)}</div>`).join('');
    el.innerHTML = `<div class="lt">Sovereignty &amp; Blocs</div><div class="legend-cols">${items}</div>`;
  };

  S26.Map = M;
})();
