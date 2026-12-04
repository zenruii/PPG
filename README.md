# Voidbox

A 2D physics ragdoll sandbox in the spirit of People Playground. Grey crash-test dummies stand in a black void. Throw them, shoot them, stab them, set them on fire and blow them up, and they react: they bleed, break bones, get concussed, black out, clutch their wounds and try to get back on their feet.

Runs entirely in the browser. No build step needed to play.

## Play

- Open `index.html` in a browser (works straight from `file://`), or
- open the single-file build `dist/voidbox.html`, which has everything inlined and works offline.

## Controls

| Action | Input |
| --- | --- |
| Grab and throw | Left-drag |
| Use held item (fire, toggle blade, pull pin) | `Space` / `F` (hold for automatic weapons) |
| Object menu: use, anchor, flip, straighten, duplicate, ignite or extinguish, delete (dummies: inspect, wake up, heal) | Right-click |
| Anchor or free the object under the cursor (fixes it in place; anchored dummies hang by the chest) | `Z` |
| Rotate held item or item being placed | `Q` `E` |
| Pan / zoom | Right-drag or drag empty space, `WASD` / wheel, pinch on touch |
| Flip / rotate before placing | `F` / `Q` `E` |
| Place several copies | `Shift` + click |
| Tools: Grab, Pin, Rope, Explode, Ignite, Heal, Delete, Weld | `1` to `8` |
| Pause, slow motion, health overlay | `P`, `T`, `L` |
| Stop time (everything freezes and shots hang in the air until time restarts; whatever you hold still moves) | `Y` |
| Light or dark background (remembered between visits) | `B` |
| Spawn a dummy at the cursor | `G` |
| Spawn the last item you picked from the catalog again | `R` |
| Drive a tank | Right-click › Drive, then `A` `D` drive, `W` `S` aim the gun, `Space` fire, `Esc` get out |
| Clear blood and debris | `C` |
| Delete under cursor | `X` / `Del` |
| Delete tool: drag a box to select everything inside (`Shift` adds more), then delete it all | `Enter` / `Del` (`Esc` clears) |

On touch screens a round **Use** button activates the item you are holding.

## What's in the box

**Dummies.** Thirteen-part articulated ragdolls (head, chest, abdomen, upper and lower arms, thighs, shins, feet) with joint limits and muscle motors. Conscious dummies balance and stand, get back up after being knocked down, flail when airborne, writhe in pain and reach for their worst bleeding wound with a free hand.

Each body part tracks tissue damage, fractures, wounds and burns. The dummy as a whole tracks blood volume, brain health, pain and consciousness:

- **Gunshots.** Entry and exit wounds, penetration through several bodies, chance of fractures, headshots. Chest hits can reach the heart (death in seconds) or a lung (blood loss and fading consciousness); bigger rounds hit something vital more often.
- **Visible damage.** Bruises land where the hit did and stay purple, deepening as they age. Bad breaks show bone, bleeding wounds trickle and soak, burns blister and char, and blasts leave soot.
- **Blades.** Lacerations, stab wounds, impalement and dismemberment. A swing that lands edge-first bites in and the blade sticks in the wound; pull it back out, or shove it further to cut through a limb. Stabs need less force than before. Swung blades slide off instead of wedging between the head and the body. A running chainsaw or chainsword grinds into flesh and saws through limbs.
- **Blunt trauma.** Concussions and knockouts, skull fractures, broken necks, fractured limbs and ribs.
- **Falls and slams.** Deceleration trauma, internal bleeding and leg fractures from hard landings.
- **Fire.** Started only by real fire (flamethrower, Molotov, flares, the Ignite tool, burning fuel); explosions scorch but don't set things alight. Spreads between limbs and wood, chars skin and causes shock.
- **Blood loss.** Pulses with the heartbeat, clots over time and leads to fainting and death.
- **Liquid blood.** Bullets throw a puff of spray where they go in and a jet out of the exit wound. Wounds pour connected streams, fresh stumps spurt in time with the heart for several seconds, drops splash, run down walls and bodies as drips and spread into pools on the floor.

