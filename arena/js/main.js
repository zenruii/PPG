'use strict';
// UI flow, input, and the host / client game loops.

const $ = id => document.getElementById(id);
const R = new Renderer($('game'));

const G = {
  mode: null,           // null (menu) | 'host' | 'client'
  match: null,          // host's Match
  hostNet: null, clientNet: null, code: null,
  me: -1, st: null,
  pending: [],          // host: events waiting for the next snapshot
  // client side
  snaps: [], tickF: 0, evq: [], pred: null, err: { x: 0, y: 0 }, hist: [], seq: 0, serverMe: null, ping: null,
  lastRound: -1, lastMap: -1, lastCount: -1, fightShown: 0,
};

// ------------------------------------------------------------------ input

const KEYMAP = {
  KeyA: BTN.L, ArrowLeft: BTN.L, KeyD: BTN.R, ArrowRight: BTN.R,
  KeyW: BTN.UP, Space: BTN.UP, ArrowUp: BTN.UP, KeyS: BTN.DOWN, ArrowDown: BTN.DOWN,
  KeyQ: BTN.THROW, KeyE: BTN.PICK, KeyF: BTN.FIRE, KeyJ: BTN.FIRE,
};
const keys = new Set();
let mouseFire = false, held = 0, pressedAcc = 0;
const mouse = { x: innerWidth / 2, y: innerHeight / 2 };

function typing(e) { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA'); }
function recomputeHeld() { held = mouseFire ? BTN.FIRE : 0; for (const k of keys) held |= KEYMAP[k] || 0; }

addEventListener('keydown', e => {
  if (typing(e)) return;
  if (e.code === 'Escape') { togglePause(); return; }
  if (e.code === 'KeyM') { $('btnMute').textContent = Sfx.toggleMute() ? 'Sound: off' : 'Sound: on'; return; }
  if (e.code === 'Enter' && G.match && G.match.phase === 'over') { G.match.toLobby(); return; }
  const bit = KEYMAP[e.code];
  if (!bit || !inGame()) return;
  e.preventDefault();
  if (!e.repeat) { keys.add(e.code); pressedAcc |= bit; recomputeHeld(); }
});
addEventListener('keyup', e => { if (keys.delete(e.code)) recomputeHeld(); });
addEventListener('blur', () => { keys.clear(); mouseFire = false; recomputeHeld(); });
addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
$('game').addEventListener('mousedown', e => {
  Sfx.init();
  if (!inGame()) return;
  if (e.button === 0) { mouseFire = true; pressedAcc |= BTN.FIRE; }
  if (e.button === 2) pressedAcc |= BTN.THROW;
  recomputeHeld();
});
addEventListener('mouseup', e => { if (e.button === 0) { mouseFire = false; recomputeHeld(); } });
$('game').addEventListener('contextmenu', e => e.preventDefault());

function inGame() { return G.mode !== null && G.st && G.st.phase !== 'lobby' && $('pause').classList.contains('hidden'); }

function aimFrom(px, py) {
  const w = R.toWorld(mouse.x, mouse.y);
  return Math.atan2(w.y - (py - SHOULDER), w.x - px);
}

// ------------------------------------------------------------------ fixed-rate ticking

// A worker timer keeps the host simulating even if its tab is in the background.
let lastPump = performance.now(), acc = 0;
try {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),8)'], { type: 'text/javascript' })));
  w.onmessage = pump;
} catch (_) { setInterval(pump, 8); }

function pump() {
  const now = performance.now();
  acc += Math.min(0.25, (now - lastPump) / 1000);
  lastPump = now;
  while (acc >= DT) { acc -= DT; fixedTick(); }
}

function fixedTick() {
  if (G.mode === 'client') clientTick();
  else if (G.mode === 'host') hostTick(G.match);
}

