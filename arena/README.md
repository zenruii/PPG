# Stickscrap Arena

An online multiplayer stick-figure brawler that runs in the browser. Everyone spawns in an arena, weapons drop from the sky every few seconds, and the last stick standing wins the round. After the chosen number of rounds, whoever has the most round wins takes the match. If the top players are tied, tiebreaker rounds are played until someone leads.

## Playing

1. One person opens the game and clicks **Host an online game**. They get a 4-letter room code.
2. Everyone else opens the same page, types the code (or opens the invite link the host copies), and clicks **Join**. 2 to 8 players.
3. The host picks the number of rounds (3, 5, 7, 10 or 15) and clicks **Start match**.

People who join while a match is running spawn at the start of the next round.

### Controls

| Action | Input |
| --- | --- |
| Move | `A` `D` |
| Jump / wall-jump | `W` or `Space` |
| Drop through a platform | `S` |
| Aim | Mouse |
| Shoot / punch / swing | Left click (or `F`) |
| Throw your weapon | Right click or `Q` (an empty gun throws itself when you click) |
| Swap with a weapon on the floor | `E` |
| Menu / mute | `Esc` / `M` |

Keyboard and mouse are needed; phones aren't supported.

### Rules

- 100 health. Falling off the arena kills you instantly.
- Walking over a weapon with empty hands picks it up.
- Weapons: pistol, SMG, rifle, shotgun, sniper, rocket launcher and sword. Guns have limited ammo; thrown weapons hurt. A sword swing knocks bullets back.
- Six arenas, picked at random each round: Floating Isles, The Pit, The Cage, Pillars, Ziggurat and Scaffold.
- After 75 seconds a round goes to sudden death and everyone slowly loses health.

## How the multiplayer works

There is no game server. The host's browser runs the game and the other players connect to it directly over WebRTC, using [PeerJS](https://peerjs.com/) (bundled in `vendor/`). The free public PeerJS server is only used to introduce players to each other via the room code; the gameplay traffic goes player to host.

- The host simulates everything at 60 ticks per second and sends snapshots 30 times a second.
- Each player's own movement is predicted locally and corrected against the host, so moving feels instant even with lag. Other players are shown smoothly interpolated about 80 ms behind.
- If the host leaves, the game ends for everyone. The host's tab can be in the background, but it must stay open.

Limits worth knowing:

- Some networks (school, office, some mobile carriers) block direct connections between players. The joiner then sees *"this network blocks direct connections"*. Set up a relay server (below) to fix this.
- The host's internet connection matters most, since everyone connects to them.

### Relay server (needed for school and work networks)

When a direct connection is blocked, the game can route traffic through a TURN relay instead. Both players connect out to the relay on port 443, the same port as normal websites, which those networks allow. Players who can connect directly still do; only blocked players use the relay.

Setup with a free [Metered](https://www.metered.ca/stun-turn) account:

1. Sign up, then create a TURN app. Its address looks like `yourname.metered.live`.
2. Find the app's **API key** in the Metered dashboard.
3. Edit `arena/config.js` (you can do it in GitHub's web editor) and fill in:
   ```js
   meteredApp: 'yourname',        // the part before .metered.live
   meteredApiKey: 'your-api-key',
   ```
4. Commit. GitHub Pages redeploys in a minute or two.

In the lobby, a joining player sees *"connected directly"* or *"connected via relay"*, so you can tell which route was used. A relayed player uses roughly 100 to 150 MB per hour of play, so keep an eye on your plan's monthly allowance.

Any other TURN provider works too: put its servers in the `iceServers` list in `config.js`.

### Optional: your own signalling server

To avoid depending on the public PeerJS server, run [peerjs-server](https://github.com/peers/peerjs-server) somewhere and add its address to the URL:

```
?peerhost=your.server.com&peerport=443&peersecure=1&peerpath=/
```

Invite links keep these settings.

## Hosting on GitHub Pages

The game is plain static files (no build step), so GitHub Pages can serve it:

1. On GitHub, open the repository's **Settings › Pages**.
2. Under **Build and deployment**, set **Source** to *Deploy from a branch*, pick the branch that has the `arena/` folder and the `/ (root)` folder, and save.
3. After a minute the game is live at `https://<your-username>.github.io/<repo>/arena/`.

To try it locally, serve the folder over HTTP (for example `python3 -m http.server` in the repository root, then open `http://localhost:8000/arena/`). Opening `index.html` straight from disk won't connect to other players.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `style.css` | Page, menus and lobby |
| `js/data.js` | Arenas and weapon stats |
| `js/sim.js` | Physics, weapons, damage (runs on the host; movement also runs on clients for prediction) |
| `js/match.js` | Rounds, scoring, tiebreakers and player input queues |
| `config.js` | Relay (TURN) server settings |
| `js/net.js` | PeerJS host and client connections, relay setup |
| `js/render.js` | Stick figures, ragdolls, particles and HUD |
| `js/audio.js` | Synthesised sound effects |
| `js/main.js` | Input, game loops, snapshots, prediction and interpolation |
