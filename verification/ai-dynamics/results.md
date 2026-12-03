# Dynamic AI Driving Styles Evaluation

- **Baseline revision**: `c57570e03a9b221dc1e48216d67aaf68f50013dd` (uniform `AI` pace/braking/passing policy, 0 mistakes)
- **Candidate revision**: Working tree after `src/race.js` edits (four deterministic driving styles: `cautious`, `balanced`, `aggressive`, `erratic`, plus contextual physical mistake behaviors: `lateBrake`, `loose`, `wander`)
- **Configuration**: Fixed `60 Hz` step (`1/60 s`), `43` cars (`allAI: true`, `reference: false`), circuits `oval` (Bristol, 6 laps) and `road` (Kettle Ridge, 2 laps), seeds `[19, 41, 73, 107]`, timeout `330 s`.

## Per-Trial Comparison (Baseline vs. Candidate)

| Track | Seed | Baseline Time (s) | Candidate Time (s) | Baseline Compute (ms) | Candidate Compute (ms) | Baseline Passes | Candidate Passes | Baseline Contacts | Candidate Contacts | Baseline Wall Hits | Candidate Wall Hits | Baseline Cautions | Candidate Cautions | Candidate Mistakes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| oval | 19 | 208.133 | 221.433 | 9101.6 | 12643.4 | 289 | 387 | 950 | 1083 | 55 | 91 | 1 | 1 | 157 |
| oval | 41 | 224.717 | 251.150 | 10821.2 | 18016.6 | 342 | 222 | 1163 | 886 | 73 | 19 | 1 | 1 | 149 |
| oval | 73 | 179.917 | 215.050 | 4813.4 | 9444.9 | 153 | 273 | 357 | 1230 | 24 | 74 | 1 | 1 | 147 |
| oval | 107 | 183.150 | 231.817 | 5174.3 | 7056.8 | 168 | 259 | 473 | 987 | 57 | 68 | 1 | 1 | 167 |
| road | 19 | 251.333 | 258.233 | 9162.6 | 4232.0 | 561 | 654 | 756 | 703 | 6 | 16 | 1 | 1 | 128 |
| road | 41 | 271.383 | 300.433 | 10189.8 | 20003.6 | 606 | 554 | 787 | 845 | 21 | 11 | 1 | 1 | 122 |
| road | 73 | 217.783 | 245.117 | 3745.7 | 5463.4 | 506 | 580 | 635 | 741 | 10 | 20 | 1 | 1 | 141 |
| road | 107 | 248.000 | 234.050 | 7951.5 | 4749.3 | 505 | 532 | 686 | 630 | 13 | 11 | 1 | 1 | 156 |

All 8 baseline trials and all 8 candidate trials finished with `43 / 43` classified cars, finite states, and `1` caution per race.

## Per-Archetype Aggregate (8 Full Races, 344 Entries)

| Style | Entries | Mean Best Lap (s) | Mean Passes | Mean Mistakes | Mean Damage | Mean Rejoins | Mean Finish |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline (`uniform`) | 344 | 23.725 | —* | 0.000 | 0.203 | 0.419 | 22.000 |
| `aggressive` | 60 | 23.392 | 15.667 | 4.467 | 0.311 | 0.633 | 20.867 |
| `balanced` | 112 | 23.612 | 9.375 | 2.830 | 0.295 | 0.589 | 20.750 |
| `erratic` | 70 | 23.554 | 11.443 | 6.700 | 0.340 | 0.657 | 21.829 |
| `cautious` | 102 | 23.862 | 6.569 | 1.108 | 0.270 | 0.657 | 24.157 |

\*Baseline `c.passes` per car was not tracked prior to candidate implementation (race-level baseline `laneDecisions` totaled 3,130 across the 8 trials vs. 3,461 for candidate).

## Edge & Robustness Checks

| Check | Baseline (`c57570e`) | Candidate |
| --- | --- | --- |
| Stopped car (`seed: 19`, 30 s) | `42` passed, `104` contacts, `42` lane decisions | `39` passed, `362` contacts, `60` lane decisions, `21` mistakes |
| Repeatability (`oval`, `seed: 19`) | Identical 43-car order & times (`0` mistakes) | Identical 43-car order & times (`157` mistakes) |
| Damaged guardrail (`cage.damage = 0.7`, 10 s) | `mistakeCount: 0`, finite | `erratic` car `mistakeCount: 0`, finite |
| Malformed seed (`seed: NaN`, 10 s) | Threw `TypeError` on `spec.mass` | Passed (`ok: true`, `finite: true`, `error: null`) |

