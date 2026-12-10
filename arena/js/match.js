'use strict';
// Host-side match controller: roster, rounds, scoring and remote input queues.

class Match {
  constructor() {
    this.roster = [];      // {id, name, color, wins, kills, spec, q}
    this.phase = 'lobby';  // lobby | countdown | play | ending | score | over
    this.round = 0; this.total = 7; this.tick = 0; this.phaseEnd = 0; this.roundStart = 0;
    this.sim = null; this.lastMap = -1; this.winner = -1; this.champ = -1; this.tiebreak = false;
    this.nextPid = 1; this.dirty = true;
  }

  pickColor(want) {
    const used = new Set(this.roster.map(r => r.color));
    if (want && !used.has(want)) return want;
    return PLAYER_COLORS.find(c => !used.has(c)) || PLAYER_COLORS[this.roster.length % PLAYER_COLORS.length];
  }

  add(name, color) {
    if (this.roster.length >= MAX_PLAYERS) return null;
    const r = {
      id: this.nextPid++, name: String(name || 'Player').slice(0, 14), color: this.pickColor(color),
      wins: 0, kills: 0, spec: this.phase !== 'lobby', q: [],
    };
    this.roster.push(r);
    this.dirty = true;
    return r;
  }

  remove(id) {
    this.roster = this.roster.filter(r => r.id !== id);
    if (this.sim) this.sim.players.delete(id);
    this.dirty = true;
    if (this.phase !== 'lobby' && this.roster.length < 2) this.toLobby();
  }

  get(id) { return this.roster.find(r => r.id === id); }

  queueInput(id, msg) {
    const r = this.get(id);
    if (!r) return;
    r.q.push(msg);
    if (r.q.length > 20) r.q.splice(0, r.q.length - 20);
  }

  start(total) {
    if (this.roster.length < 2) return false;
    this.total = total;
    for (const r of this.roster) { r.wins = 0; r.kills = 0; r.spec = false; }
    this.round = 0; this.champ = -1; this.tiebreak = false;
    this.nextRound();
    return true;
  }

  nextRound() {
    if (this.roster.length < 2) { this.toLobby(); return; }
    this.round++;
    for (const r of this.roster) { r.spec = false; r.q.length = 0; }
    let m;
    do { m = (Math.random() * MAPS.length) | 0; } while (m === this.lastMap && MAPS.length > 1);
    this.lastMap = m;
    this.sim = new Sim(m, this.roster.map(r => r.id));
    this.phase = 'countdown'; this.phaseEnd = this.tick + 150; this.winner = -1;
    this.dirty = true;
  }

  toLobby() {
    this.phase = 'lobby'; this.sim = null; this.champ = -1;
    for (const r of this.roster) { r.spec = false; r.q.length = 0; }
    this.dirty = true;
  }

  consumeQueue(r, p) {
    if (!r.q.length) return;
    let inp = r.q.shift(), pressed = inp.p | 0;
    while (r.q.length > 3) { inp = r.q.shift(); pressed |= inp.p | 0; } // catch up if the client got ahead
    p.inBtn = inp.b | 0; p.inPressed |= pressed;
    if (typeof inp.a === 'number' && isFinite(inp.a)) p.aim = inp.a;
    p.ack = inp.s | 0;
  }

  update() {
    this.tick++;
    const sim = this.sim;
    if (this.phase === 'lobby' || !sim) return;
    for (const r of this.roster) {
      const p = sim.players.get(r.id);
      if (!p) { r.q.length = 0; continue; }
      this.consumeQueue(r, p);
    }
    const frozen = this.phase === 'countdown';
    sim.step(frozen, this.phase === 'play' || this.phase === 'ending');

    switch (this.phase) {
      case 'countdown':
        if (this.tick >= this.phaseEnd) { this.phase = 'play'; this.roundStart = this.tick; this.dirty = true; }
        break;
      case 'play':
        if (!sim.sudden && this.tick - this.roundStart > SUDDEN_DEATH_AFTER * TICK_RATE) { sim.sudden = true; this.dirty = true; }
        if (sim.aliveIds().length <= 1) { this.phase = 'ending'; this.phaseEnd = this.tick + 100; this.dirty = true; }
        break;
      case 'ending':
        if (this.tick >= this.phaseEnd) this.finishRound();
        break;
      case 'score':
        if (this.tick >= this.phaseEnd) this.nextRound();
        break;
      case 'over':
        if (this.tick >= this.phaseEnd) this.toLobby();
        break;
    }
  }

  finishRound() {
    const sim = this.sim;
    const alive = sim.aliveIds();
    this.winner = alive.length === 1 ? alive[0] : -1;
    const w = this.get(this.winner);
    if (w) w.wins++;
    for (const id in sim.kills) { const r = this.get(+id); if (r) r.kills += sim.kills[id]; }
    this.phase = 'score'; this.phaseEnd = this.tick + 210;
    if (this.round >= this.total) {
      const top = Math.max(...this.roster.map(r => r.wins));
      const leaders = this.roster.filter(r => r.wins === top);
      if (leaders.length === 1) { this.champ = leaders[0].id; this.phase = 'over'; this.phaseEnd = this.tick + 60 * 20; }
      else this.tiebreak = true;
    }
    this.dirty = true;
  }

  state() {
    return {
      t: 'st', phase: this.phase, round: this.round, total: this.total, map: this.sim ? this.sim.mapIdx : -1,
      tick: this.tick, phaseEnd: this.phaseEnd, winner: this.winner, champ: this.champ, tiebreak: this.tiebreak,
      sudden: this.sim ? this.sim.sudden : false,
      roster: this.roster.map(r => ({ id: r.id, name: r.name, color: r.color, wins: r.wins, kills: r.kills, spec: r.spec })),
    };
  }
}
