# Structural damage verification

Earlier game revision `147a8f23a7abb5dc158ac33156cb6ba7682815ee` on the car graphics branch. The visual control is `13ce288dd0ac83656e04cba0a151d182bde269b6`. The performance control is the optimized pre-redesign revision `9d8a9ba71a41089f79a3964c8976130ed56bb7a9`. Both controls use their own simulation code. The visual pair shares the same meshes, lighting, input sequence and camera.

## Visual evidence

| Model | Paired video | Inspection frames | GLB triangles |
| --- | --- | --- | ---: |
| Kestrel R | [Video](kestrel.mp4) | [Frames](kestrel.jpg) | 7,950 |
| Vector RS | [Video](vector.mp4) | [Frames](vector.jpg) | 7,950 |
| Hauler ST | [Video](hauler.mp4) | [Frames](hauler.jpg) | 8,074 |

Each 16-second video shows the old car on the left and the revision on the right. The four continuous clips start at 0, 4, 8 and 12 seconds for front, rear, side and alternating front corners. Each clip starts with a fresh car. Six prescribed cage loads rise from 9 to 31 m/s. To isolate the stages, fasteners separately receive 84% of their strength at each hit. The sixth releases a panel into Rapier. The garage camera stays fixed while the debris moves. Each encoded frame advances four 60 Hz ticks. This is controlled playback, separate from the full-field race and wall-contact fixtures.

Inspection frames show hits one, five and six. The roof and window openings keep their shape after moderate hits. Heavy compression lifts the hood and rear deck, moves the arches and exposes the supports. Large bent surfaces keep their team color. Extreme hits can expose reinforcement through the fascia, remove all glazing together, or carry debris outside the fixed view. The simulation uses approximate convex debris hulls and retains the original driving footprint, including when an end is crushed.

## Checks and limits

- The 19th alternating hit erased the seeded rear dent on the control. The revised minimum over 24 hits was 0.6591 m from an initial 0.6606 m. See [four repeat sequences](permanent-damage.txt). Cell corrections use the previous valid shell and frame as a pair. The seeded 1,600-hit test checks beam clearance at rest and during rebound. Minimum signed corner determinants for frame, rest and moving shell were 0.1225, 0.1108 and 0.1121.
- [Local strain](structural-roles.json) compares the sum of squared edge lengths per triangle. Rigid translation changed no tested paint channels. A severe front hit changed the red channel by more than 0.001 on 81, 90 and 114 sampled vertices respectively. [Contact streaks](scuffs.json) follow the actual contact patches and can appear before any dent.
- [Wheel and side clearance](clearance.json) includes the supplemental two-sided door test in the evidence commit. Each car's positive-X front wheel was sampled at 13 steering angles from −0.54 to +0.54 rad with full and zero pressure after 0, 8, 18 and 30 m/s corner loads. No sampled intersections occurred at 0 or 8 m/s or with a deflated tire. The Hauler showed shallow contact at four angles at 18 m/s and one at 30 m/s. The minimum measured triangle distance to the pivot was 366.3 mm against a 373 mm tire envelope. This bounds overlap to under 7 mm, consistent with fender rubbing. The game does not simulate tire abrasion from this interference. This sampled check does not guarantee continuous clearance at every damaged wheel. The intact sweep covers all twelve wheels. Neither test treats the hub and suspension as bodywork.
- Door skins and the 72 support triangles on each tested side showed no intersections across 90 ticks at 9, 18 and 30 m/s on all models. [Hood triangles](engine-clearance.json) cleared the moving V8 block box under moderate, severe and repeated loads. This excludes smaller engine accessories. [Mounts](mounts.json) opened progressively and all 15 released poses matched Rapier within 0.1 mm and 0.00001 rad. Maximum distance from a hull input to a rendered vertex was 1.91 mm. This does not measure the empty space bridged by the convex envelope.
- [Local imported trial](imported-asset.json) followed 184 upper-body vertices during six 13 m/s side hits. Width stayed above 1.087 m from an initial 1.108 m. The hood then detached with a collider. Only measurements are included. This one compatible asset uses the shared mount layout.

## Paired 43-car measurements

**Run 1** compared 9d8a9ba with 147a8f2. **Run 2** independently measured 9d8a9ba and the fully tested revision `42a938888ab454af5f664240c840b13ce78b0f57`. The game source, art and public asset trees were identical across the two candidate revisions. The final documentation commit adds verification evidence only.

