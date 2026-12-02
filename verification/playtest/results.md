# December 1 controller playtest revision

Game revision 1a0e8c094f3ebd2ed8a876a8ac0f826b362cd80e. The original playtest revision was 69cf30c. The Windows launcher returned a working local garage. The generated production entry bundle has SHA-256 842383745B5F821C72ACD341A66CD63077764512AE8A5BDA5FFED4E608444D20.

| Check | Result |
| --- | --- |
| Supplied Bristol asset | The download, game asset and built asset had identical SHA-256 hashes. The measured centerline is 855.9 m. Vertical rays against the visible concrete hit at all 132 off-grid sample points across three lanes. Maximum absolute surface-height error was 4.4 mm. |
| Steering and look behind | Ten percent stick produces a 0.0187 steering command. It produced zero on the old mapping. Both trigger pressures registered. Holding and releasing button 11 or LB entered and exited rear view from the hood camera. The physical Xbox and XInput devices were enumerated on Windows. Revised driving feel and rumble have automated coverage only for the input and collision paths. |
| Car contacts | On the unchanged road-course straight, mirrored rear-quarter impacts raised peak rotation to 136–158 degrees across the three models in one second. Square impacts at the same 8 m/s closing speed produced about 0.2 degrees of rotation and a forward shove. In the banked test, peak lateral slip was about 19.6 m/s after contact versus 0.3 m/s without contact. |
| Visible damage | The 22 m/s frontal hit stripped hood and nose and moved the remaining rendered mesh by up to 0.94 m. The 38 m/s hit also released a front wheel. Light, heavy and severe captures use the same car and inspection camera. The legacy image is from the previous oval. The cars use track-plane dynamics and a yielding body cage. Full rollovers and fire are outside the model. |
| Race control | All six isolated wall fixtures stayed green. An injected recent incident, stopped car and closing driver triggered a yellow and a green restart. The test revealed the original negative cooldown timestamp suppressed early yellows. The cooldown now starts at the first actual caution. |
| Field and rules | Each of eight two-seed, two-policy, two-track trials classified 43 cars. The production input driver reached the results screen on both tracks. Repeating seed 19 reproduced every classification and crossing time. All 42 opponents passed the braking player in the stopped-traffic check, which also included a paced regroup. |
| Runtime | Chromium recorded zero browser errors. Ninety green-flag frames at 1280 × 760 on the RTX 4090 measured 16.7 ms median and 16.8 ms at the 95th percentile. |
| Remaining tradeoffs | The passing AI had two yellows on each Bristol seed, versus zero under the fixed-lane policy. All four road trials had one yellow each. The contact counter now samples sustained force events, so totals are not directly comparable with legacy start-only counters. Hardware feel still needs a driver's judgment. |

## Reproduce

Run the following at the game revision. Serve Vite development on port 4317 for the model inspection and serve the built output on 4321 for the browser test. The contact fixture compares matched road-course cases. Its banked cases use each revision's oval. The handling fixture uses the available straight and wall-relative clearance on each layout.

~~~powershell
npm ci
npm run build
node tools/verify.mjs output/field.json
node tools/contact-check.mjs output/contact.json
node tools/handling-check.mjs output/handling.json
node tools/browser-check.mjs http://127.0.0.1:4321 --finish
node tools/impact-view.mjs http://127.0.0.1:4317 output/heavy 22
node tools/impact-view.mjs http://127.0.0.1:4317 output/severe 38
~~~

For the historical road-contact comparison, set RACE_SOURCE to a folder containing race.js, circuits.js and softbody.js from 69cf30c under this repository (to resolve installed Node dependencies), then run contact-check.mjs. Clear RACE_SOURCE to measure the candidate. Inputs, per-case measurements, classifications and browser traces are alongside this report in the verification directory.
