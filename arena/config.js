// Relay (TURN) server settings.
//
// Players on school, work or some mobile networks can't connect to each other directly.
// A TURN relay fixes that: when the direct link is blocked, the game traffic goes through
// the relay instead. Fill in ONE of the options below. See README.md ("Relay server").
//
// These values end up in the public web page; that's normal for TURN credentials.
window.ARENA_CONFIG = {
  // Option 1 (easiest): a free Metered.ca account (metered.ca/stun-turn).
  // meteredApp is the part before ".metered.live" in your app's address, e.g. 'stickscrap'.
  meteredApp: '',
  meteredApiKey: '',

  // Option 2: any other TURN servers, e.g.
  // [{ urls: 'turns:turn.example.com:443?transport=tcp', username: 'user', credential: 'pass' }]
  iceServers: [],
};
