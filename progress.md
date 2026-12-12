Original prompt: Set up Git and create a working, polished Three.js and Blender racing demo for a wired Xbox controller. Include soft-body physics and damage inspired by BeamNG and Wreckfest 2, a Road America-inspired road course, a Bristol-inspired banked oval, three fictional versions of real cars, a 43-car race with AI, and NASCAR-like rules. Ask about remaining decisions.

James selected simcade handling, Rapier rigid-body contacts with a custom soft-body layer, a muscle coupe / sport sedan / racing pickup lineup, and short feature races with rolling starts and incident cautions.

The starting repository had no files, commits or remote. Windows enumerated a connected Xbox Controller and XINPUT HID. Blender 5.2.3 is installed locally.

Built the editable Blender library and three GLBs, connected all 43 Rapier chassis and spring cages to the renderer, and implemented both short features, the garage, audio, controls and HUD. The initial fixed-lane and passing-driver simulation completed both venues.

Visual playtests exposed a mirrored hood logo, an obscured chase view during contact and an infield plane intersecting the low side of the banking. Corrected the UVs, chase-camera visibility and infield elevation. A stopped-car test initially passed only 27 of 42 opponents in 30 seconds. Added closing-speed braking and checked adjacent passing lanes. After retuning wall clearance, all 42 opponents passed the stopped driver in the same scenario.

The browser check drove both courses through the finish screen using synthetic analog input. The Windows controller was enumerated. Hands-on trigger, steering feel and vibration require a driver report. See verification for evidence and reproduction.

December 1. The Windows launcher now reopens the live garage when the server is already running. Verified the original duplicate-server failure, fixed repeat launches and exercised a fresh dependency installation with the normal port occupied. The production bundle hash, simulation classifications and browser test results were rechecked.

December 1, after the controller playtest. Integrated the supplied Bristol GLB with measured driving sections, timing stripe and pit walls. The three cars now apply tire forces at their axles, have independently spinning and steering wheels, dent under contact and shed identifiable components. Right-stick click holds rear view. Isolated impacts stayed green and an obstructed racing lane triggered a restart. Both browser races and all eight field trials completed. See verification/playtest/results.md for revision, limitations and evidence.

December 1, second controller playtest. Reproduced unassisted spins during coasting and trail braking. Rebalanced axle grip, checked clean entry and impact-induced rotation, replaced immediate caution regrouping with live race-back scoring, and added separate garage and track lighting with cast shadows. Both browser races, every AI field and the near/far stripe fixtures passed. See verification/turn-in/results.md for matched screenshots, measurements and reproduction.

December 1, pack and bodywork playtest. All 43 cars spawned with nine attached part groups and four wheels. Contact damage now uses the approaching speed at the collision point. The 3.5 m/s wall fixture increased peak mesh displacement from 5.9 to 16.0 cm with zero parts lost. The Bristol bank check sampled rendered vertices in four chassis orientations. All cleared the concrete after aligning the chassis to the local surface. Both browser races finished on a synthetic controller. Run tools/banked-body-check.mjs against the dev server to repeat the clearance comparison.

Added a rigid Blender chassis mesh to each race model. A matched 18 m/s rear impact tore off the tail and exposed the rear differential, axle and wheel mounts. The browser check found the chassis and four attached wheels on all 43 starting cars. See output/frame-after for the cutaway and impact capture.

December 1, structural damage and tire pass. Split tires from rims in the Blender exports. Added frame yield and local mount fatigue, per-corner wear and pressure, debris cuts, grip-aware AI pace, and tire smoke. The race HUD reports the limiting tire. Run tools/stress-check.mjs and tools/stress-view.mjs for the isolated and browser cases.

December 2, solid debris. Detached parts now use Rapier contacts against the road, walls, other debris, car bodies and tires. A 30 m/s banked hit and a 72 m/s road-course hit displaced a centered wheel without sampled chassis overlap. The hood remained visible through 25 seconds of green and the yellow race back. Regrouping removed both its rendered mesh and its physics body. See tools/debris-check.mjs and tools/race-back-check.mjs.

December 7. Rebuilt all three cars with 48-segment smooth tires, finer wheel arches and chamfered door skins; regenerated detached-panel hulls. Garage screenshots checked for each car. The full-field simulation, browser races on both tracks, stress and debris checks passed; compare race performance on target hardware before release.

December 7, PR revision in progress: added body, roof, mirror, wheel and door contours and regenerated assets and hulls. Matched comparisons and measurements are under verification/car-graphics-polish. A narrowed hood hull caused a browser puncture failure; restoring its original width fixed the original test. A 43-car repeated-damage case still regresses and fascia styling, steering clearance, decal detachment and full multi-car damage views remain open. Do not merge yet.

December 7 polygon budget revision: audited components, reduced wheel/tire and bar geometry, replaced redundant body sections and reshaped fascia. Kestrel/Vector/Hauler now export 7,932/7,932/8,054 triangles. Matched views, 24-vs-32 tire comparison and 43-car performance results are under verification/car-graphics-polish; stress, race, impact and banking checks passed. Full steering clearance and door-decal detachment evidence remain open.

