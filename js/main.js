'use strict';
/* ============================================================
   Boot, scene setup and main loop
   ============================================================ */
const Game = {
  scene() { World.load(); },
  reset() {
    resetWorld();
    DUMMY_NO = 0;
    this.scene();
    World.frameCam(false);
  },
};

let lastT = 0, acc = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
  lastT = now;
  Input.frame(dt);
  if (!G.paused) {
    acc += dt * (G.slowmo ? 0.25 : 1);
    let n = 0;
    while (acc >= DT && n < 5) { simStep(); acc -= DT; n++; }
    if (n === 5) acc = 0;
    if (n && !G.timeStop) updateParticles(n * DT);
  }
  render(dt);
  UI.frame(dt);
  requestAnimationFrame(loop);
}

function boot() {
  initWorld();
  initRender(document.getElementById('view'));
  Input.init(R.cv);
  UI.init();
  UI.syncSim();
  Game.scene();
  World.frameCam(true);
  requestAnimationFrame((t) => { lastT = t; loop(t); });
}
window.addEventListener('DOMContentLoaded', boot);
