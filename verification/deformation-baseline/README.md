# Damage baseline

Baseline PR head: e1c89e928cc3b177fe1e027fdb5c8175063ad0fd. `node tools/deformation-baseline.mjs` applies 1, 4 and 12 identical synthetic side impacts at the recorded contact, direction and speed, settling for 90 fixed steps after each. This isolates the cage and does not model Rapier contact cooldowns or panel loss. After four hits a 2.12 m cage row is 0.829 m wide and the upper center node has risen 1.38 m. The fixture demonstrates excessive cumulative displacement; it does not establish the impact sequence in the user's screenshot.

`before.png`, `after.png` and `impact.json` come from `node tools/impact-view.mjs http://127.0.0.1:5175 output/deformation-baseline 32`. They show a separate controlled wall impact, not the synthetic side fixture. The user's screenshot shows the imported local experiment, which is not part of this PR; its body is severely narrowed at 0% body health. The shared cage and renderer are common to both experiments.

No candidate implementation or comparative visual/performance evaluation is included yet. Cage inversion, internal penetration, glass, panel alignment and 43-car performance remain to be tested against explicitly chosen acceptance criteria.

## First candidate checkpoint (not a completed redesign)

The candidate adds regional travel relative to frame offsets, less vertical spread, and adjacent-node ordering constraints. Repeated low-speed contacts saturate at a shallow increment rather than accumulating indefinitely. `node tools/deformation-check.mjs` applies the predeclared cage guardrails. `candidate-first.json` records the same matrix as `cage-matrix.json`. The four-side-hit minimum width changed from 0.829 m to 1.78 m; minimum adjacent lateral gap changed from -0.14 m to 0.72 m. Severe frontal peak shell movement is 1.23 m and frame movement is 0.26 m. These values are cage metrics, not verified vehicle collision boundaries.

`paired/` contains matching turntable screenshots with identical current model assets, camera and lights; the baseline swaps only the cage module from 9d8a9ba. Regenerate with `node tools/deformation-visual.mjs baseline <directory>` and the same command with `candidate`. The short WebM files show a sequence of settled views, not continuous crash recordings. The side fixture still leaves the door and skin visibly stretched; the front remains coarse. The 32 m/s Rapier wall fixture detached the nose, hood and one wheel, while the stress fixture passed puncture, flat and frame bend. Matched impact imagery uses the earlier door geometry in the baseline, so it is not a strict geometry-only comparison.

`performance-candidate-first.json` is a single-run 43-car synthetic sample on an RTX 4090. It measured 16.7/16.8 ms normal frame median/P95 and 23.9/27.5 ms repeated-hit CPU render median/P95, compared to 24.3/26.9 ms for the earlier optimized car sample in `../car-graphics-polish/performance-optimized.json`. Door meshes changed between samples, and runs are not repeated or GPU-isolated; no performance equivalence is claimed.

Outstanding: independent sheet/structure controls and realistic buckling, mechanical rigid motion, glass behavior, frame-relative penetration checks, robust inversion/volume guarantees, panel/decal and detached-hull consistency under large deformations, imported-asset configuration, realistic multicar collisions, comprehensive repeated testing and continuous crash recordings. The regional travel limits are preliminary assumptions, not verified engineering limits. Low-speed impacts may still need a separate scuff representation. The branch remains a draft and this is not a release or acceptance result.

## Experimental structural roles

The next checkpoint tags procedural mechanical meshes and glazing separately; see docs/vehicle-damage-roles.md. `structural-roles-results.json` records synthetic browser checks across all three cars and `glass-extreme.png` shows a cage-only extreme impact. Both full browser races and the simulation, debris, stress and race-back checks passed after the role changes. `performance-roles.json` is one RTX 4090 run and does not establish GPU cost or lower-end performance. The role metadata, glass cue and mechanical anchors are preliminary; panel buckling, actual penetration constraints, imported textured asset compatibility, and realistic pileup visuals remain open.

## Cabin structure and hood fold checkpoint

Painted roof, pillars, window-net supports and windshield braces now use the `structure` role and follow frame offsets together with glazing. The roof number decal follows the same role. This avoids the visible separation observed when glass used frame offsets but the pillars followed the softer cage. Existing meshes without a role retain prior behavior. The shared five-panel/30-node cage remains unchanged for other surfaces.