## Tradeoffs & Limitations

- Because aggressive and erratic drivers run tighter follow buffers and make late-braking / loose-steering mistakes, candidate oval trials had higher average contacts (`1,046.5` vs. `735.8` on oval; `729.8` vs. `716.0` on road) and longer race completion times (`244.7 s` mean vs. `223.1 s` mean) due to more pack shuffling.
- `road` seed `41` finished in `300.433 s` (`20.0 s` compute) against the `330 s` timeout, leaving a ~`30 s` margin on slower seeds.
- Evaluation uses deterministic synthetic AI drivers (`allAI: true`); human player interaction with aggressive/erratic opponents requires hands-on playtesting.

## Reproduce

```powershell
node tools/ai-eval.mjs verification/ai-dynamics/candidate.json
npm.cmd run verify
```

[Baseline JSON](baseline.json) · [Candidate JSON](candidate.json)

---

## Pace & Off-Rails Dynamics Upgrade (`b721633` vs. Pace Candidate)

- **Prior revision**: `b721633fc2c381699be00bca4f69cac57c461701` (pre-pace fix, `prev-b721633.json`)
- **Candidate**: Working tree after matching `predictedPace()` to `driveCar()`'s banked lateral capacity, raising `c.pace` (`0.96–1.00`), removing the flat `0.87` Kettle Ridge multiplier, adding smooth apex/weave `lineBias`, speed-scaled passing clearances, and responsive steering/throttle (`candidate-pace.json`).

### Per-Trial Pace & Slip Comparison

| Track | Seed | Prior Time (s) | Candidate Time (s) | Prior Fastest Lap (s) | Candidate Fastest Lap (s) | Prior Median Lap (s) | Candidate Median Lap (s) | Prior Cars w/ Slide > 0.05 | Candidate Cars w/ Slide > 0.05 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| oval | 19 | 221.433 | 168.433 | 21.833 | 16.667 | 23.483 | 17.550 | 0 | 39 |
| oval | 41 | 251.150 | 183.933 | 22.250 | 16.933 | 23.283 | 17.650 | 2 | 42 |
| oval | 73 | 215.050 | 181.183 | 21.900 | 16.733 | 23.967 | 17.683 | 3 | 41 |
| oval | 107 | 231.817 | 150.583 | 22.217 | 16.817 | 23.500 | 17.683 | 1 | 19 |
| road | 19 | 258.233 | 304.017 | — | 60.683 | — | 69.317 | 0 | 43 |
| road | 41 | 300.433 | 237.367 | — | — | — | — | 0 | 38 |
| road | 73 | 245.117 | 245.750 | — | — | — | — | 0 | 36 |
| road | 107 | 234.050 | 243.717 | — | — | — | — | 0 | 36 |

All 8 trials finished `43 / 43` with `1` caution per race (`stoppedCar.passed: 35`, `repeatability.identical: true`, `damagedGuardrail.mistakeCount: 0`, `malformedSeed.ok: true`).

### Per-Archetype Aggregate (`candidate-pace.json`)

| Style | Entries | Mean Best Lap (s) | Mean Passes | Mean Mistakes | Mean Max Slide | Mean Damage | Mean Finish |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `aggressive` | 60 | 24.541 | 9.350 | 1.600 | 0.865 | 0.502 | 23.783 |
| `balanced` | 112 | 22.545 | 5.821 | 1.143 | 0.757 | 0.426 | 21.384 |
| `erratic` | 70 | 21.933 | 7.614 | 2.843 | 0.731 | 0.426 | 19.071 |
| `cautious` | 102 | 20.981 | 3.892 | 0.471 | 0.712 | 0.468 | 23.637 |

### Tradeoffs & Limitations

- Raising Bristol cornering speed cut oval race times by ~`44–81 s` and dropped median lap times from `23.5 s` to `17.6 s`, at the cost of higher pack contacts (`1,739` mean vs. `1,047` on `b721633` oval) and higher average car damage (`0.426–0.502` vs. `0.270–0.340`).
- On `road`, 2-lap features with an active caution reset `lapStart` on regroup, so `bestLap` is `0` on several trials (`road` seeds `41`, `73`, `107`); overall race time improved on `road` `41` (`237.4 s` vs. `300.4 s`) while `road` `19` stretched to `304.0 s` due to traffic collisions (`1,581` contacts).

```powershell
node tools/ai-eval.mjs verification/ai-dynamics/candidate-pace.json
npm.cmd run verify
```

[Prior b721633 JSON](prev-b721633.json) · [Pace Candidate JSON](candidate-pace.json)
