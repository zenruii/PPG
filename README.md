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
| Drive a vehicle (any machine with an engine and someone in a seat) | Right-click any part › Drive, then `A` `D` drive, `W` `S` aim the gun, `Space` fire, `Esc` get out |
| Put a dummy in a seat / take it out | Drop it on the seat / right-click › Get out |
| Clear blood and debris | `C` |
| Undo the last edit (placing, deleting, welds, ropes, pins, moving something) | `Ctrl` + `Z` |
| Camera follows the dummy or object under the cursor (again to let go) | `V` |
| Cycle a dummy's behaviour: idle, wander, flee, follow cursor, fight | `N` / right-click › Behaviour |
| World panel: maps, gravity, wind | `M` / the landscape button |
| Delete under cursor | `X` / `Del` |
| Delete tool: drag a box to select everything inside (`Shift` adds more), then delete it all | `Enter` / `Del` (`Esc` clears) |

On touch screens a round **Use** button activates the item you are holding.

## The box and its maps

Everything happens inside one closed box: a floor, two walls and a ceiling, all solid. Nothing can leave it and the camera stays on it. The World panel (`M`) picks the map and sets the physics:

- **Crossroads:** the flat starting map (below).
- **Hills:** rolling hills over a 160 m box, with a steep hump to jump a car off.
- **Cliffs:** a 10 m plateau, a ledge halfway down and a long drop.
- **Moon:** one-sixth gravity and a few craters.
- **Empty Box:** a flat floor and nothing else.

Terrain is plain shapes in one colour that follows the light or dark theme. Loading a map asks for a second click and clears the scene. Gravity runs from zero-g to 2 g and can point down, up, left or right; wind blows up to 25 m/s either way and pushes on anything with surface to catch it, and drifts smoke, flames and blood.

## Starting map

The map opens on Crossroads. On the first screen: a weapon rack (Glock, AK-47, Mossberg, katana, grenade, bat), sandbag cover, three dummies in plain, light and heavy armour under a lit VOIDBOX sign on two posts (all breakable), a glass pane and a cottage with someone home. Pan left for a watchtower with a lookout and a crewed Sherman; pan right for a sedan with its driver, lined up on a ramp with a barrel past it.

## What's in the box

**Dummies.** Thirteen-part articulated ragdolls (head, chest, abdomen, upper and lower arms, thighs, shins, feet) with joint limits and muscle motors. Conscious dummies balance and stand, get back up after being knocked down, flail when airborne, writhe in pain and reach for their worst bleeding wound with a free hand.

Each body part tracks tissue damage, fractures, wounds and burns. The dummy as a whole tracks blood volume, brain health, pain and consciousness:

- **Gunshots.** Entry and exit wounds, penetration through several bodies, chance of fractures, headshots. Chest hits can reach the heart (death in seconds) or a lung (blood loss and fading consciousness); bigger rounds hit something vital more often.
- **Visible damage.** Bruises land where the hit did and stay purple, deepening as they age. Bad breaks show bone, bleeding wounds trickle and soak, burns blister and char, and blasts leave soot.
- **Wounds built into the body.** Wounds change the shape of the part instead of being a picture stamped on it. A bullet punches a small hole where it goes in and tears a bigger, ragged one where it comes out; you see straight through the hole (the outline and face are cut away too), with a band of torn vinyl and red flesh around it and the bone showing where it runs (humerus, radius and ulna, femur, tibia and fibula, ribs, spine, pelvis). Rounds too light to break the bone leave it bridging the hole; heavy rounds blow a channel right through. Blades cut a wedge in from the edge, stabs a narrow slot, blasts bite chunks out of the sides and hard knocks split the vinyl. A part with more than half of it gone can no longer hold on and falls off.
- **Head shots.** A small round leaves a hole with the skull and brain showing in it. A powerful round through the head blows the brain out: a crater through the skull with the brain exposed, and bits of brain and skull thrown out with the blood. Anti-materiel rounds (.338 Lapua, .50 BMG) take the whole head apart and leave the neck stump on the shoulders, and a point-blank blast can blow the skull open.
- **Dismemberment.** A limb that comes off ends in a ragged, torn edge on both pieces, with the splintered bone sticking out past the flesh. Energy blades leave a clean, charred cut and frozen limbs snap off with a clean icy break. An arm torn off the chest leaves an open shoulder socket with the ball of the bone in it.
- **Hit sounds.** Rounds land with a wet thwack and squelch, head hits add a hollow knock and a skull crack, breaking bones crunch, limbs tear off with a rip and a splat, bodies thud when they land, punches slap, and armour answers with a ringing ping (plates) or a dull fabric thud (soft armour). Every sound is panned left or right by where it happens.
- **Dopey dummy model.** The dummies are goofy toy crash-test dummies, not people: a big bean of a head on a stubby neck with simple square eyes, a barrel chest, a bucket pelvis, sausage limbs with ball joints bolted at the shoulders, elbows, hips and knees, mitten hands and chunky clown boots. On top are soft toy-like shading, seams, a puppet jaw line, a screwed chest plate, rib bands, rubber lumbar bellows, a belt with a buckle, knee pads and crash-test markers. Blood on the body dries into uneven splatters with flung droplets.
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