The hood uses a broad triangular longitudinal crease driven by compression. `src/panel-deformation.js` is called for the rendered hood and its decal and for the input points of the detached Rapier convex hull. `node tools/hood-fold-check.mjs http://127.0.0.1:5175` checks no fold without compression, no fold at hood edges, a bounded positive center lift and the rendered-to-hull point match after a real `shedPanel` snapshot. `hood-fold-results.json` records maximum errors under 1 mm for all three cars; rounding in exported hull input accounts for part of that difference. Rapier still uses a convex hull, so its surface cannot follow a concave fold exactly. `hood-fold-front.png` and `hood-fold-side.png` are synthetic cage fixtures, not a full crash or a realism certification.

Build, structural-role and door detachment browser fixtures, cage guardrails, debris checks, a 32 m/s impact and the tire/stress fixture passed with these changes. Rear-quarter buckling, fender flaring, actual engine/cabin exclusion volumes, cell-volume constraints, progressive partial detachments, 43-car pileup measurements with the final candidate, full browser races after the fold, imported-asset compatibility and continuous crash recordings remain open. Do not merge on this checkpoint.

Review follow-up: hood fold strength now derives from relative displacement between the front and rear of the hood, so uniform vehicle translation produces no fold. The hood marking has four longitudinal segments to follow the central crease. `tools/hood-fold-check.mjs` verifies uniform-translation invariance, edge behavior and rendered-to-hull input agreement. Visual alignment of the marking during all damage and detachment cases remains unproven.

## Cell-orientation audit

After the first comparison, the matrix was expanded to calculate signed trilinear-cell Jacobians at all eight corners of every cell. This extends the predeclared non-inversion check; the 0.1 determinant threshold in the test is an additional numerical margin chosen after inspection, not a prospective acceptance criterion. `cage-jacobian-baseline.json` and `cage-jacobian-candidate.json` contain the results. Reproduce the pinned baseline with `node tools/deformation-baseline-source.mjs` followed by `node tools/deformation-cases.mjs output/baseline.json 9d8a9ba ../output/softbody-baseline.mjs`; omit the last argument to test the current source. Baseline repeated side/extreme-side minima were -0.369/-0.331; the candidate minima were 1.309/0.938. Units are cubic metres under this normalized cage parameterization. Positive determinants at corners do not prove that a trilinear cell cannot invert between corners, and the test does not cover every possible impact.

The full browser races and `npm run verify` passed after the relative-compression fold correction. `performance-fold.json` records one later synthetic RTX 4090 run: normal frame median/P95 16.7/16.8 ms, repeated-hit render CPU 21.8/26.1 ms. The earlier optimized-vehicle sample was 24.3/26.9 ms; these are unpaired single runs with different door geometry and no isolated GPU timing, so they do not establish a performance gain.

## Imported local asset compatibility

`node tools/imported-asset-check.mjs <local-kestrel.glb> <local-debris-panels.json>` substituted the separately prepared textured coupe and its own hull file into the PR server without including either asset here. The local fixture rendered the car, created 13 panel groups and four wheels, applied a synthetic front impact, transferred its hood to the debris scene and constructed a collider; `imported-compat-results.json` records the observations. It is not a full race or a visual acceptance test and its source model has approximate panel classification and fixed livery. No images or model data from that personal-use asset are included here. The current loader permits one texture per merged group and rejects groups mixing mapped and unmapped materials or multiple textures. Assets without damage-role metadata retain legacy deformation; custom regional dimensions and a range of external assets remain untested.

## Initial Rapier contact matrix

The baseline source is extracted from pinned `9d8a9ba` by `node tools/deformation-base-race-source.mjs`. `node tools/deformation-race-matrix.mjs output/deformation-base/src <output> 9d8a9ba` and the same command with `src` and `d0ec598` exercise identical wall-contact inputs. Raw results are in `race-matrix-baseline.json` and `race-matrix-candidate.json`. Other cars' colliders are disabled for these isolated contacts. All nine cases made wall contact, and the candidate retained progressively greater front damage across low/moderate/severe hits. The severe case lost three parts in each run. `node tools/deformation-race-check.mjs` adds regression assertions; these numerical checks were chosen after inspecting the first runs and are not independent evidence of crash realism.