function hostTick(m) {
  const sim = m.sim;
  if (sim && m.phase !== 'lobby') {
    const p = sim.players.get(G.me);
    if (p && p.alive) { p.inBtn = held; p.inPressed |= pressedAcc; p.aim = aimFrom(p.x, p.y); }
  }
  pressedAcc = 0;
  m.update();
  const view = { roster: m.roster };
  for (const s of new Set([sim, m.sim])) {
    if (!s) continue;
    for (const e of s.events) {
      e.k = m.tick;
      R.event(e, true, view, G.me);
      G.pending.push(e);
    }
    s.events.length = 0;
  }
  if (m.dirty || (m.tick % 60 === 0)) {
    const changed = m.dirty;
    m.dirty = false;
    const st = m.state();
    applyState(st);
    if (changed || m.tick % 60 === 0) G.hostNet.broadcast(st);
  }
  if (m.sim && m.tick % 2 === 0) {
    const s = m.sim;
    G.hostNet.broadcast({
      t: 's', k: m.tick,
      p: [...s.players.values()].map(packPlayer),
      w: s.items.map(it => packItem(it, s)),
      e: G.pending,
    });
    G.pending = [];
  }
}

function clientTick() {
  G.tickF += 1;
  const st = G.st;
  if (st && st.phase !== 'lobby' && G.pred) {
    const frozen = st.phase === 'countdown' && G.tickF < st.phaseEnd;
    const map = MAPS[st.map];
    const aim = aimFrom(G.pred.x, G.pred.y);
    G.seq++;
    G.clientNet.send({ t: 'i', s: G.seq, b: held, p: pressedAcc, a: Math.round(aim * 1000) / 1000 });
    const b = frozen ? 0 : held, p = frozen ? 0 : pressedAcc;
    G.hist.push({ s: G.seq, b, p });
    if (G.hist.length > 120) G.hist.shift();
    if (map) stepMove(G.pred, b, p, map);
  }
  pressedAcc = 0;
  const rt = renderTick();
  const view = { roster: st ? st.roster : [] };
  while (G.evq.length && G.evq[0].k <= rt) R.event(G.evq.shift(), false, view, G.me);
}

function renderTick() { return G.tickF - 5; }

// ------------------------------------------------------------------ client networking

function onClientData(msg) {
  G.lastMsg = performance.now();
  switch (msg.t) {
    case 'bye': leaveGame('The host ended the game.'); break;
    case 'welcome': G.me = msg.id; break;
    case 'st': applyState(msg); break;
    case 's': onSnapshot(msg); break;
    case 'pong': G.ping = Math.round(performance.now() - msg.c); break;
    case 'full': leaveGame('That room is full.'); break;
  }
}

function onSnapshot(s) {
  if (!G.st || G.st.phase === 'lobby') return;
  if (Math.abs(s.k - G.tickF) > 30) G.tickF = s.k; else G.tickF += (s.k - G.tickF) * 0.06;
  G.snaps.push(s);
  while (G.snaps.length > 2 && G.snaps[1].k < renderTick() - 10) G.snaps.shift();
  for (const e of s.e) G.evq.push(e);

  const mine = s.p.find(a => a[0] === G.me);
  const map = MAPS[G.st.map];
  if (!mine || !map) { G.pred = null; G.serverMe = null; return; }
  const sp = unpackPlayer(mine);
  G.serverMe = sp;
  if (!sp.alive) { G.pred = null; return; }
  const np = {};
  for (const k of MV_KEYS) np[k] = sp[k];
  G.hist = G.hist.filter(h => h.s > sp.ack);
  for (const h of G.hist) stepMove(np, h.b, h.p, map);
  if (G.pred) {
    G.err.x += G.pred.x - np.x; G.err.y += G.pred.y - np.y;
    if (Math.hypot(G.err.x, G.err.y) > 140) G.err.x = G.err.y = 0;
  }
  G.pred = np;
}

setInterval(() => {
  const now = performance.now();
  if (G.mode === 'client') {
    G.clientNet.send({ t: 'ping', c: now });
    if (now - G.lastMsg > 7000) leaveGame('Lost connection to the host.');
  }
  if (G.mode === 'host') {
    for (const c of [...G.hostNet.conns]) {
      if (now - (c.lastMsg || now) > 10000) { G.hostNet.conns.delete(c); try { c.close(); } catch (_) { /* ignore */ } onHostLeave(c); }
    }
  }
}, 1000);

