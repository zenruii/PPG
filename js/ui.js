'use strict';
/* ============================================================
   Input, tools and the HTML interface
   ============================================================ */
const TOOLS = [
  { id: 'drag', name: 'Grab', key: '1', hint: 'Drag to grab and throw. Drag empty space to pan.' },
  { id: 'pin', name: 'Pin', key: '2', hint: 'Click an object to pin it in place. Click a pin to remove it.' },
  { id: 'rope', name: 'Rope', key: '3', hint: 'Click two points to tie a rope. Empty space anchors to the world.' },
  { id: 'explode', name: 'Explode', key: '4', hint: 'Click anywhere to set off an explosion.' },
  { id: 'ignite', name: 'Ignite', key: '5', hint: 'Click a dummy or anything wooden to set it on fire.' },
  { id: 'heal', name: 'Heal', key: '6', hint: 'Click a dummy to fully heal and revive it.' },
  { id: 'delete', name: 'Delete', key: '7', hint: 'Click anything to delete it, or drag a box to select everything inside, then press Enter.' },
  { id: 'weld', name: 'Weld', key: '8', hint: 'Click two objects to weld them together. Click a weld to cut it. Building parts weld themselves when placed.' },
];

const Input = {
  sx: 0, sy: 0, wx: 0, wy: 0, over: false,
  drag: null, tool: 'drag', placing: null, placeFlip: false, placeAng: 0,
  ropeStart: null, weldStart: null, box: null, sel: new Set(), pan: null, rmb: null, keys: new Set(), holdEnt: null,
  pointers: new Map(), pinch: null, hoverEnt: null,

  isHeld(b) { return !!(this.drag && this.drag.body === b); },

  pick(wx, wy, o = {}) {
    const r = 7 / Cam.z;
    const pts = [[0, 0]];
    for (let i = 0; i < 8; i++) pts.push([Math.cos(i * TAU / 8) * r, Math.sin(i * TAU / 8) * r]);
    let best = null, bestScore = -1e9;
    pts.forEach(([dx, dy], k) => {
      for (const fx of bodiesAt(v2(wx + dx, wy + dy))) {
        const b = fx.getBody();
        const ud = b.getUserData();
        if (!ud || ud.isGround) continue;
        const e = ud.ent;
        if (!e || e.dead) continue;
        if (o.dynamic && !b.isDynamic()) continue;
        // a seated crewman can be grabbed through the glass and panels around him
        const score = (e.z || 0) + (k === 0 ? 1000 : 0) + (b.isDynamic() ? 100 : 0) + (e.kind === 'dummy' && e.seat ? 6 : 0);
        if (score > bestScore) { bestScore = score; best = { fx, body: b, ent: e }; }
      }
    });
    return best;
  },

  connectedMass(body) {
    const seen = new Set([body]);
    const stack = [body];
    let m = 0;
    while (stack.length && seen.size < 60) {
      const b = stack.pop();
      if (b.isDynamic()) m += b.getMass();
      for (let je = b.getJointList(); je; je = je.next) {
        if (je.joint.getType() === 'mouse-joint') continue;
        const o = je.other;
        if (!seen.has(o) && o.isDynamic()) { seen.add(o); stack.push(o); }
      }
    }
    return Math.min(m, 400);
  },

  startDrag(hit, p) {
    this.endDrag();
    const b = hit.body;
    const m = this.connectedMass(b);
    const j = G.world.createJoint(new PL.MouseJoint({ maxForce: m * 60 + 50, frequencyHz: 6, dampingRatio: 0.9 }, G.ground, b, v2(p.x, p.y)));
    const holdable = hit.ent.kind !== 'dummy';
    this.drag = { j, body: b, ent: hit.ent, hold: holdable, holdAngle: b.getAngle(), m, wasBullet: b.isBullet() };
    Undo.beginMove(hit.ent);
    b.setBullet(true);
    b.setAwake(true);
    if (hit.ent.kind !== 'dummy' && hit.ent.activatable) this.lastEnt = hit.ent;
    Sound.play('spawn', 0.3);
  },
  endDrag() {
    if (!this.drag) return;
    killJoint(this.drag.j);
    if (!this.drag.body._dead) this.drag.body.setBullet(this.drag.wasBullet);
    // drop a dummy onto an empty vehicle seat and it sits down
    if (this.drag.ent.kind === 'dummy' && typeof trySeatNear === 'function' && trySeatNear(this.drag.ent)) Sound.play('click', 0.5);
    if (this.holdEnt && this.holdEnt === this.drag.ent) { this.holdEnt.releaseActivate(); this.holdEnt = null; }
    // thrusters and boosters let go of the cursor onto whatever they are touching
    const de = this.drag.ent;
    if (de.def && de.def.attach && !de.dead) Undo.wrap(() => attachTouching(de.body), 'attach');
    Undo.endMove();
    this.drag = null;
  },

  applyDrag(dt) {
    if (this.holdEnt) { if (this.holdEnt.dead) this.holdEnt = null; else this.holdEnt.holdActivate(dt); }
    const d = this.drag;
    if (!d) return;
    if (d.body._dead || d.j._dead || d.ent.dead) { this.drag = null; return; }
    // never pull the held object into the ground: keep its lowest point above the surface
    const anchor = d.j.getAnchorB();
    let minY = 1e9;
    for (let fx = d.body.getFixtureList(); fx; fx = fx.getNext()) minY = Math.min(minY, fx.getAABB(0).lowerBound.y);
    const floorY = anchor.y - minY + 0.02 + groundY(this.wx);
    d.j.setTarget(v2(clamp(this.wx, -BOX.w / 2 + 0.3, BOX.w / 2 - 0.3), Math.min(BOX.h - 0.3, Math.max(this.wy, floorY))));
    { const tg = d.j.getTarget(), an = d.j.getAnchorB(); d.pull = v2(tg.x - an.x, tg.y - an.y); d.strain = Math.hypot(d.pull.x, d.pull.y); }
    // re-measure what is attached (an impaled dummy adds its weight) so a held blade can be pushed through
    d.mt = (d.mt || 0) - dt;
    if (d.mt <= 0) { d.mt = 0.2; d.m = this.connectedMass(d.body); d.j.setMaxForce(d.m * 60 + 50); }
    if (this.keys.has('KeyQ')) d.holdAngle += 3 * dt;
    if (this.keys.has('KeyE')) d.holdAngle -= 3 * dt;
    if (d.hold) {
      const b = d.body;
      const a = angNorm(b.getAngle() - d.holdAngle);
      const w = b.getAngularVelocity();
      const I = b.getInertia();
      const t = clamp((-a * 16 - w) * I / (DT * 5), -(I * 1500 + 25), I * 1500 + 25);
      b.applyTorque(t, true);
    }
  },

  activateEnt(e) {
    if (!e || e.dead) return;
    if (e.kind === 'dummy') { G.selected = G.selected === e ? null : e; return; }
    if (!e.activatable) return;
    e.activate();
    this.holdEnt = e;
  },

  /* R: drop another copy of the last catalog item at the cursor */
  spawnArmed() {
    const d = UI.armed;
    if (!d) return;
    this.placeDef(d, this.wx, this.wy);
  },

  /* where a placed item goes: buildings sit on the ground, parts rest on what is below the cursor */
  placeAt(d, x, y) {
    if (d.ground) { const bb = d.bb || [-1, 0, 1, 1]; return { x, y: groundMax(x + bb[0], x + bb[2]) }; }
    if (d.snap && typeof snapPlace === 'function') return snapPlace(d, x, y, this.placeFlip, this.placeAng);
    return { x, y };
  },
  placeDef(d, x, y) { return Undo.wrap(() => this.placeDef0(d, x, y), 'place ' + d.name.toLowerCase()); },
  placeDef0(d, x, y) {
    const q = this.placeAt(d, x, y);
    const e = spawnItem(d.id, q.x, q.y, this.placeFlip, this.placeAng);
    if (e && e.body && d.part && typeof autoWeld === 'function') autoWeld(e.body);
    else if (e && e.body && typeof isComp === 'function' && isComp(e)) autoJoin(e);
    else if (e && e.body && d.attach && !attachTouching(e.body)) {
      // nothing at the cursor: set it down on whatever is below and fix it there
      e.body.setActive(false);   // so the snap ray doesn't land on the thing itself
      const q2 = snapPlace(d, x, y, this.placeFlip, this.placeAng);
      e.body.setActive(true);
      e.body.setTransform(v2(q2.x, q2.y), e.body.getAngle());
      attachTouching(e.body);
    }
    Sound.play('spawn', 0.5);
    return e;
  },
  spawnPlacing(x, y) { this.placeDef(this.placing, x, y); },

  /* ---- box selection (Delete tool) ---- */
  boxEnts(x0, y0, x1, y1) {
    const lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1);
    const out = new Set();
    G.world.queryAABB(new PL.AABB(v2(lx, ly), v2(hx, hy)), (fx) => {
      const b = fx.getBody(), ud = b.getUserData();
      if (!ud || ud.isGround || !ud.ent || ud.ent.dead || ud.ent === G.groundEnt) return true;
      const ab = fx.getAABB(0);
      if (ab.upperBound.x < lx || ab.lowerBound.x > hx || ab.upperBound.y < ly || ab.lowerBound.y > hy) return true;
      out.add(ud.ent);
      return true;
    });
    return out;
  },
  deleteSelection() { return Undo.wrap(() => this.deleteSelection0(), 'delete'); },
  deleteSelection0() {
    const list = [...this.sel].filter((e) => !e.dead);
    this.sel.clear();
    if (!list.length) return false;
    if (G.vehicle && list.includes(G.vehicle)) G.vehicle = null;
    if (G.selected && list.includes(G.selected)) G.selected = null;
    if (this.drag && list.includes(this.drag.ent)) this.endDrag();
    for (const e of list) e.remove();
    Sound.play('click', 0.7);
    UI.toast && UI.toast(`Deleted ${list.length} object${list.length > 1 ? 's' : ''}`);
    return true;
  },

  toolClick(x, y) {
    if (['pin', 'rope', 'weld', 'delete'].includes(this.tool)) return Undo.wrap(() => this.toolClick0(x, y), this.tool);
    return this.toolClick0(x, y);
  },
  toolClick0(x, y) {
    const p = v2(x, y);
    switch (this.tool) {
      case 'pin': {
        for (const pn of G.pins) {
          if (pn.j._dead) continue;
          const a = pn.j.getAnchorB();
          if (Math.hypot(a.x - x, a.y - y) < 12 / Cam.z) { killJoint(pn.j); G.pins = G.pins.filter((q) => q !== pn); Sound.play('click', 0.5); return; }
        }
        const hit = this.pick(x, y, { dynamic: true });
        if (!hit) return;
        const j = G.world.createJoint(new PL.RevoluteJoint({}, G.ground, hit.body, p));
        G.pins.push({ j });
        Sound.play('click', 0.6);
        break;
      }
      case 'rope': {
        const hit = this.pick(x, y, { dynamic: true });
        const end = { body: hit ? hit.body : G.ground, p };
        if (!this.ropeStart) { this.ropeStart = end; Sound.play('click', 0.4); return; }
        const s = this.ropeStart;
        this.ropeStart = null;
        if (s.body === end.body) return;
        if (s.body._dead) return;
        const len = Math.max(0.2, Math.hypot(s.p.x - p.x, s.p.y - p.y));
        makeRope(s.body, end.body, s.p, p, len);
        Sound.play('click', 0.6);
        break;
      }
      case 'explode':
        Combat.explode(x, y, { r: 3.8, power: 80, dmg: 80, shrapnel: 8 });
        break;
      case 'ignite': {
        let any = false;
        for (const b of queryBodies(x, y, 0.35)) { if (b.getUserData().isGround) continue; Combat.ignite(b, 9); any = true; }
        for (let i = 0; i < 14; i++) addP({ type: 'fire', x: x + rand(-0.15, 0.15), y: y + rand(-0.1, 0.1), vx: rand(-0.6, 0.6), vy: rand(0.5, 2), life: rand(0.3, 0.7), size: rand(0.08, 0.18) });
        if (!any && y < groundY(x) + 0.6) Combat.addFirePool(x, groundY(x), 0.8, 6);
        Sound.play('fire', 0.6);
        break;
      }
      case 'heal': {
        const hit = this.pick(x, y);
        if (hit && hit.ent.kind === 'dummy') hit.ent.heal();
        break;
      }
      case 'weld': {
        for (let i = 0; i < G.welds.length; i++) {
          const w = G.welds[i];
          if (w.j._dead) continue;
          const a = w.j.getAnchorA();
          if (Math.hypot(a.x - x, a.y - y) < 10 / Cam.z) { killJoint(w.j); G.welds.splice(i, 1); this.weldStart = null; Sound.play('click', 0.5); return; }
        }
        const hit = this.pick(x, y);
        if (!hit) { this.weldStart = null; return; }
        if (!this.weldStart) { this.weldStart = { body: hit.body, p }; Sound.play('click', 0.4); return; }
        const s = this.weldStart;
        this.weldStart = null;
        if (s.body === hit.body || s.body._dead) return;
        weldBodies(s.body, hit.body, v2((s.p.x + x) / 2, (s.p.y + y) / 2), s.body.isStatic() || hit.body.isStatic() ? 40000 : null);
        Sound.play('metal', 0.5);
        sparks(x, y, 0, 1, 8);
        break;
      }
      case 'delete': {
        const hit = this.pick(x, y);
        if (!hit) { this.sel.clear(); return; }
        this.sel.delete(hit.ent);
        if (hit.ent.kind === 'structure') hit.ent.deletePiece(hit.body);
        else hit.ent.remove();
        Sound.play('click', 0.5);
        break;
      }
    }
  },

  setWorldFromScreen() { const w = screenToWorld(this.sx, this.sy); this.wx = w.x; this.wy = w.y; },

  init(cv) {
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e));
    cv.addEventListener('pointerenter', () => { this.over = true; });
    cv.addEventListener('pointerleave', () => { this.over = false; });
    cv.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); if (this.holdEnt) { this.holdEnt.releaseActivate(); this.holdEnt = null; } });
  },

  localXY(e) { const r = R.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; },

  onDown(e) {
    Sound.init();
    R.cv.setPointerCapture && R.cv.setPointerCapture(e.pointerId);
    const p = this.localXY(e);
    this.pointers.set(e.pointerId, p);
    this.sx = p.x; this.sy = p.y; this.setWorldFromScreen();
    if (this.pointers.size === 2) {
      // start pinch: cancel any single-finger action
      this.endDrag(); this.pan = null; this.box = null;
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      return;
    }
    if (e.button === 1) { this.pan = { x: p.x, y: p.y, cx: Cam.tx, cy: Cam.ty }; e.preventDefault(); return; }
    if (e.button === 2) {
      Menu.close();
      if (this.placing) { UI.setPlacing(null); return; }
      if (this.ropeStart) { this.ropeStart = null; return; }
      if (this.weldStart) { this.weldStart = null; return; }
      // right-click opens the object menu (on release, so right-drag still pans)
      const hit = this.pick(this.wx, this.wy);
      this.rmb = { x: p.x, y: p.y, moved: false, cx: Cam.tx, cy: Cam.ty, hit };
      return;
    }
    Menu.close();
    if (e.button !== 0) return;
    if (this.placing) {
      this.spawnPlacing(this.wx, this.wy);
      if (!e.shiftKey) UI.setPlacing(null);
      return;
    }
    if (this.tool === 'drag') {
      const hit = this.pick(this.wx, this.wy, { dynamic: true });
      if (hit) { this.startDrag(hit, v2(this.wx, this.wy)); return; }
      this.pan = { x: p.x, y: p.y, cx: Cam.tx, cy: Cam.ty };
      return;
    }
    if (this.tool === 'delete') {
      this.box = { sx: p.x, sy: p.y, x0: this.wx, y0: this.wy, x1: this.wx, y1: this.wy, add: e.shiftKey, moved: false };
      return;
    }
    this.toolClick(this.wx, this.wy);
  },
  onMove(e) {
    const p = this.localXY(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const k = d / (this.pinch.d || 1);
      Cam.tz = clamp(Cam.tz * k, camZmin(), 260);
      Cam.tx -= (cx - this.pinch.cx) / Cam.tz; Cam.ty += (cy - this.pinch.cy) / Cam.tz;
      Cam.x = Cam.tx; Cam.y = Cam.ty; Cam.z = Cam.tz;
      this.pinch = { d, cx, cy };
      return;
    }
    this.sx = p.x; this.sy = p.y; this.setWorldFromScreen();
    if (this.box) {
      this.box.x1 = this.wx; this.box.y1 = this.wy;
      if (Math.abs(p.x - this.box.sx) + Math.abs(p.y - this.box.sy) > 6) this.box.moved = true;
    }
    const pan = this.pan || this.rmb;
    if (pan) {
      if (Math.abs(p.x - pan.x) + Math.abs(p.y - pan.y) > 4) { pan.moved = true; Follow.ent = null; }
      Cam.tx = pan.cx - (p.x - pan.x) / Cam.z;
      Cam.ty = pan.cy + (p.y - pan.y) / Cam.z;
      Cam.x = Cam.tx; Cam.y = Cam.ty;
    }
  },
  onUp(e) {
    this.pointers.delete(e.pointerId);
    if (this.pinch) { if (this.pointers.size < 2) this.pinch = null; return; }
    if (e.button === 2 || (e.pointerType !== 'mouse' && this.rmb)) {
      const r = this.rmb;
      this.rmb = null;
      if (r && !r.moved && r.hit && !r.hit.ent.dead && r.hit.ent.kind !== 'structure') Menu.open(r.hit.ent, r.x, r.y);
    }
    if (this.box && (e.button === 0 || e.pointerType !== 'mouse')) {
      const bx = this.box; this.box = null;
      if (!bx.moved) this.toolClick(bx.x0, bx.y0);
      else {
        if (!bx.add) this.sel.clear();
        for (const ent of this.boxEnts(bx.x0, bx.y0, bx.x1, bx.y1)) this.sel.add(ent);
        if (this.sel.size) Sound.play('click', 0.4);
      }
    }
    if (e.button === 0 || e.pointerType !== 'mouse') { this.endDrag(); this.pan = null; }
    if (e.button === 1) this.pan = null;
  },
  onWheel(e) {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    const p = this.localXY(e);
    const before = { x: (p.x - R.W / 2) / Cam.tz + Cam.tx, y: (R.H / 2 - p.y) / Cam.tz + Cam.ty };
    Cam.tz = clamp(Cam.tz * Math.exp(-dy * 0.0016), camZmin(), 260);
    Cam.tx = before.x - (p.x - R.W / 2) / Cam.tz;
    Cam.ty = before.y - (R.H / 2 - p.y) / Cam.tz;
  },
  onKey(e, down) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const c = e.code;
    if (down) this.keys.add(c); else this.keys.delete(c);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault();
    if (!down) {
      if ((c === 'Space' || c === 'KeyF') && this.holdEnt) { this.holdEnt.releaseActivate(); this.holdEnt = null; }
      return;
    }
    if (e.repeat) return;
    Sound.init();
    if (this.placing && (c === 'KeyF')) { this.placeFlip = !this.placeFlip; return; }
    if (c === 'KeyZ' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!e.shiftKey) { this.endDrag(); Undo.undo(); } return; }
    switch (c) {
      case 'Space': case 'KeyF': {
        if (G.vehicle && !G.vehicle.dead && !this.drag) { G.vehicle.fire(); break; }
        const tgt = this.drag ? this.drag.ent : (this.hoverEnt || null);
        if (tgt && tgt.kind !== 'dummy') this.activateEnt(tgt);
        break;
      }
      case 'KeyR': this.spawnArmed(); break;
      case 'KeyZ': {
        // anchor / free whatever is under the cursor (or held)
        const t = this.drag ? this.drag.ent : this.hoverEnt;
        if (canAnchor(t)) { setAnchored(t, !isAnchored(t)); Sound.play('click', 0.6); UI.toast(`${t.name} ${isAnchored(t) ? 'anchored' : 'freed'}`); }
        break;
      }
      case 'KeyQ': if (this.placing) this.placeAng += 0.26; break;
      case 'KeyE': if (this.placing) this.placeAng -= 0.26; break;
      case 'Escape': if (Menu.ent) Menu.close(); else if (this.box || this.sel.size) { this.box = null; this.sel.clear(); } else if (G.vehicle) G.vehicle = null; else if (this.placing) UI.setPlacing(null); else if (this.ropeStart) this.ropeStart = null; else if (this.weldStart) this.weldStart = null; else G.selected = null; break;
      case 'KeyP': UI.togglePause(); break;
      case 'KeyT': UI.toggleSlow(); break;
      case 'KeyY': TimeStop.toggle(); break;
      case 'KeyG': {
        // spawn a dummy with its feet at the cursor (it drops if the cursor is in mid-air)
        Undo.wrap(() => new Dummy(clamp(this.wx, -BOX.w / 2 + 0.5, BOX.w / 2 - 0.5), clamp(this.wy, groundY(this.wx), BOX.h - 2), this.placeFlip ? 1 : -1), 'spawn dummy');
        Sound.play('spawn', 0.5);
        break;
      }
      case 'KeyN': {
        const t = this.drag ? this.drag.ent : this.hoverEnt || G.selected;
        if (t && t.kind === 'dummy') { const i = BEHAVIOURS.findIndex(([m]) => m === t.mode); t.mode = BEHAVIOURS[(i + 1) % BEHAVIOURS.length][0]; UI.toast(`${t.name}: ${BEH_NAME[t.mode].toLowerCase()}`); Sound.play('click', 0.4); }
        break;
      }
      case 'KeyV': Follow.toggle(this.drag ? this.drag.ent : this.hoverEnt || G.selected); break;
      case 'KeyM': WorldPanel.toggle(); break;
      case 'KeyL': UI.toggleLife(); break;
      case 'KeyB': UI.toggleTheme(); break;
      case 'KeyH': UI.toggleHelp(); break;
      case 'KeyC': UI.clearDebris(); break;
      case 'Enter': case 'NumpadEnter': if (this.sel.size) { this.deleteSelection(); e.preventDefault(); } break;
      case 'Delete': case 'Backspace': case 'KeyX': {
        if (this.sel.size) { this.deleteSelection(); e.preventDefault(); break; }
        const hit = this.pick(this.wx, this.wy);
        if (hit) Undo.wrap(() => { if (hit.ent.kind === 'structure') hit.ent.deletePiece(hit.body); else hit.ent.remove(); }, 'delete');
        break;
      }
      default: {
        const t = TOOLS.find((t) => t.key === e.key);
        if (t) UI.setTool(t.id);
      }
    }
  },

  frame(dt) {
    // keyboard camera
    const sp = 600 / Cam.z * dt * 1.5;
    const veh = G.vehicle && !G.vehicle.dead ? G.vehicle : null;
    if (G.vehicle && !veh) G.vehicle = null;
    if (Follow.ent && (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].some((k) => this.keys.has(k)) || (!veh && ['KeyA', 'KeyD', 'KeyW', 'KeyS'].some((k) => this.keys.has(k))))) Follow.ent = null;
    if ((!veh && this.keys.has('KeyA')) || this.keys.has('ArrowLeft')) Cam.tx -= sp;
    if ((!veh && this.keys.has('KeyD')) || this.keys.has('ArrowRight')) Cam.tx += sp;
    if ((!veh && this.keys.has('KeyW')) || this.keys.has('ArrowUp')) Cam.ty += sp;
    if ((!veh && this.keys.has('KeyS')) || this.keys.has('ArrowDown')) Cam.ty -= sp;
    if (veh && !veh.core._dead && !this.pan && !(this.rmb && this.rmb.moved)) {
      const c = veh.core.getWorldCenter();
      Cam.tx += (c.x + veh.f * 2 - Cam.tx) * Math.min(1, dt * 2.5);
    }
    Follow.frame(dt);
    { // keep the view on the box: it can be smaller than the screen when zoomed out
      const zm = camZmin(); if (Cam.tz < zm) Cam.tz = zm;
      const hw = R.W / 2 / Cam.tz, hh = R.H / 2 / Cam.tz, mx = BOX.w / 2 + 4, top = BOX.h + 4;
      Cam.tx = hw >= mx ? 0 : clamp(Cam.tx, -mx + hw, mx - hw);
      Cam.ty = 2 * hh >= top + 4 ? (top - 4) / 2 : clamp(Cam.ty, -4 + hh, top - hh);
    }
    this.setWorldFromScreen();
    const hit = this.over && !this.drag && !this.pan ? this.pick(this.wx, this.wy) : null;
    this.hoverEnt = this.drag ? this.drag.ent : hit ? hit.ent : null;
    G.hover = this.hoverEnt;
  },

  drawOverlay(ctx) {
    TimeStop.draw(ctx);
    // anchor markers: always on things you anchored, on hover for props that start out fixed
    for (const e of G.entities) {
      if (e.dead || !ANCHOR_KINDS.includes(e.kind) || !isAnchored(e)) continue;
      if (!e.anchoredByUser && e.kind !== 'dummy' && e !== this.hoverEnt && e !== Menu.ent) continue;
      const c = e.kind === 'dummy' ? e.parts.chest.body.getPosition() : e.body.getWorldCenter();
      drawAnchorGlyph(ctx, c.x, c.y, 1 / Cam.z);
    }
    // hover outline
    const h = this.hoverEnt;
    if (h && !h.dead && h.kind !== 'dummy' && !this.placing) {
      ctx.strokeStyle = 'rgba(242,194,48,0.55)'; ctx.lineWidth = 1.5 / Cam.z;
      for (const b of h.kind === 'structure' ? [] : h.bodies) {
        if (b._dead) continue;
        const p = b.getPosition();
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(b.getAngle()); fixturePath(ctx, b); ctx.stroke(); ctx.restore();
      }
    }
    if (this.sel.size) {
      ctx.strokeStyle = 'rgba(255,70,70,0.95)'; ctx.fillStyle = 'rgba(255,60,60,0.18)'; ctx.lineWidth = 2 / Cam.z;
      for (const e of this.sel) {
        if (e.dead) { this.sel.delete(e); continue; }
        for (const b of e.bodies) {
          if (b._dead) continue;
          const p = b.getPosition();
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(b.getAngle()); fixturePath(ctx, b); ctx.fill(); ctx.stroke(); ctx.restore();
        }
      }
    }
    if (this.box && this.box.moved) {
      const bx = this.box, x = Math.min(bx.x0, bx.x1), y = Math.min(bx.y0, bx.y1), w = Math.abs(bx.x1 - bx.x0), h = Math.abs(bx.y1 - bx.y0);
      ctx.fillStyle = 'rgba(255,70,70,0.08)'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255,90,90,0.9)'; ctx.lineWidth = 1.5 / Cam.z; ctx.setLineDash([6 / Cam.z, 4 / Cam.z]);
      ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
      // preview what the box will catch
      ctx.strokeStyle = 'rgba(255,90,90,0.55)'; ctx.lineWidth = 1.2 / Cam.z;
      for (const e of this.boxEnts(bx.x0, bx.y0, bx.x1, bx.y1)) for (const b of e.bodies) {
        if (b._dead) continue;
        const p = b.getPosition();
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(b.getAngle()); fixturePath(ctx, b); ctx.stroke(); ctx.restore();
      }
    }
    if (this.drag && !this.drag.body._dead) {
      const a = this.drag.j.getAnchorB();
      ctx.strokeStyle = 'rgba(242,194,48,0.6)'; ctx.lineWidth = 1.5 / Cam.z;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(this.wx, this.wy); ctx.stroke();
      fillCircle(ctx, a.x, a.y, 3 / Cam.z, '#f2c230');
    }
    if (this.ropeStart) {
      ctx.strokeStyle = 'rgba(184,154,106,0.8)'; ctx.lineWidth = 0.02; ctx.setLineDash([0.08, 0.06]);
      ctx.beginPath(); ctx.moveTo(this.ropeStart.p.x, this.ropeStart.p.y); ctx.lineTo(this.wx, this.wy); ctx.stroke(); ctx.setLineDash([]);
    }
    if (this.tool === 'weld' || (this.placing && this.placing.part)) {
      for (const w of G.welds) {
        if (w.j._dead) continue;
        const a = w.j.getAnchorA();
        fillCircle(ctx, a.x, a.y, 3.2 / Cam.z, 'rgba(255,150,40,0.85)');
      }
    }
    if (this.weldStart && !this.weldStart.body._dead) {
      ctx.strokeStyle = 'rgba(255,150,40,0.8)'; ctx.lineWidth = 1.5 / Cam.z; ctx.setLineDash([6 / Cam.z, 4 / Cam.z]);
      ctx.beginPath(); ctx.moveTo(this.weldStart.p.x, this.weldStart.p.y); ctx.lineTo(this.wx, this.wy); ctx.stroke(); ctx.setLineDash([]);
    }
    if (this.placing && this.over) {
      const d = this.placing;
      ctx.save();
      ctx.globalAlpha = 0.55;
      const q = this.placeAt(d, this.wx, this.wy);
      ctx.translate(q.x, q.y);
      if (d.spawn) { ctx.rotate(0); if (d.ghost) d.ghost(ctx, this.placeFlip); }
      else {
        ctx.rotate((this.placeFlip ? Math.PI : 0) + this.placeAng);
        if (this.placeFlip) ctx.scale(1, -1);
        d.draw(ctx, { st: { loaded: true }, sy: this.placeFlip ? -1 : 1, def: d });
      }
      ctx.restore();
    }
  },
  drawScreenOverlay(ctx) {
    const label = G.paused ? 'PAUSED' : G.timeStop ? 'TIME STOPPED' : G.slowmo ? 'SLOW MOTION  0.25×' : null;
    if (label) {
      ctx.fillStyle = THEME.label;
      ctx.font = '600 13px "Chakra Petch", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, R.W / 2, 74);
    }
    if (G.slowmo && !G.paused) {
      // tinted frame so slow motion is obvious at a glance
      ctx.strokeStyle = THEME.frame;
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, R.W - 3, R.H - 3);
    }
  },
};

