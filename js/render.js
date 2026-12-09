'use strict';
/* ============================================================
   Rendering: camera, world, particles, lights, overlays
   ============================================================ */
const Cam = { x: 0, y: 3, z: 70, tx: 0, ty: 3, tz: 70 };
const R = { cv: null, ctx: null, W: 0, H: 0, dpr: 1, frameLights: [], sprites: {} };

/* play-area backgrounds: the black void, or a light lab grey that is easier to see on */
const THEMES = {
  dark: { bg: '#030405', haze: 'rgba(30,34,44,', hazeA: 0.28, ground: '#16181d', groundTop: '#1c1e23', groundFade: 'rgba(22,24,29,0)', line: '#3a3d45',
    tick: 'rgba(120,126,140,0.25)', ruler: 'rgba(120,126,140,0.45)', hole: '#060607', blend: 'lighter', lights: 1, tracer: null,
    label: 'rgba(242,194,48,0.9)', frame: 'rgba(242,194,48,0.35)' },
  light: { bg: '#dde1e6', haze: 'rgba(255,255,255,', hazeA: 0.55, ground: '#8d939b', groundTop: '#a9afb7', groundFade: 'rgba(141,147,155,0)', line: '#4a5059',
    tick: 'rgba(30,34,42,0.35)', ruler: 'rgba(30,34,42,0.6)', hole: '#2a2c30', blend: 'source-over', lights: 0.3, tracer: '176,112,24',
    label: 'rgba(140,96,0,0.95)', frame: 'rgba(170,120,0,0.55)' },
};
let THEME = THEMES.dark;
function setTheme(name) {
  THEME = THEMES[name] || THEMES.dark;
  G.theme = THEMES[name] ? name : 'dark';
  try { localStorage.setItem('voidbox.theme', G.theme); } catch (e) {}
}
try { const t = localStorage.getItem('voidbox.theme'); if (t && THEMES[t]) { THEME = THEMES[t]; G.theme = t; } } catch (e) {}