addEventListener('pagehide', () => {
  if (G.mode === 'host') G.hostNet.broadcast({ t: 'bye' });
  if (G.mode === 'client') G.clientNet.send({ t: 'bye' });
});

// ------------------------------------------------------------------ host networking

function onHostData(conn, msg) {
  const m = G.match;
  conn.lastMsg = performance.now();
  switch (msg.t) {
    case 'bye': G.hostNet.conns.delete(conn); try { conn.close(); } catch (_) { /* ignore */ } onHostLeave(conn); break;
    case 'hello': {
      if (conn.pid) return;
      const r = m.add(msg.name, msg.color);
      if (!r) { G.hostNet.send(conn, { t: 'full' }); setTimeout(() => conn.close(), 500); return; }
      conn.pid = r.id;
      G.hostNet.send(conn, { t: 'welcome', id: r.id });
      R.addFeed(`${r.name} joined`, r.color);
      break;
    }
    case 'i':
      if (conn.pid && typeof msg.s === 'number') m.queueInput(conn.pid, { s: msg.s | 0, b: msg.b | 0, p: msg.p | 0, a: +msg.a });
      break;
    case 'ping': G.hostNet.send(conn, { t: 'pong', c: msg.c }); break;
  }
}

function onHostLeave(conn) {
  if (!conn.pid || !G.match) return;
  if (conn.left) return;
  conn.left = true;
  const r = G.match.get(conn.pid);
  if (r) R.addFeed(`${r.name} left`, r.color);
  G.match.remove(conn.pid);
}

// ------------------------------------------------------------------ state + screens

function show(id) {
  for (const s of ['menu', 'lobby']) $(s).classList.toggle('hidden', s !== id);
  $('ingame').classList.toggle('hidden', id !== null);
  document.body.classList.toggle('playing', id === null && G.mode !== null);
}

function applyState(st) {
  const prev = G.st;
  G.st = st;
  if (st.phase !== 'lobby' && (st.round !== G.lastRound || st.map !== G.lastMap)) {
    G.lastRound = st.round; G.lastMap = st.map;
    R.reset(st.map);
    G.snaps = []; G.evq = []; G.hist = []; G.pred = null; G.err = { x: 0, y: 0 }; G.fightShown = 0;
    if (G.mode === 'client') {
      // Seed prediction from our spawn on the next snapshot.
      G.pred = null;
    }
  }
  if (st.phase === 'lobby') {
    G.lastRound = -1;
    show('lobby'); renderLobby(st);
  } else {
    show(null);
  }
  if (prev && prev.phase !== st.phase) {
    if (st.phase === 'play') { Sfx.go(); G.fightShown = performance.now(); }
    if (st.phase === 'over') Sfx.win();
  }
}

function renderLobby(st) {
  const isHost = G.mode === 'host';
  $('roomCode').textContent = G.code || '';
  const ul = $('plist');
  ul.innerHTML = '';
  for (const r of st.roster) {
    const li = document.createElement('li');
    const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = r.color;
    const nm = document.createElement('span'); nm.textContent = r.name; nm.className = 'pname';
    li.append(dot, nm);
    const tags = [];
    if (r.id === st.roster[0].id) tags.push('host');
    if (r.id === G.me) tags.push('you');
    if (tags.length) { const t = document.createElement('span'); t.className = 'tags'; t.textContent = tags.join(' · '); li.append(t); }
    ul.append(li);
  }
  $('pcount').textContent = `${st.roster.length} / ${MAX_PLAYERS} players`;
  $('hostOpts').classList.toggle('hidden', !isHost);
  $('waitMsg').classList.toggle('hidden', isHost);
  const route = G.clientNet && G.clientNet.route ? ` · connected ${G.clientNet.route === 'relay' ? 'via relay' : 'directly'}` : '';
  $('waitMsg').textContent = `Waiting for the host to start… (${st.total} rounds)${route}`;
  if (isHost) {
    $('btnStart').disabled = st.roster.length < 2;
    $('btnStart').textContent = st.roster.length < 2 ? 'Waiting for a 2nd player…' : 'Start match';
  }
}

