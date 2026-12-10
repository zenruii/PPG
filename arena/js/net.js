'use strict';
// Peer-to-peer networking over WebRTC (PeerJS). The host's browser is the server:
// it runs the simulation and streams snapshots; clients send their inputs.

const PEER_PREFIX = 'stickscrap-arena-v1-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

function peerOptions() {
  const q = new URLSearchParams(location.search);
  const o = {
    debug: 1,
    config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] },
  };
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

  start() {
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

  join(code) {
    return new Promise((resolve, reject) => {
      const peer = new Peer(peerOptions());
      this.peer = peer;
      let done = false;
      const fail = msg => { if (done) return; done = true; peer.destroy(); reject(new Error(msg)); };
      const timer = setTimeout(() => fail('Could not reach that room. Check the code, or the network may be blocking peer-to-peer connections.'), 15000);
      peer.on('error', e => {
        if (!done) { clearTimeout(timer); fail(e.type === 'peer-unavailable' ? `No room with code ${code}.` : netErrorText(e)); }
        else console.warn('peer error', e.type, e);
      });
      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'json' });
        this.conn = conn;
        conn.on('open', () => { if (done) return; done = true; clearTimeout(timer); resolve(); });
        conn.on('data', msg => { if (msg && typeof msg === 'object') this.h.onData(msg); });
        const gone = () => { if (done) this.h.onClose(); };
        conn.on('close', gone);
        conn.on('error', gone);
        const pc = conn.peerConnection;
        if (pc) pc.addEventListener('iceconnectionstatechange', () => {
          if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') gone();
        });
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