function roundRectPath(ctx, x, y, w, h, r) {
  let tl, tr, br, bl;
  if (Array.isArray(r)) [tl, tr, br, bl] = r; else tl = tr = br = bl = r;
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br); ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl); ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}
function polyPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}
function fillPoly(ctx, pts, fill, stroke, lw = 0.01) {
  polyPath(ctx, pts);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function fillRR(ctx, x, y, w, h, r, fill, stroke, lw = 0.01) {
  ctx.beginPath(); roundRectPath(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function fillCircle(ctx, x, y, r, fill, stroke, lw = 0.01) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function line(ctx, x1, y1, x2, y2, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

function fixturePath(ctx, b) {
  ctx.beginPath();
  for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) {
    if (fx.isSensor()) continue;
    const s = fx.getShape();
    if (s.getType() === 'circle') { ctx.moveTo(s.m_p.x + s.m_radius, s.m_p.y); ctx.arc(s.m_p.x, s.m_p.y, s.m_radius, 0, TAU); }
    else if (s.getType() === 'polygon') {
      const v = s.m_vertices;
      ctx.moveTo(v[0].x, v[0].y);
      for (let i = 1; i < s.m_count; i++) ctx.lineTo(v[i].x, v[i].y);
      ctx.closePath();
    }
  }
}

/* cached Path2D of a body's (static) fixture shapes in body-local coords */
function bodyPath(b) {
  const ud = b.getUserData();
  if (ud._path) return ud._path;
  const path = new Path2D();
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let fx = b.getFixtureList(); fx; fx = fx.getNext()) {
    if (fx.isSensor()) continue;
    const s = fx.getShape();
    if (s.getType() === 'circle') {
      const c = s.m_p, r = s.m_radius;
      path.moveTo(c.x + r, c.y); path.arc(c.x, c.y, r, 0, TAU);
      x0 = Math.min(x0, c.x - r); x1 = Math.max(x1, c.x + r); y0 = Math.min(y0, c.y - r); y1 = Math.max(y1, c.y + r);
    } else if (s.getType() === 'polygon') {
      const v = s.m_vertices;
      path.moveTo(v[0].x, v[0].y);
      for (let i = 1; i < s.m_count; i++) path.lineTo(v[i].x, v[i].y);
      path.closePath();
      for (let i = 0; i < s.m_count; i++) { x0 = Math.min(x0, v[i].x); x1 = Math.max(x1, v[i].x); y0 = Math.min(y0, v[i].y); y1 = Math.max(y1, v[i].y); }
    }
  }
  ud._path = path;
  ud._bounds = [x0, y0, x1, y1];
  return path;
}

function drawStains(ctx, b) {
  const st = b.getUserData().stains;
  if (!st || !st.length) return;
  for (const s of st) {
    if (s.hole) { ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill(); continue; }
    if (s.tr != null) {
      ctx.fillStyle = s.c; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.8, s.a, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    // a splatter: an uneven blot, a darker wet middle and a few flung droplets
    const r = s.r, sd = s.a * 1000;
    const h = (i) => { const v = Math.sin(sd + i * 12.9898) * 43758.5453; return v - Math.floor(v); };
    ctx.fillStyle = s.c; ctx.globalAlpha = 0.8;
    const q = [];
    for (let i = 0; i < 11; i++) { const a = s.a + (i / 11) * TAU, k = r * (0.62 + h(i) * 0.45); q.push(s.x + Math.cos(a) * k, s.y + Math.sin(a) * k * 0.85); }
    ctx.beginPath();
    ctx.moveTo((q[20] + q[0]) / 2, (q[21] + q[1]) / 2);
    for (let i = 0; i < 22; i += 2) { const j = (i + 2) % 22; ctx.quadraticCurveTo(q[i], q[i + 1], (q[i] + q[j]) / 2, (q[i + 1] + q[j + 1]) / 2); }
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const a = s.a + h(i + 20) * TAU, d = r * (1.05 + h(i + 30) * 0.6), dr = r * (0.08 + h(i + 40) * 0.14);
      ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, dr, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#3a0408';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, r * 0.45, r * 0.38, s.a, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

/* generic body render: fixture shapes with fill/stroke from userdata */
function drawBodyGeneric(ctx, b) {
  const ud = b.getUserData();
  const p = b.getPosition();
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(b.getAngle());
  const path = bodyPath(b);
  ctx.fillStyle = ud.fill || '#555';
  ctx.fill(path);
  if (ud.char) { ctx.fillStyle = `rgba(12,10,8,${ud.char * 0.7})`; ctx.fill(path); }
  ctx.strokeStyle = ud.stroke || 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 0.014;
  ctx.stroke(path);
  if (ud.stains.length) { ctx.save(); ctx.clip(path); drawStains(ctx, b); ctx.restore(); }
  ctx.restore();
}

/* transform helper for an entity body */
function withBody(ctx, b, sy, fn) {
  const p = b.getPosition();
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(b.getAngle());
  if (sy === -1) ctx.scale(1, -1);
  fn();
  ctx.restore();
}

/* pre-rendered glow sprite */
function glowSprite(rgb) {
  if (R.sprites[rgb]) return R.sprites[rgb];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.35, `rgba(${rgb},0.45)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  R.sprites[rgb] = c;
  return c;
}
function glow(ctx, x, y, r, rgb, a = 1) {
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
function addLight(x, y, r, rgb, a) { R.frameLights.push({ x, y, r, col: rgb, a }); }

function initRender(cv) {
  R.cv = cv; R.ctx = cv.getContext('2d');
  resize();
  window.addEventListener('resize', resize);
}
function resize() {
  R.dpr = Math.min(window.devicePixelRatio || 1, 2);
  R.W = R.cv.clientWidth; R.H = R.cv.clientHeight;
  R.cv.width = Math.round(R.W * R.dpr); R.cv.height = Math.round(R.H * R.dpr);
}
function screenToWorld(sx, sy) { return { x: (sx - R.W / 2) / Cam.z + Cam.x, y: (R.H / 2 - sy) / Cam.z + Cam.y }; }
function worldToScreen(x, y) { return { x: (x - Cam.x) * Cam.z + R.W / 2, y: R.H / 2 - (y - Cam.y) * Cam.z }; }

function render(frameDt) {
  const ctx = R.ctx, W = R.W, H = R.H, dpr = R.dpr;
  // camera smoothing
  Cam.x += (Cam.tx - Cam.x) * Math.min(1, frameDt * 14);
  Cam.y += (Cam.ty - Cam.y) * Math.min(1, frameDt * 14);
  Cam.z += (Cam.tz - Cam.z) * Math.min(1, frameDt * 14);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = THEME.bg;
  ctx.fillRect(0, 0, W, H);
  // horizon haze
  const hz = worldToScreen(0, 0).y;
  const hg = ctx.createLinearGradient(0, hz - H * 0.6, 0, hz);
  hg.addColorStop(0, THEME.haze + '0)'); hg.addColorStop(1, THEME.haze + THEME.hazeA + ')');
  ctx.fillStyle = hg; ctx.fillRect(0, Math.max(0, hz - H * 0.6), W, Math.min(H, H * 0.6));

  let sx = 0, sy = 0;
  if (G.shake > 0.01) { sx = rand(-1, 1) * G.shake * 9; sy = rand(-1, 1) * G.shake * 9; G.shake *= Math.pow(0.02, frameDt); }
  const z = Cam.z;
  ctx.setTransform(z * dpr, 0, 0, -z * dpr, (W / 2 - Cam.x * z + sx) * dpr, (H / 2 + Cam.y * z + sy) * dpr);
  R.frameLights.length = 0;

  const view = { x0: Cam.x - W / 2 / z - 2, x1: Cam.x + W / 2 / z + 2, y0: Cam.y - H / 2 / z - 2, y1: Cam.y + H / 2 / z + 2 };
  drawGround(ctx, view);

  const ents = G.entities.slice().sort((a, b) => a.z - b.z);
  for (const e of ents) if (!e.dead) e.draw(ctx);

  drawConstraints(ctx);
  drawParticles(ctx);
  drawProjectiles(ctx);
  drawTracers(ctx);
  if (typeof drawArcs === 'function') drawArcs(ctx, frameDt);
  Input.drawOverlay(ctx);

  // lights add up on the dark void; on the light background they are toned down
  ctx.globalCompositeOperation = THEME.blend;
  for (const l of G.lights) glow(ctx, l.x, l.y, l.r, l.col, l.a * (l.life / l.max) * THEME.lights);
  for (const l of R.frameLights) glow(ctx, l.x, l.y, l.r, l.col, l.a * THEME.lights);
  drawGlowParticles(ctx);
  ctx.globalCompositeOperation = 'source-over';

  // screen-space overlays
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawRuler(ctx, view);
  if (G.whiteout > 0.005) {
    // flashbang: full white that holds, then fades
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, G.whiteout)})`;
    ctx.fillRect(0, 0, W, H);
    G.whiteout -= frameDt * (G.whiteout > 1 ? 1.2 : 0.45);
  }
  Input.drawScreenOverlay(ctx);
}

/* the box: solid ground below the floor and terrain, and solid wall past the sides and ceiling */
function drawGround(ctx, v) {
  const hw = BOX.w / 2, H = BOX.h, T = BOX.terrain;
  const X0 = Math.min(v.x0, -hw) - 1, X1 = Math.max(v.x1, hw) + 1, Y0 = Math.min(v.y0, 0) - 1, Y1 = Math.max(v.y1, H) + 1;
  ctx.fillStyle = THEME.ground;
  ctx.fillRect(X0, Y0, X1 - X0, -Y0);                 // under the floor
  ctx.fillRect(X0, Y0, -hw - X0, Y1 - Y0);            // left wall
  ctx.fillRect(hw, Y0, X1 - hw, Y1 - Y0);             // right wall
  ctx.fillRect(-hw, H, BOX.w, Y1 - H);                // ceiling
  if (T) {
    ctx.beginPath(); ctx.moveTo(T[0][0], -0.1);
    for (const [x, y] of T) ctx.lineTo(x, y);
    ctx.lineTo(T[T.length - 1][0], -0.1); ctx.closePath(); ctx.fill();
  }
  // the inside edge of the box
  ctx.strokeStyle = THEME.line; ctx.lineWidth = 2 / Cam.z; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-hw, 0.0);
  if (T) for (const [x, y] of T) ctx.lineTo(x, y); else ctx.lineTo(hw, 0);
  ctx.lineTo(hw, 0); ctx.lineTo(hw, H); ctx.lineTo(-hw, H); ctx.lineTo(-hw, 0);
  ctx.stroke();
  // tick marks along the floor
  const x0 = Math.max(v.x0, -hw), x1 = Math.min(v.x1, hw);
  ctx.strokeStyle = THEME.tick; ctx.lineWidth = 1 / Cam.z;
  ctx.beginPath();
  for (let x = Math.ceil(x0); x <= x1; x++) {
    const h = x % 5 === 0 ? 0.16 : 0.06, gy = T ? groundY(x) : 0;
    ctx.moveTo(x, gy); ctx.lineTo(x, gy - h);
  }
  ctx.stroke();
  // blood and bullet holes: pools lie on the surface, splashes on walls are round
  const st = G.ground.getUserData().stains;
  for (const s of st) {
    if (s.x < x0 - 1 || s.x > x1 + 1) continue;
    const gy = T ? groundY(s.x) : 0, wy = s.wy != null ? s.wy : gy, onFloor = Math.abs(wy - gy) < 0.3;
    if (s.hole) { ctx.fillStyle = THEME.hole; if (onFloor) ctx.fillRect(s.x - s.r, gy - s.r * 2, s.r * 2, s.r * 2); else fillCircle(ctx, s.x, wy, s.r, THEME.hole); continue; }
    ctx.fillStyle = s.c;
    ctx.beginPath();
    if (onFloor) ctx.ellipse(s.x, gy + 0.004, s.r * 1.7, Math.min(s.r * 0.25, 0.03), 0, 0, TAU);
    else ctx.arc(s.x, wy, s.r * 0.8, 0, TAU);
    ctx.fill();
  }
}

function drawRuler(ctx, v) {
  if (Cam.z < 25) return;
  ctx.fillStyle = THEME.ruler;
  ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  for (let x = Math.ceil(v.x0 / 5) * 5; x <= v.x1; x += 5) {
    if (Math.abs(x) > BOX.w / 2) continue;
    const p = worldToScreen(x, groundY(x) - 0.2);
    if (p.y > R.H - 4) continue;
    ctx.fillText(x + ' m', p.x, p.y + 12);
  }
}

function drawConstraints(ctx) {
  // ropes & pins
  for (const r of G.ropes) {
    if (r.j._dead) continue;
    const a = r.j.getAnchorA(), b = r.j.getAnchorB();
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const slack = Math.max(0, r.len - d);
    ctx.strokeStyle = '#b89a6a'; ctx.lineWidth = 0.022;
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - slack * 0.6;
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.008; ctx.setLineDash([0.03, 0.03]); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const p of G.pins) {
    if (p.j._dead) continue;
    const a = p.j.getAnchorB();
    fillCircle(ctx, a.x, a.y, 0.05, '#d64545', '#1a0a0a', 0.012);
    fillCircle(ctx, a.x - 0.012, a.y + 0.012, 0.015, 'rgba(255,255,255,0.6)');
  }
}

/* all liquid blood in a few fills: one path per colour holding every drop, stream and drip.
   Flying drops are teardrops stretched along their motion; drops from one wound join into a tapered ribbon. */
const _bloodPaths = new Map(), _mistPaths = [null, null, null, null];
/* a round-ended capsule from (x1,y1, radius r1) to (x2,y2, radius r2), all wound the same way so a batch fills solid */
function capsule(q, x1, y1, r1, x2, y2, r2, caps = true) {
  const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy);
  if (caps) { q.moveTo(x1 + r1, y1); q.arc(x1, y1, r1, 0, TAU); }
  if (l < 1e-6) return;
  const nx = -dy / l, ny = dx / l;
  q.moveTo(x1 - nx * r1, y1 - ny * r1); q.lineTo(x2 - nx * r2, y2 - ny * r2); q.lineTo(x2 + nx * r2, y2 + ny * r2); q.lineTo(x1 + nx * r1, y1 + ny * r1); q.closePath();
  if (caps) { q.moveTo(x2 + r2, y2); q.arc(x2, y2, r2, 0, TAU); }
}
/* all liquid blood in a few fills: one path per colour holding every dot, streak, stream and drip */
function drawBlood(ctx) {
  const paths = _bloodPaths; paths.clear();
  const P = (c) => { let q = paths.get(c); if (!q) { q = new Path2D(); paths.set(c, q); } return q; };
  for (let i = 0; i < 4; i++) _mistPaths[i] = null;
  const tiny = 1.5 / (Cam.z || 60);          // under ~1.5 px a square reads the same as a circle and is far cheaper
  for (const p of G.particles) {
    const ty = p.type;
    if (ty === 'mist') {
      const k = Math.min(3, Math.floor(Math.min(1, (p.life / p.max) * 1.6) * 4));
      const q = _mistPaths[k] || (_mistPaths[k] = new Path2D());
      q.moveTo(p.x + p.size, p.y); q.arc(p.x, p.y, p.size, 0, TAU);
      continue;
    }
    if (ty === 'drip') {
      // a bead with a short tail where it has been
      const r = p.size * (0.7 + 0.3 * Math.min(1, p.vol)), q = P(p.color);
      q.moveTo(p.x + r, p.y); q.arc(p.x, p.y, r, 0, TAU);
      q.moveTo(p.x + r * 0.6, p.y + r * 0.9); q.arc(p.x, p.y + r * 0.9, r * 0.6, 0, TAU);
      continue;
    }
    if (ty !== 'blood') continue;
    const q = P(p.color);
    const L = p.link;
    if (L && !L.dead && L.life > 0) {
      // consecutive drops from one wound join into a stream
      const dx = L.x - p.x, dy = L.y - p.y;
      if (dx * dx + dy * dy < 0.03) { const w = (p.size + L.size) * 0.525; capsule(q, p.x, p.y, w, L.x, L.y, w, w > tiny); continue; }
    }
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 2.5) { const w = p.size * 0.7; capsule(q, p.x, p.y, w, p.x - p.vx * 0.012, p.y - p.vy * 0.012, w, w > tiny); }
    else if (p.size < tiny) q.rect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
    else { q.moveTo(p.x + p.size, p.y); q.arc(p.x, p.y, p.size, 0, TAU); }
  }
  for (const [c, q] of paths) { ctx.fillStyle = c; ctx.fill(q); }
  for (let i = 0; i < 4; i++) if (_mistPaths[i]) { ctx.fillStyle = `rgba(140,12,18,${0.035 + i * 0.03})`; ctx.fill(_mistPaths[i]); }
}
function drawParticles(ctx) {
  drawBlood(ctx);
  for (const p of G.particles) {
    const t = p.life / p.max;
    switch (p.type) {
      case 'blood': case 'drip': case 'mist': break;   // batched in drawBlood
      case 'debris':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, t * 3);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        ctx.restore(); ctx.globalAlpha = 1;
        break;
      case 'shell':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, t * 4);
        ctx.fillStyle = p.color || '#c9a14a'; ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
        ctx.restore(); ctx.globalAlpha = 1;
        break;
      case 'smoke':
        ctx.fillStyle = p.col + (0.32 * t) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
        break;
      case 'ring':
        ctx.strokeStyle = `rgba(255,230,190,${t * 0.6})`; ctx.lineWidth = 0.08 * t + 0.01;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - t * t), 0, TAU); ctx.stroke();
        break;
    }
  }
}
function drawGlowParticles(ctx) {
  for (const p of G.particles) {
    const t = p.life / p.max;
    switch (p.type) {
      case 'spark':
        ctx.strokeStyle = p.color; ctx.globalAlpha = t; ctx.lineWidth = p.size;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02); ctx.stroke(); ctx.globalAlpha = 1;
        break;
      case 'fire': case 'flame': {
        const col = t > 0.6 ? '255,220,120' : t > 0.3 ? '255,140,50' : '200,60,30';
        glow(ctx, p.x, p.y, p.size * 1.6, col, t * 0.9);
        break;
      }
      case 'glow': case 'orbit':
        glow(ctx, p.x, p.y, p.size * 1.5, p.col || '200,120,255', t);
        break;
      case 'flash':
        glow(ctx, p.x, p.y, p.size * (1.4 - t * 0.4), '255,235,190', t);
        break;
    }
  }
}
function drawProjectiles(ctx) {
  ctx.globalCompositeOperation = THEME.blend;
  for (const p of Combat.projectiles) {
    const l = Math.hypot(p.vx, p.vy) || 1;
    ctx.strokeStyle = `rgba(${p.col},0.9)`; ctx.lineWidth = p.size * 0.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx / l * 0.3, p.y - p.vy / l * 0.3); ctx.stroke();
    ctx.lineCap = 'butt';
    glow(ctx, p.x, p.y, p.size * 3, p.col, 0.9);
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawTracers(ctx) {
  ctx.globalCompositeOperation = THEME.blend;
  ctx.lineCap = 'round';
  for (const t of G.tracers) {
    const k = t.life / t.max;
    ctx.strokeStyle = `rgba(${THEME.tracer || t.col},${0.85 * k})`; ctx.lineWidth = t.w;
    ctx.beginPath(); ctx.moveTo(lerp(t.x2, t.x1, k), lerp(t.y2, t.y1, k)); ctx.lineTo(t.x2, t.y2); ctx.stroke();
  }
  for (const b of G.beams) {
    const k = b.life / b.max;
    ctx.strokeStyle = `rgba(${b.col},${0.5 * k})`; ctx.lineWidth = b.w * 3 * k;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.9 * k})`; ctx.lineWidth = b.w * 0.6 * k;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  ctx.globalCompositeOperation = 'source-over';
}