function leaveGame(msg) {
  if (G.hostNet) G.hostNet.close();
  if (G.clientNet) G.clientNet.close();
  G.hostNet = G.clientNet = null; G.mode = null; G.match = null; G.code = null; G.me = -1; G.st = null;
  G.snaps = []; G.evq = []; G.pred = null; G.lastRound = -1; G.lastMap = -1;
  $('pause').classList.add('hidden');
  R.feed.length = 0;
  history.replaceState(null, '', location.pathname + keepNetParams());
  R.reset(0);
  show('menu');
  $('menuMsg').textContent = msg || '';
}

function keepNetParams() {
  const q = new URLSearchParams(location.search), out = new URLSearchParams();
  for (const k of ['peerhost', 'peerport', 'peerpath', 'peersecure']) if (q.get(k)) out.set(k, q.get(k));
  const s = out.toString();
  return s ? '?' + s : '';
}

function togglePause() {
  if (G.mode === null) return;
  $('pause').classList.toggle('hidden');
  keys.clear(); mouseFire = false; recomputeHeld();
}

// ------------------------------------------------------------------ menu actions

let myColor = localStorage.getItem('ss-color') || PLAYER_COLORS[(Math.random() * PLAYER_COLORS.length) | 0];
$('name').value = localStorage.getItem('ss-name') || '';
function myName() {
  const n = $('name').value.trim().slice(0, 14) || 'Stick' + ((Math.random() * 90 + 10) | 0);
  localStorage.setItem('ss-name', n); $('name').value = n;
  return n;
}
function renderSwatches() {
  const c = $('colors'); c.innerHTML = '';
  for (const col of PLAYER_COLORS) {
    const b = document.createElement('button');
    b.className = 'swatch' + (col === myColor ? ' on' : ''); b.style.background = col; b.title = 'Pick colour';
    b.onclick = () => { myColor = col; localStorage.setItem('ss-color', col); renderSwatches(); };
    c.append(b);
  }
}
renderSwatches();

function busy(on, text) {
  for (const id of ['btnHost', 'btnJoin']) $(id).disabled = on;
  $('menuMsg').textContent = text || '';
}

function enterAsHost() {
  G.mode = 'host'; G.match = new Match();
  G.match.total = +$('rounds').value;
  const r = G.match.add(myName(), myColor);
  G.me = r.id;
  G.match.dirty = true;
}

$('btnHost').onclick = async () => {
  Sfx.init(); busy(true, 'Creating room…');
  const net = new HostNet({ onData: onHostData, onLeave: onHostLeave });
  try {
    const code = await net.start();
    G.hostNet = net; G.code = code;
    enterAsHost();
    busy(false);
    history.replaceState(null, '', location.pathname + '?room=' + code + keepNetParams().replace('?', '&'));
  } catch (e) { busy(false, e.message); }
};

$('btnJoin').onclick = async () => {
  const code = $('code').value.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) { $('menuMsg').textContent = 'Room codes are 4 letters.'; return; }
  Sfx.init(); busy(true, `Joining ${code}…`);
  const net = new ClientNet({ onData: onClientData, onClose: () => leaveGame('Disconnected from the host.') });
  try {
    await net.join(code);
    G.clientNet = net; G.code = code; G.mode = 'client'; G.st = null; G.lastMsg = performance.now();
    net.send({ t: 'hello', name: myName(), color: myColor });
    busy(false);
    show('lobby');
    $('plist').innerHTML = '<li>Connecting…</li>';
    $('roomCode').textContent = code; $('hostOpts').classList.add('hidden'); $('waitMsg').classList.remove('hidden');
  } catch (e) { busy(false, e.message); }
};
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnJoin').click(); });