`node tools/deformation-pileup.mjs <source-dir> <output> <revision>` runs six active cars against one another while 37 other collider shapes are disabled. Raw `pileup-baseline.json` and `pileup-candidate.json` show all six cars damaged and at least two parts shed. The contact totals differ (15 baseline, 24 candidate), while damage differs for some trailing cars. The effect of revised detached shapes and resulting secondary contacts has not been isolated, so this is not evidence that collision dynamics are equivalent. It is not a 43-active-car pileup or a visual test.

`engine-clearance.json` samples the rendered Kestrel hood vertices against a translated axis-aligned engine block in moderate, severe and repeated synthetic front impacts; none landed inside in those cases and the engine shifted in the severe case. `node tools/engine-clearance-check.mjs` repeats it. This samples only vertices, only one vehicle and one internal block, and does not implement a general exclusion constraint or prove that surfaces cannot cross the block between vertices.
The six-car pileup was repeated once per revision; each repeat produced identical recorded output to its first run. This does not remove the observed baseline/candidate difference in contact count.

### Follow-up controls for the pileup difference

With `no-debris` as the fourth argument to `tools/deformation-pileup.mjs`, both baseline and candidate produced 13 contacts and matching recorded per-car damage in this fixture. This mode deliberately removes detached debris and is a diagnostic, not normal gameplay. Two mixed-source controls were prepared using `tools/prepare-pileup-controls.mjs`: candidate cage plus baseline detached-part construction/hull data produced 24 contacts, while baseline cage plus candidate detached-part construction/hull data produced 15. These controlled observations point to the different cage deformation snapshots entering the detached-hull path as the cause in this fixture, rather than the generated hull data or hood-fold code alone. The exact contact geometry and broader gameplay impact are still unverified. The control JSON files record the inputs and results; rerun the baseline extraction before preparing controls.

## Rear deck and recorded pileup

The rear deck now lifts between its rear edge and hinge under relative longitudinal compression. The lift fades below deck height. The renderer and detached tail hull use the same function. Reproduce with node tools/hood-fold-check.mjs and node tools/deformation-visual.mjs candidate output/rear-fold. The front and rear fixture measured a maximum 0.78 mm difference between exported hull inputs and their nearest rendered vertices on all three cars. The rear-deck-fold.png image shows a synthetic 24 m/s rear impact on the Kestrel.

The pileup-video directory contains recordings and step-82 frames from the earlier six-car comparison at candidate abead3d. The same chase-camera offsets, initial car positions, inputs, and current GLBs were used. The baseline server used the source and hull data from 9d8a9ba. Both runs show the player's tail and the following car's nose separating. Subsequent debris motion differs. The recordings predate the rear deck change and cannot establish its pileup behavior.

## Fender arch deformation

The upper wheel arch can roll outward when a corner closes laterally or longitudinally. The load comes from relative cage motion and fades away from the wheel arch. Rendered vertices use precomputed arch weights. The detachable hull uses the same field from its release snapshot.

Run node tools/hood-fold-check.mjs for front and rear corner locality, rigid-translation invariance, and deformed hood and tail hull agreement. The two corner screenshots are settled Kestrel cage fixtures. They expose a remaining door-number clipping defect under a strong oblique dent. The production build, door detachment, cage, wall-contact, six-car pileup, stress, and debris checks passed. The 43-car synthetic performance sample reported 22.4/23.5 ms repeated-hit render CPU median/P95 on an RTX 4090. This single run does not characterize physical pileups or other hardware.

## Door numbers on deformed skins

The door decal renders the authored outer skin triangles through the same position attribute as the painted door. Its UVs use an isolated crop of the livery atlas, so the design follows the deformed panel and stays with it after detachment. Legacy assets without the named procedural skin retain the previous decal path. The matching corner views show both doors retain readable numbers in the cases that previously clipped the decal. The door-detachment fixture checks both sides on all three cars and confirms the damaged left door carries its livery into the debris scene.

## Loosened mounts

