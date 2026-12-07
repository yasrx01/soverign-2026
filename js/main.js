/* Boot */
(function () {
  const { G, UI, Map: M } = S26;
  window.addEventListener('DOMContentLoaded', () => {
    if (!window.L || !window.WORLD_GEOJSON) {
      document.body.innerHTML = '<p style="padding:40px;font-family:sans-serif;color:#ddd">Failed to load map assets. Make sure the <code>vendor/</code> and <code>data/</code> folders sit next to index.html.</p>';
      return;
    }
    UI.bind();
    UI.initPanels();
    UI.renderAIPill();
    M.init();
    S26.Choke.initMap();
    if (G.loadSave()) {
      UI.selected = G.state.playerCode;
      UI.renderAll();
      M.select(G.state.playerCode);
    } else {
      M.renderLegend();
      UI.openNewGame();
    }
    window.addEventListener('beforeunload', () => G.save());
  });
})();