$('btnCopy').onclick = async () => {
  const url = location.origin + location.pathname + '?room=' + G.code + keepNetParams().replace('?', '&');
  try { await navigator.clipboard.writeText(url); $('btnCopy').textContent = 'Copied!'; }
  catch (_) { prompt('Copy this link:', url); }
  setTimeout(() => { $('btnCopy').textContent = 'Copy invite link'; }, 1500);
};
$('rounds').onchange = () => { G.match.total = +$('rounds').value; G.match.dirty = true; };
$('btnStart').onclick = () => { Sfx.init(); G.match.start(+$('rounds').value); };
$('btnLeave').onclick = () => leaveGame();
$('btnResume').onclick = () => togglePause();
$('btnQuit').onclick = () => leaveGame();
$('btnMute').onclick = () => { $('btnMute').textContent = Sfx.toggleMute() ? 'Sound: off' : 'Sound: on'; };
$('btnMute').textContent = Sfx.muted ? 'Sound: off' : 'Sound: on';
$('btnMenu').onclick = () => togglePause();

// ------------------------------------------------------------------ render loop

function lerpAngle(a, b, t) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }

function viewFromMatch(m, me) {
  const s = m.sim;
  if (!s) return null;
  const players = [...s.players.values()];
  let reticle = null;
  const mp = s.players.get(me);
  if (mp && mp.alive) reticle = R.toWorld(mouse.x, mouse.y);
  return {
    mapIdx: s.mapIdx, roster: m.roster, me, reticle, players,
    items: s.items.map(it => ({ id: it.id, t: it.t, x: it.x, y: it.y, rot: it.rot, ground: it.ground, empty: s.isEmpty(it), life: it.life })),
    bullets: s.bullets,
    meP: mp,
  };
}

function viewFromSnaps() {
  const st = G.st;
  if (!st || !G.snaps.length) return null;
  const rt = renderTick();
  let a = G.snaps[0], b = G.snaps[G.snaps.length - 1];
  for (let i = 0; i < G.snaps.length - 1; i++) {
    if (G.snaps[i].k <= rt && G.snaps[i + 1].k >= rt) { a = G.snaps[i]; b = G.snaps[i + 1]; break; }
  }
  if (rt >= G.snaps[G.snaps.length - 1].k) a = b = G.snaps[G.snaps.length - 1];
  const t = b.k === a.k ? 1 : clamp((rt - a.k) / (b.k - a.k), 0, 1);
  const prevById = new Map(a.p.map(p => [p[0], p]));
  const players = b.p.map(pb => {
    const vb = unpackPlayer(pb), pa = prevById.get(pb[0]);
    if (pa) {
      const va = unpackPlayer(pa);
      vb.x = va.x + (vb.x - va.x) * t; vb.y = va.y + (vb.y - va.y) * t;
      vb.vx = va.vx + (vb.vx - va.vx) * t; vb.vy = va.vy + (vb.vy - va.vy) * t;
      vb.aim = lerpAngle(va.aim, vb.aim, t);
      if (t < 0.5) { vb.alive = va.alive; vb.ground = va.ground; vb.wall = va.wall; }
    }
    return vb;
  });
  // our own stick: predicted position, live aim, latest server state for everything else
  let reticle = null, meP = null;
  const latest = G.serverMe;
  const idx = players.findIndex(p => p.id === G.me);
  if (idx >= 0 && G.pred && latest && latest.alive) {
    const v = players[idx];
    Object.assign(v, latest);
    for (const k of MV_KEYS) v[k] = G.pred[k];
    v.x += G.err.x; v.y += G.err.y; v.alive = true;
    v.aim = aimFrom(G.pred.x, G.pred.y);
    reticle = R.toWorld(mouse.x, mouse.y);
    meP = v;
  } else if (idx >= 0) meP = players[idx];
  const itemsPrev = new Map(a.w.map(w => [w[0], w]));
  const items = b.w.map(wb => {
    const ib = unpackItem(wb), wa = itemsPrev.get(wb[0]);
    if (wa) { const ia = unpackItem(wa); ib.x = ia.x + (ib.x - ia.x) * t; ib.y = ia.y + (ib.y - ia.y) * t; ib.rot = lerpAngle(ia.rot, ib.rot, t); }
    return ib;
  });
  return { mapIdx: st.map, roster: st.roster, me: G.me, reticle, players, items, bullets: [...R.cbullets.values()], meP };
}