Repeated subthreshold loads now tip the hood, bumper covers and doors around their mounts before separation. The panel and released rigid body share the same transform. Wheel fatigue, collision thresholds and impulses stay in the chassis frame. The mount check exercises 15 combinations on a pitched and rolled chassis. Its pictures isolate fastener movement using equal artificial loads, with no cage deformation. Full wall and pileup fixtures exercise the normal contact path separately.

## Cosmetic contact before panel yield

Run node tools/paint-scuff-check.mjs against the local Vite server on port 5175. The fixture places two Rapier cars 2.066 m apart on the road course, with a stationary player and eight physics steps. Other cars have disabled colliders. The garage camera shows the player's resulting positions, marks and livery. The 0.2 m/s touch leaves no mark, the 0.55 m/s contact with 6 m/s sliding leaves two streaks, the 1.25 m/s direct contact leaves one, and only the 5 m/s hit dents the door. All three models passed. See scuffs/results.json and the matching pictures. The earlier 5 m/s Kestrel image shows the tub and bars that protruded before the frame-relative side constraint.

Marks use existing painted triangles and a shared streak texture, with up to six distinct contact locations per car. Nearby events within 36 cm share the existing mark. They add transparent draws only after contact. The generated paint and accent regions are eligible. Arbitrary textured materials without those roles do not receive this effect. The door detachment fixture checks the patch still shares the released door position buffer. A scuff has no effect on handling, structural fatigue, impact counts or separation.

## Cell volume under repeated corner impacts

Run node tools/cage-volume-check.mjs. The fixed seed generates 100 cars with 16 angled hits each, then samples every corner of every cell through 20 solver steps per impact. At b7ca2df the minimum signed corner determinants were -0.194 in the frame, -1.547 in the permanent shell and -1.791 during movement. The revised minima are 0.1100, 0.1105 and 0.1100 respectively. These are game-unit volume measures. The runtime checks all 64 edge combinations in each cell, including combinations that do not correspond to a corner. The test independently samples the eight corners. Local relaxation uses the prior frame, the current frame and the permanent shell as successive references. Eight unsuccessful passes fall back to the validated underlying layer. This guards the lattice and cannot guarantee every triangle in a folded panel stays clear of every mechanical part.

## Full-field performance at 838da70

Run `node tools/field-performance.mjs http://127.0.0.1:5175 verification/deformation-baseline/field-performance.json`. The tool loads the optimized baseline 9d8a9ba and the current checkout with their respective source, hulls and GLBs. Use a clean checkout and start Vite first. The JSON includes 180 raw samples per scenario in milliseconds ordered by frame interval, simulation and render CPU time. These are single Chromium runs on an RTX 4090, 1000 × 700, after 25 warm-up renders. They do not isolate GPU time.

| 43-car road course | Baseline frame median / P95 | Candidate frame median / P95 | Baseline render CPU median / P95 | Candidate render CPU median / P95 |
| --- | --- | --- | --- | --- |
| Green start | 16.7 / 16.8 | 16.7 / 16.8 | 3.8 / 11.4 | 4.1 / 10.9 |
| Two-lane pileup | 16.7 / 16.8 | 16.7 / 16.8 | 6.4 / 9.6 | 7.3 / 9.6 |
| All cars struck every tick | 33.4 / 50.1 | 49.9 / 50.1 | 35.1 / 36.4 | 40.7 / 41.8 |

The pileup places two stopped cars ahead of 41 approaching at 20 m/s. Both runs shed four parts. Sixteen baseline cars and twenty candidate cars took damage. The last scenario adds a 14 m/s side hit to every vehicle on every tick. It shows a material frame-time regression under continuous full-field deformation. Typical and pileup frame timings did not show this regression in these samples. Further profiling and lower-end hardware measurements remain open.

## Frame update follow-up

The same benchmark at b641c02 is in field-cache.json. Repeated hits had invalidated the frame 106 times in 110 ticks even though it moved only 17 times. The new revision only increments when constrained coordinates change. The new 43-car extreme median/P95 frame interval was 33.3/33.5 ms against 33.4/50.1 ms for the paired baseline. Median/P95 render CPU time was 26.4/38.1 ms against 35.1/36.0 ms. Normal racing and pileups both retained 16.7/16.8 ms frame intervals. These single runs include scheduling variability and the CPU P95 remains higher in the extreme case.
