# Car graphics revision — work in progress

Base: 006925465cb79e106e8985d6243df2a41010e9dc. Initial PR: 6faf2167b35bbfa30374b168f783fd4b3ba7b496. Revised assets are in this commit; regenerate with `blender --background --python-exit-code 1 --python art/build_cars.py` followed by `node art/build-debris-hulls.mjs`.

## Visual comparison

`main`, `pr-initial`, and `revised` contain matched garage camera views for each car; run `node tools/car-graphics-views.mjs <revision|working> <output>`. These views substitute the requested revision's GLBs into the current application and keep the camera and lighting fixed. Impact captures use `node tools/impact-view.mjs <url> <output> 32`. Main uses its original application; initial PR uses its GLBs with the revised app and hulls, so its impact capture is not a complete historical simulation. Revised race screenshots show normal camera distance on both tracks. The impact comparison covers Kestrel only; equivalent individual damage, detached-door, full steering-clearance and race-distance views for all three cars remain unverified.

The revised tires have rounded shoulders and recessed spokes; body cross-sections, doors, roof and mirror housings have additional contours. The nose, rear fascia, windshield transition and side surfaces remain visibly blocky. The door-to-quarter transition and fender-lip overlap need further review from more angles; the requested artistic result is not yet established.

## Measurements

`mesh-counts.json` records source GLB vertex/triangle counts and the non-indexed vertex count used for deformable groups. Run `node tools/car-graphics-counts.mjs`. Kestrel: main 7,696 triangles and 13,200 deformable vertices, initial PR 11,032 and 16,296, revised 15,478 and 19,218.

Performance JSON files were collected on the same RTX 4090 / ANGLE Direct3D11 browser at 1000x700, using `node tools/car-graphics-measure.mjs <url> <output>`. Historical proxy serves the indicated GLBs through the same candidate app; these are not separate complete revision builds. 120 measured frames follow 30 warmup frames. Normal scenario and artificial repeated hits on all 43 cages are sequential. Browser requestAnimationFrame timings are refresh-limited; render CPU includes deformation, normal recalculation and render submission, not isolated GPU time. Results are single runs, not an estimate of a distribution across machines or sessions.

| 43-car scenario | Main median / P95 ms | Initial PR median / P95 ms | Revised median / P95 ms |
| --- | --- | --- | --- |
| Normal frame | 16.7 / 16.8 | 16.7 / 16.8 | 16.7 / 16.8 |
| Repeated-hit frame | 16.7 / 33.4 | 33.3 / 33.4 | 33.4 / 50.0 |
| Repeated-hit render CPU | 21.6 / 23.4 | 26.3 / 27.2 | 33.4 / 34.7 |

The repeated-hit case is deliberately severe, but the regression is material and remains unresolved. Lower-end hardware is untested. Do not interpret normal-case frame pacing as a GPU capacity measurement.

## Verification

- Build, `npm run verify`, `node tools/race-back-check.mjs`, `node tools/stress-check.mjs`, and `node tools/debris-check.mjs` passed. The full-field simulation is independent of model geometry.
- Full browser race check completed both circuits with no recorded errors; `browser-report.json` records the synthetic controls and frame sample. Banked-body check passed with all 43 cars, four wheels and 13 panel groups.
- Browser stress test initially failed its real tire-puncture fixture. Main passed, and using the main hull with the revised visual assets passed. Restoring the narrowed 25 mm hood edge in the source and regenerating the hull made the original test pass; `stress/inspection.json` records the cut, flat and bent rail.
- Kestrel impact captures show nose, hood and wheel separation and mesh dent. Door decal alignment under damage and detachment, detached hull alignment under deformation, full steering clearance and individual damage views of the other cars have not been verified.
- Local Codex review flagged the deformation performance regression. This remains a draft and is not ready to merge.