function buildHud(view, st, nowTick) {
  const h = {
    roster: st.roster, me: G.me, phase: st.phase, round: st.round, total: st.total, tiebreak: st.tiebreak,
    sudden: st.sudden, mapName: MAPS[st.map] ? MAPS[st.map].name : '',
    alive: new Set(view.players.filter(p => p.alive).map(p => p.id)),
    ping: G.mode === 'client' ? G.ping : null,
  };
  const nameOf = id => { const r = st.roster.find(q => q.id === id); return r ? r.name : '?'; };
  const colorOf = id => { const r = st.roster.find(q => q.id === id); return r ? r.color : '#fff'; };
  const meP = view.meP;
  if (meP && meP.alive) { h.weapon = meP.wep ? meP.wep.t : null; h.ammo = meP.wep ? meP.wep.ammo : 0; }
  const left = Math.max(0, (st.phaseEnd - nowTick) / TICK_RATE);
  if (st.phase === 'countdown') {
    const n = Math.ceil(left);
    h.banner = st.round > st.total ? 'TIEBREAKER' : `ROUND ${st.round}`;
    h.sub = `${h.mapName}  ·  ${n > 0 ? n : 'GO'}`;
    if (n !== G.lastCount && n > 0) { G.lastCount = n; Sfx.count(); }
  } else if (st.phase === 'play' && performance.now() - G.fightShown < 800) {
    h.banner = 'FIGHT!'; h.bannerColor = '#ffd60a';
  } else if (st.phase === 'score') {
    if (st.winner >= 0) { h.banner = `${nameOf(st.winner)} wins the round!`; h.bannerColor = colorOf(st.winner); }
    else h.banner = 'Draw! Nobody scores.';
    h.sub = (st.tiebreak && st.round >= st.total) ? 'Tied at the top: tiebreaker round next!' : `Next round in ${Math.ceil(left)}`;
  } else if (st.phase === 'over') {
    h.banner = `${nameOf(st.champ)} WINS THE MATCH!`; h.bannerColor = colorOf(st.champ);
    h.sub = st.roster.slice().sort((a, b) => b.wins - a.wins).map(r => `${r.name} ${r.wins}`).join('   ·   ');
    h.note = G.mode === 'host' ? `Back to the lobby in ${Math.ceil(left)}s (or press Enter)` : `Back to the lobby in ${Math.ceil(left)}s`;
  }
  if (!h.note && st.phase !== 'over') {
    const r = st.roster.find(q => q.id === G.me);
    if (r && r.spec) h.note = "You joined mid-match: you'll spawn next round.";
    else if (meP && !meP.alive && st.phase === 'play') h.note = "You're out! Watch the rest of the round.";
  }
  return h;
}

let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  pump();
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  G.err.x *= 0.85; G.err.y *= 0.85;

  let view = null, st = G.st, nowTick = 0;
  if (G.mode === 'client') { view = viewFromSnaps(); nowTick = G.tickF; }
  else if (G.mode === 'host') { view = G.match ? viewFromMatch(G.match, G.me) : null; nowTick = G.match ? G.match.tick : 0; }

  const mapIdx = view ? view.mapIdx : 0;
  R.update(dt, MAPS[mapIdx] || MAPS[0]);
  if (!view) view = { mapIdx, roster: [], me: -1, players: [], items: [], bullets: [] };
  if (G.mode !== null && st && st.phase !== 'lobby') view.hud = buildHud(view, st, nowTick);
  document.body.style.cursor = view.reticle && $('pause').classList.contains('hidden') ? 'none' : '';
  R.draw(view);
}

// ------------------------------------------------------------------ boot

(function boot() {
  const q = new URLSearchParams(location.search);
  const room = (q.get('room') || '').toUpperCase();
  if (/^[A-Z]{4}$/.test(room)) { $('code').value = room; $('menuMsg').textContent = `Invite for room ${room}: pick a name and press Join.`; }
  if (typeof Peer === 'undefined') { $('btnHost').disabled = $('btnJoin').disabled = true; $('menuMsg').textContent = 'Networking library failed to load: online play is unavailable.'; }
  R.reset(0);
  show('menu');
  requestAnimationFrame(frame);
})();
