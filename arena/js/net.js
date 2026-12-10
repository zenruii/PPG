'use strict';
// Peer-to-peer networking over WebRTC (PeerJS). The host's browser is the server:
// it runs the simulation and streams snapshots; clients send their inputs.

const PEER_PREFIX = 'stickscrap-arena-v1-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const STUN_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
let iceServers = STUN_SERVERS, relayConfigured = false, iceLoaded = false;

// STUN finds a direct route; TURN (from config.js) relays traffic when the network blocks that.
async function loadIceServers() {
  if (iceLoaded) return;
  const cfg = window.ARENA_CONFIG || {};
  let turn = Array.isArray(cfg.iceServers) ? cfg.iceServers.slice() : [];
  if (cfg.meteredApp && cfg.meteredApiKey) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(`https://${cfg.meteredApp}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(cfg.meteredApiKey)}`, { signal: ctl.signal });
      clearTimeout(t);
      if (r.ok) { const list = await r.json(); if (Array.isArray(list)) turn = turn.concat(list); }
      else console.warn('TURN credentials request failed', r.status);
    } catch (e) { console.warn('TURN credentials request failed', e); }
  }
  turn = turn.filter(s => s && s.urls && !String(s.urls).startsWith('stun:'));
  relayConfigured = turn.length > 0;
  iceServers = STUN_SERVERS.concat(turn);
  iceLoaded = true;
}

const BLOCKED_MSG_NO_RELAY = "Couldn't connect: this network blocks direct connections between players (common on school and work Wi-Fi). The game needs a relay server set up in arena/config.js.";
const BLOCKED_MSG_RELAY = "Couldn't connect, even through the relay server. The network may be blocking it, or the relay's free quota may be used up.";

// Which route an open connection uses: 'direct' or 'relay'.
async function routeOf(conn) {
  try {
    const stats = await conn.peerConnection.getStats();
    let pair = null;
    stats.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId); });
    if (!pair) stats.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
    if (!pair) return null;
    const l = stats.get(pair.localCandidateId), rm = stats.get(pair.remoteCandidateId);
    return (l && l.candidateType === 'relay') || (rm && rm.candidateType === 'relay') ? 'relay' : 'direct';
  } catch (_) { return null; }
}

function peerOptions() {
  const q = new URLSearchParams(location.search);
  const o = { debug: 1, config: { iceServers } };
  // Optional self-hosted signalling server: ?peerhost=example.com&peerport=443&peersecure=1&peerpath=/
  if (q.get('peerhost')) {
    o.host = q.get('peerhost');
    o.port = +(q.get('peerport') || 9000);
    o.path = q.get('peerpath') || '/';
    o.secure = q.get('peersecure') === '1';
  }
  return o;
}

function randomCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[(Math.random() * CODE_ALPHABET.length) | 0];
  return s;
}

class HostNet {
  constructor(h) { this.h = h; this.conns = new Set(); this.peer = null; this.code = null; }

  async start() {
    await loadIceServers();
    return new Promise((resolve, reject) => {
      let tries = 0;
      const attempt = () => {
        const code = randomCode();
        const peer = new Peer(PEER_PREFIX + code, peerOptions());
        let opened = false;
        peer.on('open', () => { opened = true; this.peer = peer; this.code = code; resolve(code); });
        peer.on('error', e => {
          if (!opened && e.type === 'unavailable-id' && tries++ < 5) { peer.destroy(); attempt(); return; }
          if (!opened) { peer.destroy(); reject(new Error(netErrorText(e))); return; }
          console.warn('peer error', e.type, e);
        });
        peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (_) { /* ignore */ } }, 1000); });
        peer.on('connection', conn => this.accept(conn));
      };
      attempt();
    });
  }

  accept(conn) {
    conn.on('open', () => this.conns.add(conn));
    conn.on('data', msg => { if (msg && typeof msg === 'object') this.h.onData(conn, msg); });
    const gone = () => { if (this.conns.delete(conn)) this.h.onLeave(conn); };
    conn.on('close', gone);
    conn.on('error', gone);
    // Some browsers never fire 'close' when the remote tab disappears; watch the ICE state too.
    const pc = conn.peerConnection;
    if (pc) pc.addEventListener('iceconnectionstatechange', () => {
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') { gone(); try { conn.close(); } catch (_) { /* ignore */ } }
    });
  }

  send(conn, msg) { if (conn.open) try { conn.send(msg); } catch (e) { console.warn(e); } }

  broadcast(msg) { for (const c of this.conns) this.send(c, msg); }

  close() { for (const c of this.conns) try { c.close(); } catch (_) { /* ignore */ } this.conns.clear(); if (this.peer) this.peer.destroy(); }
}

class ClientNet {
  constructor(h) { this.h = h; this.peer = null; this.conn = null; }

  async join(code) {
    await loadIceServers();
    return new Promise((resolve, reject) => {
      const peer = new Peer(peerOptions());
      this.peer = peer;
      let done = false;
      const fail = msg => { if (done) return; done = true; peer.destroy(); reject(new Error(msg)); };
      const timer = setTimeout(() => fail(relayConfigured ? BLOCKED_MSG_RELAY : BLOCKED_MSG_NO_RELAY), relayConfigured ? 25000 : 15000);
      peer.on('error', e => {
        if (!done) { clearTimeout(timer); fail(e.type === 'peer-unavailable' ? `No room with code ${code}.` : netErrorText(e)); }
        else console.warn('peer error', e.type, e);
      });
      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'json' });
        this.conn = conn;
        conn.on('open', async () => {
          if (done) return; done = true; clearTimeout(timer);
          this.route = await routeOf(conn);
          resolve();
        });
        conn.on('data', msg => { if (msg && typeof msg === 'object') this.h.onData(msg); });
        const gone = () => { if (done) this.h.onClose(); };
        conn.on('close', gone);
        conn.on('error', gone);
        const watch = () => {
          const pc = conn.peerConnection;
          if (!pc) { if (!done) setTimeout(watch, 200); return; }
          pc.addEventListener('iceconnectionstatechange', () => {
            const st = pc.iceConnectionState;
            if (st !== 'failed' && st !== 'closed') return;
            if (!done) { clearTimeout(timer); fail(relayConfigured ? BLOCKED_MSG_RELAY : BLOCKED_MSG_NO_RELAY); }
            else gone();
          });
        };
        watch();
      });
    });
  }

  send(msg) { if (this.conn && this.conn.open) try { this.conn.send(msg); } catch (e) { console.warn(e); } }

  close() { if (this.peer) this.peer.destroy(); }
}

function netErrorText(e) {
  switch (e && e.type) {
    case 'browser-incompatible': return 'This browser does not support WebRTC.';
    case 'network': case 'server-error': case 'socket-error': case 'socket-closed':
      return 'Could not reach the matchmaking server. Check your internet connection.';
    case 'webrtc': return 'Peer-to-peer connection failed (a strict firewall or school/work network can block it).';
    default: return (e && e.message) || 'Network error.';
  }
}