December 7 deformation audit: the user reports the wedge collapse in both imported and PR cars. On baseline e1c89e9, the synthetic repeated-side-hit cage fixture narrows a 2.12 m row to 0.829 m after four 13 m/s hits and raises an upper node 1.38 m. See verification/deformation-baseline. No deformation fix or candidate comparison is complete.

December 7 deformation candidate checkpoint: paired synthetic cage views now reproduce the wedge at baseline and preserve cabin shape in the first candidate. Added regional travel, light-contact saturation and neighbor ordering checks; severe front and frame deformation remain. This is not the requested completed redesign: see verification/deformation-baseline/README.md for remaining structural, glass, asset-configuration, collision and performance work.

December 7 structural role checkpoint: tagged procedural glazing and selected mechanical meshes for frame-relative behavior and added a synthetic glass-failure cue. Checks cover translation and one component per car under nonuniform frame motion. Full browser races and simulation checks passed. This remains incomplete: see docs/vehicle-damage-roles.md and deformation baseline notes.
December 7 hood-fold checkpoint: roof, pillars, nets and roof decal now follow the frame with glass; hood has an analytic crease shared by render and detached hull point construction. Browser fixture found rendered/hull input points within 1 mm on all three cars. This is still incomplete; see deformation-baseline notes.
December 7 imported compatibility checkpoint: the separate locally supplied textured coupe loads under the current PR loader and its hood enters the debris scene; no restricted asset is included in the PR. Synthetic texture tests cover alpha and UV1. Mixed-material groups and general imported rigs remain unsupported.
December 7 real-contact checkpoint: added paired Rapier wall and isolated six-car pileup fixtures, plus a limited frame-relative engine clearance sample. All wall fixtures hit the wall and candidate severity checks passed; repeated pileup outputs were deterministic, but baseline/candidate contact totals differ and the cause is not isolated. Full 43-active-car pileup visuals, general penetration guarantees and other requested deformation work remain open.
December 7 pileup controls: disabling debris yields matching 13-contact results between revisions. Factorial controls attribute the 15-to-24 contact difference in the six-car fixture to cage-dependent deformation entering the debris path, not the static hull source alone. The broader gameplay and visual impact remain unverified.
December 11: implemented a rear deck fold driven by compression between the deck hinge and rear edge. Verified front and rear rendered and hull point agreement on three cars and added the historical paired six-car recordings.
December 11: added localized wheel arch flaring shared by the renderer and detached hulls. Precomputed arch weights and measured a 43-car synthetic hit workload. Corner screenshots show door-number clipping still needs correction.
December 11: door numbers now render directly on the deformed skin triangles. Inspected front and rear corner views and verified both sides and damaged door detachment on all three cars.

## Flush side panels
Replaced the recessed body strip and separate outer plates with removable sections of the same stamped side profile. The fenders share each seam vertex, including the sill and accent. Split quarter stripes at the rear seam. Rebuilt the editable library, three GLBs and detached hulls. Door-fit and door-detachment checks passed on all three vehicles. Matched garage captures in verification/car-graphics-polish/door-fit compare 26dc3a7 against the new geometry. GLB triangles changed from 7932/7932/8054 to 7904/7904/8026.

## Contact wear and side intrusion
PR #1 now has localized paint transfer before sheet metal yields. Fixed the 5 m/s door-through-tub defect seen in the same fixture using segmented frame-mounted supports and a moving intrusion boundary. The generated cars measure 7976/7976/8098 triangles. The controlled sliding test, direct hits, detachment, door fit, progressive mount, cage, structural roles, hood and tail hull, wall and pileup checks passed.

## Structural safeguards and field benchmark
Seeded repeated-angle testing reproduced negative signed cell determinants in frame, rest and animated nodes. Guard all trilinear cells and retest all three layers. Test optional per-vehicle stiffness and recheck the separate imported model locally. Full-field paired performance at 838da70 is recorded in verification/deformation-baseline. The maximum-load case regressed while race and pileup median frame times held steady.

## Frame cache and steering clearance checkpoint
Repeated full-field hits now measure 33.3 ms median against 33.4 ms baseline at b641c02. The following asset change opens the wheel wells and moves intersecting floor and rail geometry inboard. Run node tools/wheel-clearance-check.mjs to bound every steering and spin angle with an enclosing sphere. All 12 undamaged wheel assemblies had approximately 17 mm clearance to non-suspension geometry. This excludes the hub, brake and suspension assembly and does not test deformed cars. Build, door fit and hood/tail hull checks passed. The full race and review results at 4c50ace predate this checkpoint.

## Final structural checks

The alternating-corner fixture reproduced complete rear dent loss on hit 19 at 13ce288. The permanent solver now relaxes unstable cells against their own last accepted shell and frame together. Post-correction checks include the moving beam planes. Local triangle strain controls primer exposure independently of contact rubs. Wheel-well clearance follows the displaced mount, with a frame snapshot shared by the detached render and Rapier hull. See verification/structural-final for paired recordings, numerical checks, hardware, limitations and reproduction commands.