/* ------------------------------------------------------------ right-click object menu */
const Menu = {
  el: null, ent: null,
  init() {
    this.el = document.getElementById('ctx');
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b || !this.ent || this.ent.dead) { this.close(); return; }
      const it = this.items[+b.dataset.i];
      Sound.init();
      const keep = Undo.wrap(() => it.fn(this.ent), it.t.toLowerCase());
      if (keep && !this.ent.dead) this.render(); else this.close();
    });
  },
  entries(e) {
    const L = [];
    const anchored = isAnchored(e);
    const burning = e.kind === 'dummy' ? e.partList.some((p) => p.burning > 0) : e.bodies.some((b) => !b._dead && b.getUserData().burning > 0);
    if (e.kind === 'dummy') {
      L.push({ t: G.selected === e ? 'Hide stats' : 'Inspect', fn: (d) => { G.selected = G.selected === d ? null : d; } });
      if (e.canWake) L.push({ t: 'Wake up', fn: (d) => { d.wakeUp(); Sound.play('click', 0.6); } });
      L.push({ t: 'Heal', fn: (d) => { d.heal(); Sound.play('heal', 0.5); } });
      if (e.seat) L.push({ t: 'Get out of ' + (e.vehicle && e.vehicle.short || 'vehicle'), fn: (d) => { unseatDummy(d); d.state = 'fallen'; } });
      const bi = BEHAVIOURS.findIndex(([m]) => m === e.mode);
      L.push({ t: 'Behaviour: ' + BEH_NAME[e.mode], k: 'N', fn: (d) => { d.mode = BEHAVIOURS[(bi + 1) % BEHAVIOURS.length][0]; Sound.play('click', 0.4); return true; } });
      L.push({ t: 'Everyone: ' + BEH_NAME[e.mode], fn: (d) => { setAllBehaviour(d.mode); UI.toast(`All dummies: ${BEH_NAME[d.mode].toLowerCase()}`); } });
      if (e.held) L.push({ t: 'Drop ' + e.held.it.name, fn: (d) => { d.drop(); } });
      L.push({ t: 'Follow with camera', k: 'V', on: Follow.ent === e, fn: (d) => { Follow.toggle(d); } });
    } else if (isComp(e) && COMP[e.def.comp].building !== true) {
      const M = machineOf(e), eng = M.engines[0];
      if (eng) L.push({ t: G.vehicle && M.items.has(G.vehicle) ? 'Get out' : 'Drive', fn: () => { enterMachine(eng); } });
      if (M.cannons.length) L.push({ t: 'Fire main gun', k: 'F', fn: () => { fireMachine(machineOf(e)); return true; } });
      if (e.def.comp === 'seat' && e.occ && !e.occ.dead) L.push({ t: 'Eject ' + e.occ.name, fn: (x) => { const d = x.occ; unseatDummy(d); d.state = 'fallen'; for (const q of d.partList) q.body.applyLinearImpulse(v2(0, 40), q.body.getWorldCenter(), true); } });
      if (M.items.size > 1) L.push({ t: 'Detach part', fn: (x) => { detachPart(x); } });
    } else if (e.activatable) {
      L.push({ t: e.kind === 'turret' ? (e.active ? 'Switch off' : 'Switch on') : 'Use', k: 'F', fn: (x) => { x.activate(); x.releaseActivate(); return e.kind === 'turret'; } });
    }
    if (e.kind !== 'dummy') L.push({ t: 'Follow with camera', k: 'V', on: Follow.ent === e, fn: (x) => { Follow.toggle(x); } });
    if (canAnchor(e)) L.push({ t: anchored ? 'Unanchor' : 'Anchor', k: 'Z', on: anchored, fn: (x) => { setAnchored(x, !isAnchored(x)); Sound.play('click', 0.6); return true; } });
    if (e.kind === 'item' && !e.def.spawn) {
      L.push({ t: 'Flip', fn: (x) => { flipItem(x); } });
      L.push({ t: 'Straighten', fn: (x) => { const b = x.body; b.setTransform(b.getPosition(), x.sy < 0 ? Math.PI : 0); b.setAngularVelocity(0); b.setAwake(true); return true; } });
    }
    if ((e.kind === 'item' && !e.def.spawn) || e.kind === 'dummy') L.push({ t: 'Duplicate', fn: (x) => { duplicateEnt(x); } });
    if (e.kind === 'dummy' || e.kind === 'item') {
      if (burning) L.push({ t: 'Extinguish', fn: (x) => { extinguish(x); } });
      else if (e.kind === 'dummy' || e.bodies.some((b) => { const m = MAT[b.getUserData().mat]; return m && m.flammable; })) L.push({ t: 'Ignite', fn: (x) => { Combat.ignite(x.kind === 'dummy' ? x.parts.chest.body : x.body, 8); Sound.play('fire', 0.5); } });
    }
    L.push({ t: 'Delete', k: 'X', danger: true, fn: (x) => { if (G.vehicle === x) G.vehicle = null; Input.sel.delete(x); x.remove(); Sound.play('click', 0.5); } });
    return L;
  },
  open(e, sx, sy) {
    this.ent = e; this.sx = sx; this.sy = sy;
    this.render();
  },
  render() {
    const e = this.ent, el = this.el;
    this.items = this.entries(e);
    const tag = isAnchored(e) ? '<span class="tag">Anchored</span>' : '';
    el.innerHTML = `<header><b>${e.name}</b>${tag}</header>` + this.items.map((it, i) =>
      `<button type="button" role="menuitem" data-i="${i}"${it.danger ? ' class="danger"' : ''}${it.on != null ? ` aria-pressed="${it.on}"` : ''}><span>${it.t}</span>${it.k ? `<kbd>${it.k}</kbd>` : ''}</button>`).join('');
    el.hidden = false;
    const st = R.cv.getBoundingClientRect(), W = el.offsetWidth, H = el.offsetHeight;
    el.style.left = clamp(this.sx + 4, 6, st.width - W - 6) + 'px';
    el.style.top = clamp(this.sy + 4, 6, st.height - H - 6) + 'px';
  },
  close() { if (!this.ent && this.el.hidden) return; this.ent = null; this.el.hidden = true; },
  frame() { if (this.ent && this.ent.dead) this.close(); },
};