Soft armour and helmets stop handgun rounds, buckshot and shrapnel; rifle plates stop rounds up to 7.62 mm. Armour-piercing rounds (5.7 mm, the SPAS-12's AP buckshot) push through lighter ratings, and .338 Lapua and .50 BMG go through everything. A stopped round leaves a strike mark, a bruise and some pain but no wound, and on its own it can't knock the wearer down or cause a fatal head injury. Armour does not wear out. It also soaks blasts: grenade, C4 and rocket fragments stop on armoured parts, and the heavy suit shrugs off blast knockouts entirely. Plates and helmets turn blades and arrows, and soft armour turns most of a slash.

**Toughness.** Light rounds rarely knock anyone down: a single pistol or SMG hit to the legs makes them flinch and limp, and bones break mostly to heavy rifle rounds. Pain, blood loss and accumulated leg damage still bring them down.

**Behaviours.** Right-click a dummy › Behaviour (or `N` over it) to switch between Idle, Wander (strolls between spots, turns at walls and drops), Flee danger (runs from explosions, gunfire, fire and armed fighters, and covers its head when cornered), Follow cursor and Fight. Fighters pick up the nearest gun or melee weapon, then go for the nearest dummy: guns are aimed and fired in bursts with a check that nothing solid is in the way, blades and clubs are swung, and the unarmed throw punches. Dummies walk with real steps and turn round by mirroring the whole body, injuries included. "Everyone" in the same menu sets it for all dummies.

**Medical kit.** Press an item against a dummy, or throw it at one, to use it where it lands: Bandage (slows the bleeding on that part to a trickle), Tourniquet (stops all bleeding in that arm or leg, and hurts), Splint (a broken limb can bear weight again), Blood Bag (puts 45% blood back over five seconds), Defibrillator (restarts a dead dummy if it still has enough blood and no fatal injury, otherwise a nasty shock; recharges in 2 s) and First Aid Kit (bandages and splints everything at once, three uses). Dressings, straps and splints show on the body and in the Inspect panel.

Broken legs mean no standing. Severe pain causes shock, and a damaged brain means coma. Right-click an unconscious dummy and pick Wake up to bring it round without treating its injuries. Right-click a dummy and pick Inspect to open its stats: vitals, a body map, injury counts and current conditions.

**Melee.** Combat knife, longsword, katana, machete, fire axe, spear, pitchfork, jousting lance, sledgehammer, flanged mace, thunder hammer, baseball bat, crowbar, chainsaw, chainsword, shuriken.

**Firearms.** Real guns, each firing its actual cartridge: bullet speed, energy, penetration and wound size come from a ballistics table, so a 9 mm and a .50 BMG behave very differently. Each one also sounds like its cartridge: the report is synthesized from the round's energy and speed, the barrel length, the action and any suppressor (supersonic crack, muzzle blast, low thump, the bolt cycling and the hall answering), panned to where the gun is on screen.
- Pistols and SMGs: Glock 17, .44 Magnum, Desert Eagle, Uzi, MP9, Kriss Vector, P90.
- Rifles: AK-47, M4A1-S (suppressed), AUG, AWP, Mosin-Nagant, M40, Barrett M82.
- Shotguns: SPAS-12 loaded with armour-piercing buckshot (a spread of tungsten pellets that go through soft armour and helmets; plates still stop them), Mossberg 590, AA-12, Saiga-12 loaded with Dragon's Breath (sets targets alight).
- Heavy: PKM, MG 42 (1800 rounds a minute on a reduced load, so it hits like a handgun and any body armour stops it), M2 Browning, minigun (spin-up).

**Other ranged weapons.** Crossbow and compound bow (hold to draw; arrows and bolts are barbed and stay lodged in what they hit), taser (makes the target convulse), harpoon gun (tethered; use again to reel in on its own, it drops the catch and reloads when it gets back, a third press cuts loose; the reel turns as the line runs), detonator flare gun (use again while the flare is out to blow it up), flamethrower.

**Explosives.** RPG-7 firing a PG-7V rocket, M320 grenade launcher (40 mm grenades arm after a few metres), frag grenade (shrapnel), flashbang (blinds the screen and stuns dummies that can see it), C4 (sticky, timed, with a keypad countdown), landmine, claymore (directional, tripped by anyone in front of its convex FRONT face), explosive barrel and fuel pump (chain reactions), Molotov.

**Sci-fi.** Energy sword, laser sword, twin laser staff, plasma grenade (sticky), singularity grenade (black hole), railgun, plasma rifle, plasma cutter (slices limbs), ray gun, plasma cannon (charged orb that zaps everything nearby), tesla gun (chain lightning), freeze ray (frozen dummies shatter), gravity gun.

**Medical.** The medical kit above, plus the Life syringe (heals and revives; syringes inject without leaving a wound), adrenaline and sedative.

**Thrusters and rockets.** A Thruster welds onto whatever it is placed or dropped on and `F` toggles a steady push along the way it points (rotate with `Q` `E` while placing). A Rocket Booster attaches the same way and burns hard for 3.5 s. A Firework Rocket launches along its stick and bursts in coloured sparks. Strap them to crates, cars or dummies.

**Gadgets.** Hanging lamp, thrusters and rockets, and two sentries: the Sentry Gun (single barrel, slow deliberate shots) and the Heavy Sentry (twin rotary guns plus a four-rocket pod). Both sweep with a red tracking laser, turn slowly and need a lock-on that builds slower against fast movers.

**Universal parts.** Vehicles and buildings are not special objects. They are ordinary parts joined together, and the arrangement is what makes something a car, a tank or a house. Every part keeps working on its own and in anything you build.

**Vehicle parts.** Frame rails, floor plates, body and sloped panels, doors, bumpers, canvas covers, windows and windshields, car, off-road and tank road wheels, drive sprockets and idlers, petrol, V8 and tank diesel engines, fuel tanks and jerry cans, car, bench and crew seats, head and tail lights, light, standard, heavy, sloped and composite armour plates, interior panels, 75 mm, 88 mm and 120 mm cannons and ammo racks. Placing a part joins it to what it touches: wheels go on sprung axles, cannons on a traversing mount, everything else is welded. A set of parts joined together is a machine. If it has an engine, a seated dummy can drive it. If it has wheels with a sprocket, it runs on tracks. If it has a cannon, a crewed seat can aim and fire it. Parts take damage separately: tyres go flat, glass shatters, fuel tanks leak and explode, ammo racks cook off, and shot-off plates fall away. Shells compare their penetration with each plate's thickness and slope, so armour behaves like the real thing: the Sherman's 63 mm sloped glacis, the Tiger's flat 100 mm front, the Leopard's composite.

**Vehicles.** Blueprints made only from those parts: sedan, pickup truck, six-wheel army truck with troops, a bare rolling chassis to build on, and the M4 Sherman, Tiger I and Leopard 2 tanks with their crews. Take one apart with the Delete tool or right-click › Detach part, then bolt on anything else.


**Props.** Crates (breakable, flammable), steel crate, plank, brick, concrete block, steel ball, tyre, table, chair, sofa, bed, hay bale, sandbags, park bench, street lamp, glass pane (shatters into sharp shards), ramp, fixed platform, wall, spike strip.

**Building parts.** Brick, rendered, concrete, stone, timber and clapboard walls (each plastered or panelled on its inside face), windows with curtains, shop windows, panel, glazed, steel and barn doors, floor slabs with boards, tiles, carpet or lino, foundations, tiled, slate and metal roof slopes with gutters, room back walls (wallpaper, kitchen, brick, planks), steel beams and columns, timber posts and beams, stairs, railings, a smoking chimney and lit sign boards. Parts snap onto whatever is under the cursor and weld themselves to the parts they touch. Back walls are background only: nothing collides with them, they hang off the structure they are welded to and crumble away when it is wrecked. The Weld tool (`8`) joins any two objects; click a weld marker to cut it. Welds snap under heavy load or a hard jolt, and parts crack and break into bricks, rubble, splinters, glass or bent steel, so buildings come apart piece by piece.

**Buildings.** Presets built from those same parts, and their catalog pictures are drawn from the same list: a brick cottage with a fireplace, attic and tiled roof; a two-storey townhouse with a staircase, kitchen, bedroom and balcony; a plank barn with a hayloft and tin roof; a concrete bunker with a firing slit and steel door; a gas station with a canopy, explosive pumps and a stocked mini mart; a timber watchtower; and a Town Street preset that lays out a whole street with locals.

## Project layout

```
index.html          page shell, UI markup and styles
js/core.js          world, materials, entities, contact handling, particles, sim step
js/ragdoll.js       dummy anatomy, balance controller, physiology and injuries
js/combat.js        bullets, beams, blades, impalement, explosions, fire
js/items.js         every spawnable item
js/timestop.js      time stop: freezes the world, holds fired rounds until it restarts
js/arsenal.js       newer weapons and the extra model detail
js/guns.js          firearm framework: calibres, ballistics, firing and drawing helpers
js/gunmodels.js     side-profile firearm models traced from reference photos
js/arsenal2.js      more weapons (bow, harpoon, taser, flamethrower)
js/arsenal3.js      side-profile models for the bows, launchers and explosives; M320, flashbang
js/turrets.js       sentry guns
js/armor.js         body armour: ratings, stopping rounds and blades, drawing, armoured dummies
js/town.js          furniture and street props
js/build.js         welds, breaking parts into debris, snap placement
js/components.js    universal part framework: joins, machines, driving, seats, cannon shells
js/vparts.js        vehicle parts: panels, wheels, engines, seats, armour, cannons
js/vehicles.js      vehicle blueprints (cars, trucks, tanks) made only from those parts
js/houses.js        building parts and the building presets made from them
js/world.js         the box, maps and terrain, gravity and wind, follow camera, undo
js/behave.js        dummy behaviours: walking, turning, wander, flee, follow, fight
js/medical.js       medical kit: bandage, tourniquet, splint, blood bag, defibrillator
js/thrusters.js     thrusters, rocket boosters and fireworks
js/marks.js         bruises, fractures, burns and other visible damage
js/anatomy.js       the dummy's shape, bones and model detail
js/cuts.js          wounds built into the body: holes, craters, gashes, torn ends, blown-out heads
js/render.js        camera and canvas rendering
js/ui.js            input, tools, catalog, inspector
js/audio.js         synthesized sound: per-cartridge gunshots, hits, stereo panning and a reverb hall
js/main.js          boot and main loop
js/vendor/          planck.js 1.4.3 (Box2D port, MIT)
tools/build.mjs     bundles everything into dist/voidbox.html
```

Physics runs at a fixed 120 Hz on [planck.js](https://github.com/piqnt/planck.js). Rebuild the single-file version after changing code:

```bash
node tools/build.mjs
```
