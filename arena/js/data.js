'use strict';
// Static game data: world size, arenas and weapons.

const WORLD_W = 1600, WORLD_H = 900;

// solids: [x, y, w, h]  (blocks you can't pass through)
// plats:  [x, y, w]     (one-way platforms: jump up through them, hold S to drop down)
// spawns: [x, y]        (feet position)
const MAPS = [
  {
    name: 'Floating Isles',
    sky: ['#14213d', '#3a1f5d'], ground: '#23253a', edge: '#ffb703',
    solids: [[150, 600, 400, 50], [650, 480, 300, 40], [1050, 600, 400, 50], [300, 470, 160, 22], [1140, 470, 160, 22]],
    plats: [[700, 350, 200], [120, 360, 160], [1320, 360, 160]],
    spawns: [[250, 600], [1350, 600], [520, 600], [1080, 600], [800, 480], [380, 470], [1220, 470], [720, 480]],
  },
  {
    name: 'The Pit',
    sky: ['#2b0f0e', '#7a2e1d'], ground: '#1e1414', edge: '#ff6b35',
    solids: [[60, 760, 580, 50], [960, 760, 580, 50], [300, 650, 80, 110], [1220, 650, 80, 110], [720, 390, 160, 24]],
    plats: [[620, 640, 360], [160, 530, 240], [1200, 530, 240], [700, 510, 200]],
    spawns: [[150, 760], [1450, 760], [500, 760], [1100, 760], [800, 640], [280, 530], [1320, 530], [800, 390]],
  },
  {
    name: 'The Cage',
    sky: ['#0b2027', '#40798c'], ground: '#16262e', edge: '#70a9a1',
    solids: [[0, 0, 40, 900], [1560, 0, 40, 900], [0, 840, 1600, 60], [770, 740, 60, 100]],
    plats: [[140, 720, 220], [1240, 720, 220], [420, 600, 240], [940, 600, 240], [660, 480, 280],
      [160, 470, 220], [1220, 470, 220], [700, 350, 200]],
    spawns: [[120, 840], [1480, 840], [250, 720], [1350, 720], [540, 600], [1060, 600], [800, 480], [270, 470]],
  },
  {
    name: 'Pillars',
    sky: ['#1b1b3a', '#693668'], ground: '#1f1a2e', edge: '#f7a1c4',
    solids: [[60, 780, 680, 40], [860, 780, 680, 40], [400, 650, 50, 130], [1150, 650, 50, 130]],
    plats: [[700, 690, 200], [150, 650, 180], [1270, 650, 180], [540, 520, 200], [860, 520, 200], [300, 400, 180], [1120, 400, 180], [700, 280, 200]],
    spawns: [[200, 780], [1400, 780], [600, 780], [1000, 780], [240, 650], [1360, 650], [640, 520], [960, 520]],
  },
  {
    name: 'Ziggurat',
    sky: ['#3d2c00', '#c9a227'], ground: '#2e2414', edge: '#fff3b0',
    solids: [[300, 780, 1000, 120], [450, 660, 700, 120], [600, 540, 400, 120], [720, 420, 160, 120]],
    plats: [[60, 660, 180], [1360, 660, 180], [100, 530, 160], [1340, 530, 160], [700, 300, 200]],
    spawns: [[380, 780], [1220, 780], [520, 660], [1080, 660], [650, 540], [950, 540], [150, 660], [1450, 660]],
  },
  {
    name: 'Scaffold',
    sky: ['#0d1b2a', '#1b4965'], ground: '#132231', edge: '#5fa8d3',
    solids: [[500, 820, 600, 40]],
    plats: [[80, 695, 260], [1260, 695, 260], [640, 695, 320], [380, 570, 260], [960, 570, 260],
      [120, 445, 260], [1220, 445, 260], [670, 445, 260], [400, 320, 240], [960, 320, 240]],
    spawns: [[180, 695], [1420, 695], [510, 570], [1090, 570], [700, 820], [900, 820], [250, 445], [1350, 445]],
  },
];

// Weapon definitions. dmg is per bullet; kb is knockback speed added to the target;
// recoil pushes the shooter back; len is the barrel length used for muzzles and drawing.
const WEAPONS = {
  pistol:  { name: 'Pistol',   dmg: 22, spd: 1900, cd: 0.26, auto: false, ammo: 12, spread: 0.02, pellets: 1, kb: 260, recoil: 60, len: 20 },
  smg:     { name: 'SMG',      dmg: 10, spd: 1800, cd: 0.07, auto: true,  ammo: 40, spread: 0.10, pellets: 1, kb: 110, recoil: 22, len: 24 },
  rifle:   { name: 'Rifle',    dmg: 17, spd: 2300, cd: 0.11, auto: true,  ammo: 30, spread: 0.035, pellets: 1, kb: 170, recoil: 32, len: 34 },
  shotgun: { name: 'Shotgun',  dmg: 11, spd: 1600, cd: 0.85, auto: false, ammo: 6,  spread: 0.26, pellets: 7, kb: 140, recoil: 430, len: 32 },
  sniper:  { name: 'Sniper',   dmg: 100, spd: 4200, cd: 1.3, auto: false, ammo: 4,  spread: 0,    pellets: 1, kb: 760, recoil: 320, len: 44 },
  rocket:  { name: 'Rockets',  dmg: 0,  spd: 950,  cd: 1.0,  auto: false, ammo: 3,  spread: 0,    pellets: 1, kb: 0, recoil: 260, len: 38, rocket: true },
  sword:   { name: 'Sword',    dmg: 46, cd: 0.42, melee: true, range: 80, kb: 680, len: 44, ammo: 0 },
};
const WEAPON_IDS = Object.keys(WEAPONS);
const WEAPON_POOL = ['pistol', 'pistol', 'smg', 'smg', 'rifle', 'shotgun', 'shotgun', 'sniper', 'rocket', 'sword', 'sword'];

const PLAYER_COLORS = ['#ff4d6d', '#4cc9f0', '#80ed99', '#ffd60a', '#c77dff', '#ff9f1c', '#f1faee', '#2ec4b6'];
