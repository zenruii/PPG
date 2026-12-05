'use strict';
/* ============================================================
   Boot, scene setup and main loop
   ============================================================ */
const Game = {
  /* Crossroads: a calm play area on the first screen, with the bigger toys one pan away on each side */
  scene() {
    // left edge: a crewed Sherman and a watchtower with a lookout under a hanging lamp
    spawnItem('sherman', -22, 0, false);
    const T = spawnItem('tower', -15.5, 0, false);
    const roof = T && T.parts.filter((e) => e.def.comp === 'bslab').pop();
    if (roof) T.hang(0.75, 7.4, roof, 0.55);
    new Dummy(-15.9, 5.25, 1);
    // cover and crates
    spawnItem('crate', -11.6, 0.4); spawnItem('crate_s', -10.8, 0.25);
    for (const [x, y] of [[-9.95, 0.12], [-9.2, 0.12], [-8.45, 0.12], [-9.6, 0.36], [-8.85, 0.36], [-9.2, 0.6]]) spawnItem('sandbag', x, y);
    // weapon rack
    spawnItem('platform', -5.8, 1.05);
    spawnItem('glock', -6.9, 1.2);
    spawnItem('ak47', -5.85, 1.22);
    spawnItem('mossberg', -4.75, 1.22);
    spawnItem('katana', -6.6, 0.1);
    spawnItem('grenade', -5.2, 0.1);
    spawnItem('bat', -4.2, 0.1);
    // the spawn: a lit sign on two posts over three dummies in rising armour
    for (const x of [-2.5, 2.5]) spawnPart('hx_bbeam', { len: 3.3, h: 0.16, style: 'steel', vert: true, paint: '#d8d8d4' }, x, 1.67);
    spawnPart('hx_bsign', { w: 5.4, h: 0.75, text: ['VOIDBOX'], bg: '#1f2229', fg: '#f2c230' }, 0, 3.72);
    for (const e of G.entities) if (e.def && (e.def.comp === 'bsign' || e.def.comp === 'bbeam') && Math.abs(e.body.getPosition().x) < 3) autoWeld(e.body, 3);
    new Dummy(-1.3, 0, -1);
    spawnItem('dummy_light', 0, 0, false);
    spawnItem('dummy_heavy', 1.3, 0, false);
    spawnItem('glass', 3.6, 0.61);
    // the cottage, fully in frame, with someone home
    buildHouse(8.5, 0, false);
    new Dummy(7.4, 0.3, -1);
    // right edge: a sedan lined up on a ramp with a barrel past it
    spawnItem('sedan', 16.2, 0, false);
    spawnItem('ramp', 20.6, 0);
    spawnItem('barrel', 23.6, 0.45);
  },
  reset() {
    resetWorld();
    DUMMY_NO = 0;
    this.scene();
    Cam.tx = 0.4; Cam.ty = 3.2; Cam.tz = Math.max(30, Math.min(80, R.W / 25.5));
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
  Cam.tz = Cam.z = Math.max(30, Math.min(80, R.W / 25.5));
  Cam.tx = Cam.x = 0.4; Cam.ty = Cam.y = 3.2;
  if (window.innerWidth < 760) { Cam.tz = Cam.z = 40; Cam.tx = Cam.x = -0.5; }
  requestAnimationFrame((t) => { lastT = t; loop(t); });
}
window.addEventListener('DOMContentLoaded', boot);