function drawAnchorGlyph(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, -s);
  ctx.fillStyle = 'rgba(8,12,18,0.78)'; ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#7cc4ff'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -5, 1.7, 0, TAU);
  ctx.moveTo(0, -3.3); ctx.lineTo(0, 5.4); ctx.moveTo(-3, -1.2); ctx.lineTo(3, -1.2);
  ctx.moveTo(-4.6, 2.4); ctx.arc(0, 1.2, 4.6, Math.PI * 0.97, Math.PI * 0.03, true);
  ctx.stroke();
  ctx.restore();
}

/* mirror an item: same place, facing the other way */
function flipItem(e) {
  const b = e.body, p = b.getPosition(), A = b.getAngle(), v = b.getLinearVelocity(), w = b.getAngularVelocity();
  const nsy = -e.sy, flip = nsy < 0;
  const anchored = isAnchored(e), held = Input.drag && Input.drag.ent === e;
  if (held) Input.endDrag();
  e.remove();
  if (e.p) COMP_P = Object.assign({}, e.p);
  const n = new Item(e.def, p.x, p.y, flip, Math.PI - A - (flip ? Math.PI : 0));
  if (anchored && !e.def.static) setAnchored(n, true);
  else if (!anchored && e.def.static) setAnchored(n, false);
  if (!isAnchored(n)) { n.body.setLinearVelocity(v); n.body.setAngularVelocity(-w); }
  Sound.play('click', 0.5);
  return n;
}
function duplicateEnt(e) {
  if (e.kind === 'dummy') {
    const c = e.parts.chest.body.getPosition();
    new Dummy(c.x + 0.7, Math.max(groundY(c.x + 0.7), c.y - 1.37), e.f || 1);
  } else {
    const b = e.body, p = b.getPosition();
    const bb = e.p && e.p.pts ? polyBounds(e.p.pts) : e.def.bb || fixBounds(e.def.fix);
    if (e.p) COMP_P = Object.assign({}, e.p);
    const n = new Item(e.def, p.x + Math.max(0.3, (bb[2] - bb[0]) + 0.1), p.y + 0.05, e.sy < 0, b.getAngle() - (e.sy < 0 ? Math.PI : 0));
    if (isAnchored(e) !== isAnchored(n)) setAnchored(n, isAnchored(e));
  }
  Sound.play('spawn', 0.5);
}
function extinguish(e) {
  if (e.kind === 'dummy') { for (const p of e.partList) if (p.burning > 0) { p.burning = 0; p.burnOutT = G.time; } }
  else for (const b of e.bodies) { const ud = b.getUserData(); if (ud.burning > 0) { ud.burning = 0; Combat.burning.delete(b); } }
  smoke(e.body.getPosition().x, e.body.getPosition().y, 6, 0.15, 'rgba(170,170,180,', 1.2);
  Sound.play('fire', 0.2);
}