Windows, NVIDIA GeForce RTX 4090, ANGLE Direct3D 11, Chromium 159.0.8154.6, Node 24.13.1. The [Run 1 samples](performance.json) and [Run 2 samples](42a9388/performance.json) include each run's renderer and revision. Each road-course scenario uses seed 19, 25 warm-up renders and 180 measured frames at 1000 × 700. Times are median / P95 in milliseconds. CPU submission measurements include browser work and do not isolate GPU time.

### Run 1 · 147a8f2

| Scenario | Baseline frame | Revised frame | Baseline render CPU | Revised render CPU |
| --- | --- | --- | --- | --- |
| Green start | 16.7 / 33.3 | 16.7 / 33.3 | 4.4 / 21.0 | 5.7 / 21.5 |
| Two-lane pileup | 16.7 / 16.8 | 16.7 / 16.8 | 12.1 / 17.6 | 13.0 / 17.7 |
| 43 side hits per tick | 66.7 / 66.8 | 50.1 / 83.3 | 64.0 / 67.5 | 53.8 / 74.2 |

### Run 2 · 42a9388

| Scenario | Baseline frame | Revised frame | Baseline render CPU | Revised render CPU |
| --- | --- | --- | --- | --- |
| Green start | 16.7 / 33.4 | 16.7 / 33.3 | 4.4 / 21.5 | 5.2 / 20.4 |
| Two-lane pileup | 16.7 / 16.8 | 16.7 / 16.8 | 12.6 / 17.7 | 12.7 / 17.2 |
| 43 side hits per tick | 66.7 / 66.8 | 50.1 / 66.8 | 64.7 / 68.7 | 51.1 / 58.8 |

Each file contains six series of 180 samples. Each sample records frame interval, simulation time and render CPU time in that order. Sorting each column independently and taking the 90th and 171st values reproduces the benchmark's median and P95. The PR's latest table uses Run 2 only.

In both pairs the pileup damaged 16 baseline and 15 revised cars and shed four parts per run. Both extreme workloads improved the median frame interval from 66.7 to 50.1 ms. Revised P95 was worse than baseline in Run 1 and matched baseline in Run 2. The runs show variability and do not establish a consistent tail-latency improvement.

### Future development

- Measure contact at more steering angles after severe Hauler impacts and refine the fender response to shallow tire interference.
- Break glass independently by pane. The current threshold hides all glazing together.
- Evaluate the mismatch between the fixed driving footprint and shortened bodywork after extreme crush.
- Measure collision errors where convex detached-panel hulls bridge deep folds.
- Profile sustained damage on all 43 cars. Both extreme runs exceed the 16.7 ms budget for 60 fps.
- Repeat the paired benchmark on lower-end hardware. Only the RTX 4090 setup was tested here.

## Regression evidence and reproduction

The latest [build](42a9388/build.txt), [24 focused checks](42a9388/checks.json), [simulation](42a9388/simulation.json) and [browser races](42a9388/browser.json) are from 42a9388. Every focused check exited successfully. All eight simulation result arrays matched Run 1, and both browser races reached the results screen without page errors. The original reports remain below for comparison.

The earlier [simulation](simulation.json) repeated the 43-car oval classification and crossing times, rounded to milliseconds, using seed 19. The [browser report](browser.json) records results screens on both circuits with synthetic controller inputs and no page errors. The production build passed with Vite's large-chunk warning. [Focused checks](checks.json) records process exit codes. The supplemental side test was added after the game commit and is included in clearance.json. The three paired recordings were generated with the same game sources as the tested commit.

Use Node 24, Playwright Chromium and FFmpeg with libx264. Install dependencies with `npm ci` and `npx playwright install chromium`. Start `npm run dev -- --port 5175` in another shell. The following PowerShell commands assume the repository root and a clean checkout with the baseline commits available.

```powershell
New-Item -ItemType Directory -Force output | Out-Null
npm run build
npm run verify
node tools/browser-check.mjs http://127.0.0.1:5175 --finish
node tools/field-performance.mjs http://127.0.0.1:5175 output/performance.json
node tools/impact-film.mjs
Get-ChildItem tools/*-check.mjs | ForEach-Object {
  switch ($_.Name) {
    'browser-check.mjs' { return }
    'imported-asset-check.mjs' { return }
    'corner-check.mjs' { node $_.FullName output/corner.json }
    'banked-body-check.mjs' { node $_.FullName output/banked-body http://127.0.0.1:5175 }
    default { node $_.FullName }
  }
  if ($LASTEXITCODE) { throw $_.Name }
}
node tools/door-detach-view.mjs
```

If the separately licensed asset and matching hulls are available locally, also run `node tools/imported-asset-check.mjs <local-glb> <local-hull-json>`. Keep the resulting imported screenshots outside the repository history.