**Armoured dummies.** The People tab has three armoured variants, rated like real body armour:
- **Light Armor Dummy:** a handgun-rated helmet and a rifle plate carrier over the chest. The belly and limbs are open.
- **Medium Armor Dummy:** a rifle-rated full-cut helmet with ear cups and a mandible guard, a heavier chest plate, a soft belly panel, soft thigh armour, hard shin guards with knee pads, and armoured boots.
- **Heavy Armor Dummy:** modelled on the real Maska-1SCh titanium helmet with its slotted steel face shield and a 6B13-style assault suit. Plates cover the chest, belly, upper and lower arms (elbow cops and armoured gloves), thighs and shins (knee cops), with steel-toed boots.

Soft armour and helmets stop handgun rounds, buckshot and shrapnel; rifle plates stop rounds up to 7.62 mm. Armour-piercing rounds push through lighter ratings, and .338 Lapua and .50 BMG go through everything. A stopped round leaves a strike mark, a bruise and some pain but no wound, and on its own it can't knock the wearer down or cause a fatal head injury. Armour does not wear out. It also soaks blasts: grenade, C4 and rocket fragments stop on armoured parts, and the heavy suit shrugs off blast knockouts entirely. Plates and helmets turn blades and arrows, and soft armour turns most of a slash.

**Toughness.** Light rounds rarely knock anyone down: a single pistol or SMG hit to the legs makes them flinch and limp, and bones break mostly to heavy rifle rounds. Pain, blood loss and accumulated leg damage still bring them down.

Broken legs mean no standing. Severe pain causes shock, and a damaged brain means coma. Right-click an unconscious dummy and pick Wake up to bring it round without treating its injuries. Right-click a dummy and pick Inspect to open its stats: vitals, a body map, injury counts and current conditions.

**Melee.** Combat knife, longsword, katana, machete, fire axe, spear, pitchfork, jousting lance, sledgehammer, flanged mace, thunder hammer, baseball bat, crowbar, chainsaw, chainsword, shuriken.

**Firearms.** Real guns, each firing its actual cartridge: bullet speed, energy, penetration and wound size come from a ballistics table, so a 9 mm and a .50 BMG behave very differently.
- Pistols and SMGs: Glock 17, .44 Magnum, Desert Eagle, Uzi, MP9, Kriss Vector, P90.
- Rifles: AK-47, M4A1-S (suppressed), AUG, AWP, Mosin-Nagant, M40, Barrett M82.
- Shotguns: SPAS-12, Mossberg 590, AA-12, Saiga-12 loaded with Dragon's Breath (sets targets alight).
- Heavy: PKM, MG 42 (1800 rounds a minute on a reduced load, so it hits like a handgun and any body armour stops it), M2 Browning, minigun (spin-up).

**Other ranged weapons.** Crossbow and compound bow (hold to draw; arrows and bolts are barbed and stay lodged in what they hit), taser (makes the target convulse), harpoon gun (tethered; use again to reel in on its own, it drops the catch and reloads when it gets back, a third press cuts loose; the reel turns as the line runs), detonator flare gun (use again while the flare is out to blow it up), flamethrower.

**Explosives.** RPG-7 firing a PG-7V rocket, M320 grenade launcher (40 mm grenades arm after a few metres), frag grenade (shrapnel), flashbang (blinds the screen and stuns dummies that can see it), C4 (sticky, timed, with a keypad countdown), landmine, claymore (directional, tripped by anyone in front of its convex FRONT face), explosive barrel and fuel pump (chain reactions), Molotov.