/* ------------------------------------------------------------ HTML UI */
const ICONS = {
  drag: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-1.5v-2a1.5 1.5 0 1 1 3 0V12m0-1a1.5 1.5 0 1 1 3 0v1m0 0a1.5 1.5 0 1 1 3 0v3.5a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L5 15.6a1.6 1.6 0 0 1 2.6-1.8L8 14.5"/>',
  pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v8"/>',
  rope: '<path d="M5 5c4 0 4 4 7 4s3-4 7-4M5 5v0M19 5l0 0M12 9v10"/><circle cx="12" cy="20" r="1.5"/>',
  explode: '<path d="M12 2l2 5 5-3-2 5 5 1-5 3 3 4-5-1-1 5-2-4-3 4 0-5-5 1 3-4-4-3 5-1-2-5 5 3z"/>',
  ignite: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
  heal: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
  weld: '<path d="M4 20l7-7M9 11l4 4M13 15l7-7-4-4-7 7M17 3l4 4"/><path d="M5 15l-2 1M7 17l-1 2M3 13h2"/>',
  delete: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4l12 8-12 8z"/>',
  slow: '<circle cx="12" cy="13" r="8"/><path d="M12 13V8M12 3h0"/>',
  tstop: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2M5 5l14 14"/>',
  life: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>',
  broom: '<path d="M14 3l-4 9M6 13h8l2 8H4z"/>',
  reset: '<path d="M4 4v6h6M4.5 15a8 8 0 1 0 2-8.5L4 10"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h0"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  world: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 16l5-5 4 4 3-3 6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

const UI = {
  cat: 'people',
  init() {
    this.el = {
      cats: document.getElementById('cats'), items: document.getElementById('items'), tools: document.getElementById('tools'),
      sim: document.getElementById('sim'), hint: document.getElementById('hint'), insp: document.getElementById('inspector'),
      help: document.getElementById('help'), catalog: document.getElementById('catalog'), count: document.getElementById('count'),
    };
    // categories
    for (const c of CATS) {
      const b = document.createElement('button');
      b.className = 'cat'; b.dataset.cat = c.id; b.type = 'button';
      b.innerHTML = `<span>${c.name}</span><small>${ITEMS.filter((i) => i.cat === c.id && !i.hidden).length}</small>`;
      b.onclick = () => this.setCat(c.id);
      this.el.cats.appendChild(b);
    }
    // tools
    for (const t of TOOLS) {
      const b = document.createElement('button');
      b.className = 'tbtn'; b.dataset.tool = t.id; b.type = 'button'; b.title = `${t.name} (${t.key})`;
      b.innerHTML = svg(t.id) + `<span>${t.name}</span><kbd>${t.key}</kbd>`;
      b.onclick = () => this.setTool(t.id);
      this.el.tools.appendChild(b);
    }
    const simBtns = [
      ['pause', 'Pause (P)', () => this.togglePause()], ['slow', 'Slow motion (T)', () => this.toggleSlow()], ['tstop', 'Stop time (Y)', () => TimeStop.toggle()],
      ['life', 'Health overlay (L)', () => this.toggleLife()], ['theme', 'Light / dark background (B)', () => this.toggleTheme()], ['sound', 'Sound', () => this.toggleSound()],
      ['broom', 'Clear blood & debris (C)', () => this.clearDebris()], ['undo', 'Undo (Ctrl+Z)', () => { Input.endDrag(); Undo.undo(); }],
      ['world', 'World: maps, gravity, wind (M)', () => WorldPanel.toggle()], ['reset', 'Reset scene', () => this.confirmReset()],
      ['help', 'Controls (H)', () => this.toggleHelp()],
    ];
    for (const [ic, title, fn] of simBtns) {
      const b = document.createElement('button');
      b.className = 'sbtn'; b.type = 'button'; b.title = title; b.dataset.k = ic; b.setAttribute('aria-label', title);
      b.innerHTML = svg(ic);
      b.onclick = fn;
      this.el.sim.appendChild(b);
    }
    document.getElementById('help-close').onclick = () => this.toggleHelp(false);
    // touch: an on-screen Use button activates the held (or last grabbed) item
    this.coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const use = document.getElementById('use');
    this.el.use = use;
    use.hidden = !this.coarse;
    use.addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.init(); const t = Input.drag ? Input.drag.ent : Input.lastEnt; if (t && !t.dead) Input.activateEnt(t); });
    const rel = () => { if (Input.holdEnt) { Input.holdEnt.releaseActivate(); Input.holdEnt = null; } };
    use.addEventListener('pointerup', rel); use.addEventListener('pointercancel', rel); use.addEventListener('pointerleave', rel);
    document.getElementById('drawer').onclick = () => this.el.catalog.classList.toggle('open');
    this.el.insp.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]');
      if (!a || !G.selected) return;
      const d = G.selected;
      if (a.dataset.act === 'close') G.selected = null;
      if (a.dataset.act === 'heal') d.heal();
      if (a.dataset.act === 'delete') d.remove();
      if (a.dataset.act === 'ignite') Combat.ignite(d.parts.chest.body, 8);
    });
    Menu.init();
    WorldPanel.init();
    this.el.toast = document.getElementById('toast');
    this.setCat('people');
    this.setTool('drag');
    this.renderInspector(true);
    this.inspT = 0;
  },
  setCat(id) {
    this.cat = id;
    for (const b of this.el.cats.children) b.classList.toggle('on', b.dataset.cat === id);
    const box = this.el.items;
    box.innerHTML = '';
    for (const d of ITEMS) {
      if (d.cat !== id || d.hidden) continue;
      const b = document.createElement('button');
      b.className = 'item'; b.type = 'button'; b.dataset.id = d.id;
      b.title = d.desc || d.name;
      const cv = document.createElement('canvas');
      cv.width = 168; cv.height = 96;
      b.appendChild(cv);
      const label = document.createElement('span'); label.textContent = d.name; b.appendChild(label);
      if (d.statLines) for (const t of d.statLines) { const st = document.createElement('em'); st.className = 'stat'; st.textContent = t; b.appendChild(st); }
      b.onclick = () => {
        this.armed = d;
        this.setPlacing(this.placingId === d.id ? null : d);
        if (window.innerWidth < 760) this.el.catalog.classList.remove('open');
      };
      box.appendChild(b);
      drawThumb(cv, d);
    }
    this.markPlacing();
  },
  setPlacing(d) {
    Input.placing = d; this.placingId = d ? d.id : null;
    Input.placeAng = 0;
    this.markPlacing();
  },
  markPlacing() {
    for (const b of this.el.items.children) {
      b.classList.toggle('on', b.dataset.id === this.placingId);
      b.classList.toggle('armed', !!this.armed && b.dataset.id === this.armed.id);
    }
  },
  setTool(id) {
    Input.tool = id; Input.ropeStart = null; Input.weldStart = null; Input.box = null; if (id !== 'delete') Input.sel.clear();
    this.setPlacing(null);
    for (const b of this.el.tools.children) b.classList.toggle('on', b.dataset.tool === id);
  },
  togglePause() { G.paused = !G.paused; this.syncSim(); },
  toggleSlow() { G.slowmo = !G.slowmo; this.syncSim(); },
  toggleLife() { G.lifeView = !G.lifeView; this.syncSim(); },
  toggleTheme() { setTheme(G.theme === 'light' ? 'dark' : 'light'); this.syncSim(); },
  toggleSound() { Sound.init(); Sound.enabled = !Sound.enabled; this.syncSim(); },
  toggleHelp(v) { const h = this.el.help; h.hidden = v === undefined ? !h.hidden : !v; },
  clearDebris() {
    G.particles.length = 0;
    G.ground.getUserData().stains.length = 0;
    for (const b of G.stainBodies) if (!b._dead) b.getUserData().stains = b.getUserData().stains.filter((s) => s.hole && false);
    for (const e of G.entities.slice()) if (e.def && (e.def === ITEM.shard || e.def === ITEM.plankbit || e.def === ITEM.bolt)) e.remove();
  },
  confirmReset() {
    const b = this.el.sim.querySelector('[data-k="reset"]');
    if (b.classList.contains('arm')) { b.classList.remove('arm'); Undo.clear(); Follow.ent = null; Game.reset(); return; }
    b.classList.add('arm'); b.title = 'Click again to reset';
    setTimeout(() => { b.classList.remove('arm'); b.title = 'Reset scene'; }, 2200);
  },
  syncSim() {
    const q = (k) => this.el.sim.querySelector(`[data-k="${k}"]`);
    const p = q('pause'); p.innerHTML = svg(G.paused ? 'play' : 'pause'); p.classList.toggle('on', G.paused);
    q('slow').classList.toggle('on', G.slowmo);
    q('tstop').classList.toggle('on', G.timeStop);
    if (R.cv) R.cv.style.filter = G.timeStop ? 'grayscale(0.85) contrast(1.08) brightness(0.92)' : '';
    q('life').classList.toggle('on', G.lifeView);
    if (typeof WorldPanel !== 'undefined' && WorldPanel.el) q('world').classList.toggle('on', !WorldPanel.el.hidden);
    const th = q('theme'); th.innerHTML = svg(G.theme === 'light' ? 'moon' : 'sun'); th.title = G.theme === 'light' ? 'Dark background (B)' : 'Light background (B)'; th.setAttribute('aria-label', th.title);
    const s = q('sound'); s.innerHTML = svg(Sound.enabled ? 'sound' : 'mute'); s.classList.toggle('on', !Sound.enabled);
  },

  toast(msg) {
    const t = this.el.toast;
    if (!t) return;
    t.textContent = msg; t.hidden = false; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => { t.hidden = true; }, 1600);
  },
  frame(dt) {
    Menu.frame();
    this.updateHint();
    this.inspT -= dt;
    if (this.inspT <= 0) { this.inspT = 0.15; this.renderInspector(); }
    if (this.el.count) {
      const n = G.dummies.length, alive = G.dummies.filter((d) => d.alive).length;
      const txt = `${alive}/${n} alive · ${G.entities.length - 1} objects${G.slowmo ? ' · 0.25×' : ''}`;
      if (this.el.count.textContent !== txt) this.el.count.textContent = txt;
    }
  },
  updateHint() {
    let h;
    const k = (s) => `<kbd>${s}</kbd>`;
    if (G.vehicle && !G.vehicle.dead && !Input.placing) h = `<b>Driving ${G.vehicle._m ? G.vehicle._m.name : G.vehicle.name}</b> ${k('A')}${k('D')} drive · ${k('W')}${k('S')} aim gun · ${k('Space')} fire · ${k('Esc')} get out · ${G.vehicle.statusText}`;
    else if (Input.placing) h = `<b>${Input.placing.name}</b> ${k('Click')} place · ${k('Shift')}+click place several · ${k('F')} flip · ${k('Q')}${k('E')} rotate · ${k('Esc')} cancel`;
    else if (Input.drag) {
      const e = Input.drag.ent;
      h = e.kind === 'dummy' ? `<b>${e.name}</b> release to throw` : `<b>${e.name}</b> ${e.activatable ? k('Space') + ' use · ' : ''}${k('Q')}${k('E')} rotate · release to throw`;
    } else if (Input.ropeStart) h = `Click a second point to tie the rope · ${k('Esc')} cancel`;
    else if (Input.sel.size) h = `<b>${Input.sel.size} selected</b> ${k('Enter')} delete all · ${k('Shift')}+drag add more · ${k('Esc')} clear`;
    else if (Input.box && Input.box.moved) h = `Release to select · hold ${k('Shift')} to add to the selection`;
    else if (Input.weldStart) h = `Click a second object to weld it on · ${k('Esc')} cancel`;
    else if (Input.hoverEnt && Input.hoverEnt.kind !== 'structure') {
      const e = Input.hoverEnt;
      const anc = isAnchored(e) ? ' · anchored' : '';
      const M = isComp(e) && !COMP[e.def.comp].building ? machineOf(e) : null;
      h = M && M.items.size > 1 ? `<b>${M.name}</b> · ${e.name} · ${machineStatus(M)}${anc} · right-click for options` : e.kind === 'dummy' ? `<b>${e.name}</b> · ${e.statusText}${anc} · right-click for options` : `<b>${e.name}</b>${anc}${e.activatable ? ' · ' + k('F') + ' to use' : ''} · right-click for options · ${k('Z')} ${isAnchored(e) ? 'unanchor' : 'anchor'}`;
    } else h = TOOLS.find((t) => t.id === Input.tool).hint + (this.coarse ? ' · Pinch to zoom' : ` · Right-drag to pan · Wheel to zoom`);
    if (this.armed && !Input.placing && !Input.drag && !this.coarse) h += ` · ${k('R')} spawn ${this.armed.name}`;
    if (h !== this.lastHint) { this.el.hint.innerHTML = h; this.lastHint = h; }
    if (this.coarse) { const t = Input.drag ? Input.drag.ent : Input.lastEnt; this.el.use.disabled = !(t && !t.dead && t.activatable); }
  },

  renderInspector(force) {
    const d = G.selected;
    const el = this.el.insp;
    if (!d || d.dead) { if (!el.hidden) el.hidden = true; G.selected = d && d.dead ? null : G.selected; return; }
    el.hidden = false;
    if (this.inspFor !== d) {
      this.inspFor = d;
      el.innerHTML = `
        <header><div><h2>${d.name}</h2><span class="chip" id="i-status"></span></div>
        <button class="x" data-act="close" aria-label="Close inspector">${svg('close')}</button></header>
        <div class="vitals">
          <div class="vital"><label>Blood</label><div class="bar"><i id="i-blood" style="--c:var(--blood)"></i></div><output id="i-bloodv"></output></div>
          <div class="vital"><label>Consciousness</label><div class="bar"><i id="i-cons" style="--c:var(--ok)"></i></div><output id="i-consv"></output></div>
          <div class="vital"><label>Pain</label><div class="bar"><i id="i-pain" style="--c:var(--warn)"></i></div><output id="i-painv"></output></div>
        </div>
        <div class="split"><canvas id="i-body" width="180" height="300" aria-label="Body condition diagram"></canvas>
        <div class="facts" id="i-facts"></div></div>
        <h3>Injuries</h3><dl class="stats" id="i-stats"></dl>
        <h3>Conditions</h3><div class="conds" id="i-conds"></div>
        <div class="acts"><button data-act="heal" type="button">Heal</button><button data-act="ignite" type="button">Ignite</button><button data-act="delete" type="button" class="danger">Delete</button></div>`;
    }
    const st = d.statusText;
    const chip = el.querySelector('#i-status');
    chip.textContent = st;
    chip.dataset.s = !d.alive ? 'dead' : d.cons < 0.35 ? 'ko' : d.pain > 50 || d.state !== 'stand' ? 'hurt' : 'ok';
    const set = (id, v, txt) => { el.querySelector('#i-' + id).style.width = clamp(v, 0, 100) + '%'; el.querySelector('#i-' + id + 'v').textContent = txt; };
    set('blood', d.blood, Math.round(d.blood) + '%');
    set('cons', d.cons * 100, Math.round(d.cons * 100) + '%');
    set('pain', d.pain / 1.5, Math.round(d.pain));
    const P = d.partList;
    const sum = (fn) => P.reduce((a, p) => a + fn(p), 0);
    const facts = [['Bleeding', d.bleedRate > 0.05 ? d.bleedRate.toFixed(1) + ' /s' : 'none'], ['Brain', Math.max(0, Math.round(d.brain)) + '%']];
    if (!d.alive) facts.push(['Cause', d.cause]);
    const fh = facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    const fe = el.querySelector('#i-facts'); if (fe.innerHTML !== fh) fe.innerHTML = fh;
    // injury tallies
    const broken = P.filter((p) => p.broken).length, open = P.filter((p) => p.fracture && p.fracture.compound).length;
    const burnDeg = P.reduce((a, p) => Math.max(a, ...(p.burns || []).map((b) => Math.floor(b.deg))), 0);
    const c = d.counts;
    const stats = [
      ['Gunshot wounds', c.gunshot], ['Stab wounds', c.stab], ['Cuts', c.cut], ['Shrapnel', c.shrapnel], ['Heavy blows', c.blunt],
      ['Fractures', broken ? broken + (open ? ` (${open} open)` : '') : 0], ['Severed limbs', P.filter((p) => p.detached && p.joint === null).length],
      ['Bruises', sum((p) => (p.bruises ? p.bruises.length : 0))],
      ['Burns', burnDeg ? ['', '1st degree', '2nd degree', '3rd degree'][Math.min(3, burnDeg)] : 0],
    ].filter(([, v]) => v);
    const sh = stats.length ? stats.map(([a, v]) => `<div><dt>${a}</dt><dd>${v}</dd></div>`).join('') : '<div class="none">No injuries</div>';
    const se = el.querySelector('#i-stats'); if (se.innerHTML !== sh) se.innerHTML = sh;
    // current conditions
    const conds = [];
    if (d.alive) {
      if (d.cons < 0.35) conds.push([d.brain < 35 ? 'Comatose' : 'Unconscious', 'ko']);
      else if (d.koTimer > 0 || d.brain < 85) conds.push(['Concussed', 'warn']);
      if (d.pain > 120) conds.push(['In shock', 'bad']);
      if (d.blood < 60) conds.push(['Severe blood loss', 'bad']); else if (d.blood < 85) conds.push(['Blood loss', 'warn']);
      if (d.adrenaline > 0) conds.push(['Adrenaline', 'ok']);
      if (d.sedated > 0) conds.push(['Sedated', 'ko']);
    }
    if (d.heartHit) conds.push(['Heart hit', 'bad']);
    if (d.lungHit) conds.push(['Lung hit', 'bad']);
    if (d.neckBroken) conds.push(['Broken neck', 'bad']); else if (d.spineBroken) conds.push(['Spinal fracture', 'bad']);
    if (d.parts.head.broken) conds.push(['Skull fracture', 'bad']);
    if (P.some((p) => p.burning > 0)) conds.push(['On fire', 'bad']);
    if (d.tased > 0) conds.push(['Being tased', 'warn']);
    if (d.frozen > 0) conds.push(['Frozen solid', 'ko']); else if (d.frost > 0.2) conds.push(['Frostbitten', 'ko']);
    if (P.some((p) => p.tq)) conds.push(['Tourniquet', 'warn']);
    if (P.some((p) => p.splint)) conds.push(['Splinted', 'ok']);
    if (P.some((p) => p.med && p.med.some((m) => m.t === 'band'))) conds.push(['Bandaged', 'ok']);
    if (d.transfuse > 0) conds.push(['Transfusion', 'ok']);
    if (d.mode !== 'idle') conds.push([BEH_NAME[d.mode], 'ok']);
    if (d.held) conds.push(['Holding ' + d.held.it.name, 'ok']);
    if (d.armorKit) conds.push([{ light: 'Light armour', medium: 'Medium armour', heavy: 'Heavy armour' }[d.armorKit] || 'Armoured', 'ok']);
    const ch = conds.length ? conds.map(([t, k]) => `<span class="cond" data-k="${k}">${t}</span>`).join('') : '<span class="none">None</span>';
    const ce = el.querySelector('#i-conds'); if (ce.innerHTML !== ch) ce.innerHTML = ch;
    drawBodyMap(el.querySelector('#i-body'), d);
  },
};

function drawThumb(cv, d) {
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const bb = d.bb || fixBounds(d.fix);
  const bw = bb[2] - bb[0], bh = bb[3] - bb[1];
  // long, thin things read better tilted
  const rot = bw / bh > 7 && !d.gun ? 0.38 : 0;
  const c = Math.cos(rot), sn = Math.sin(rot);
  const rw = bw * c + bh * sn, rh = bw * sn + bh * c;
  const s = Math.min((W - 22) / rw, (H - 18) / rh);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(s, -s);
  ctx.rotate(rot);
  ctx.translate(-(bb[0] + bb[2]) / 2, -(bb[1] + bb[3]) / 2);
  const fake = { st: { loaded: true, ext: 1 }, sy: 1, def: d, used: false, cool: 0 };
  try {
    if (d.icon) d.icon(ctx, fake);
    else if (d.draw) d.draw(ctx, fake);
    else if (d.ghost) d.ghost(ctx, false);
  } catch (e) { console.warn('thumb', d.id, e); }
  ctx.restore();
}

function drawBodyMap(cv, d) {
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const s = 150;
  ctx.save();
  ctx.translate(W / 2, H - 14);
  ctx.scale(s, -s);
  // front-facing schematic: left/right limbs spread
  const lay = {
    head: [0, 1.665, 0.1, 0.12], chest: [0, 1.37, 0.17, 0.17], abdomen: [0, 1.07, 0.15, 0.135],
    uarmF: [-0.24, 1.335, 0.055, 0.165], larmF: [-0.26, 1.0, 0.05, 0.175], uarmB: [0.24, 1.335, 0.055, 0.165], larmB: [0.26, 1.0, 0.05, 0.175],
    thighF: [-0.085, 0.7, 0.07, 0.235], shinF: [-0.09, 0.285, 0.06, 0.215], footF: [-0.11, 0.04, 0.08, 0.04],
    thighB: [0.085, 0.7, 0.07, 0.235], shinB: [0.09, 0.285, 0.06, 0.215], footB: [0.11, 0.04, 0.08, 0.04],
  };
  for (const p of d.partList) {
    const L = lay[p.n];
    if (!L) continue;
    ctx.beginPath();
    if (L.length === 3) ctx.arc(L[0], L[1], L[2], 0, TAU);
    else roundRectPath(ctx, L[0] - L[2], L[1] - L[3], L[2] * 2, L[3] * 2, 0.012);
    const c = healthColor(p, d);
    ctx.fillStyle = p.detached ? 'rgba(80,84,92,0.25)' : c + '55';
    ctx.fill();
    ctx.strokeStyle = c; ctx.lineWidth = p.broken ? 0.02 : 0.012;
    if (p.detached) ctx.setLineDash([0.03, 0.03]);
    ctx.stroke(); ctx.setLineDash([]);
    if (p.burning > 0) { ctx.fillStyle = 'rgba(255,140,50,0.6)'; ctx.fill(); }
    const bleed = p.wounds.reduce((a, w) => a + w.bleed, 0);
    if (bleed > 0.2) { ctx.fillStyle = '#e0343a'; ctx.beginPath(); ctx.arc(L[0], L[1], clamp(0.02 + bleed * 0.01, 0.02, 0.05), 0, TAU); ctx.fill(); }
  }
  ctx.restore();
  ctx.fillStyle = '#7d8390'; ctx.font = '10px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
  ctx.fillText('R', 22, 70); ctx.fillText('L', W - 22, 70);
}