**Sci-fi.** Energy sword, laser sword, twin laser staff, plasma grenade (sticky), singularity grenade (black hole), railgun, plasma rifle, plasma cutter (slices limbs), ray gun, plasma cannon (charged orb that zaps everything nearby), tesla gun (chain lightning), freeze ray (frozen dummies shatter), gravity gun.

**Gadgets.** Life syringe (heals and revives; syringes inject without leaving a wound), adrenaline, sedative, hanging lamp, and two sentries: the Sentry Gun (single barrel, slow deliberate shots) and the Heavy Sentry (twin rotary guns plus a four-rocket pod). Both sweep with a red tracking laser, turn slowly and need a lock-on that builds slower against fast movers.

**Tanks.** M4 Sherman, Tiger I and Leopard 2, each spawned with a crew of four. Hulls are bolted together from separate armour plates on a frame with sprung road wheels and treads, so plates dent, get holed and fall off. Every plate has a real thickness (Sherman 63 mm sloped glacis, Tiger 100 mm flat front, Leopard 600 mm composite), and shells compare their penetration against the plate's thickness and impact angle. A penetrating shell explodes inside and sometimes cooks off the ammunition and throws the turret off. Shallow hits ricochet. A tank needs its driver to move and a gunner to fire.

**Props.** Crates (breakable, flammable), steel crate, plank, brick, concrete block, steel ball, tyre, table, chair, sofa, bed, hay bale, sandbags, park bench, street lamp, glass pane (shatters into sharp shards), ramp, fixed platform, wall, spike strip.

**Building parts.** A sandbox kit in its own tab (the fuel pump lives here too): brick, concrete and wooden walls, windows, doors, barn doors, concrete slabs, wooden floors, roof panels, steel beams and columns, stairs, sign boards, glass, sandbags and hay. Parts snap onto whatever is under the cursor and weld themselves to the parts they touch. The Weld tool (`8`) joins any two objects; click a weld marker to cut it. Welds snap under heavy load or a hard jolt, and parts crack and break into bricks, rubble, splinters or bent steel, so buildings come apart piece by piece.

**Buildings.** Presets assembled from the same parts, with no fixed backgrounds: house, two-storey townhouse with a balcony, gas station with explosive pumps and a mini mart, barn with a hayloft, concrete bunker with a firing slit, 12 m watchtower, and a Town Street preset that lays out a whole street with locals.

## Project layout

```
index.html          page shell, UI markup and styles
js/core.js          world, materials, entities, contact handling, particles, sim step
js/ragdoll.js       dummy anatomy, balance controller, physiology and injuries
js/combat.js        bullets, beams, blades, impalement, explosions, fire
js/items.js         every spawnable item
js/tanks.js         plate-built tanks, crews, armour penetration and driving
js/timestop.js      time stop: freezes the world, holds fired rounds until it restarts
js/arsenal.js       newer weapons and the extra model detail
js/guns.js          firearm framework: calibres, ballistics, firing and drawing helpers
js/gunmodels.js     side-profile firearm models traced from reference photos
js/arsenal2.js      more weapons (bow, harpoon, taser, flamethrower)
js/arsenal3.js      side-profile models for the bows, launchers and explosives; M320, flashbang
js/turrets.js       sentry guns
js/armor.js         body armour: ratings, stopping rounds and blades, drawing, armoured dummies
js/town.js          furniture and street props
js/build.js         building parts, welds, snap placement, building presets
js/marks.js         bruises, fractures, burns and other visible damage
js/render.js        camera and canvas rendering
js/ui.js            input, tools, catalog, inspector
js/audio.js         synthesized sound effects (WebAudio, no assets)
js/main.js          boot, starting scene and main loop
js/vendor/          planck.js 1.4.3 (Box2D port, MIT)
tools/build.mjs     bundles everything into dist/voidbox.html
```

Physics runs at a fixed 120 Hz on [planck.js](https://github.com/piqnt/planck.js). Rebuild the single-file version after changing code:

```bash
node tools/build.mjs
```
