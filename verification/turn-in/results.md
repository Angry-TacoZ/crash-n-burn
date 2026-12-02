# Corner entry, race-back cautions and lighting

Baseline 65fe29b. Candidate ac49c23. The skidpad exercises the normal Rapier chassis and tire forces on a uniform surface without wall or traffic impulses. Hold the mapped stick and trigger inputs for 2.5 seconds, then unwind for one second. The acceptance limits are under 10° peak body sideslip, under 1° residual slip, and over 10° heading change during the first second. Repeat on the unchanged road-course contact fixture to verify a rear-quarter impact can still produce over 75° of rotation.

All 18 combinations passed. On all three cars the baseline spun during the 65 mph coasting entry, 75 mph trail-brake entry and 95 mph banked braking entry. The candidate peaked below 5.3° of sideslip across the entire matrix. Mirrored rear-quarter impacts still produced 99–117° of rotation in one second. Sideslip and total rotation measure different things.

On Bristol, staged incidents 8 m before and after the stripe took 12.02 and 34.67 seconds respectively to score the whole field. Independently observed physical crossings matched the restart order, including a car one lap down. A separate blocked-lane test produced green, yellow, regroup and green. In a staged browser check, the HUD instructed the driver to race back, acknowledged a keyboard rejoin, and switched to auto-pace after the player's crossing. A player who stays parked can hold up regrouping and can request a safe rejoin.

Lighting captures use the same 1000 × 640 viewport, car, camera and rolling-grid time per venue. Compare the wing highlights and cast shadows at Bristol, the tree and pack shadows on Kettle Ridge, and the window edge and floor in the garage. The production run recorded 16.7 ms median and 16.8 ms 95th percentile over 90 green-flag frames on the RTX 4090. A synthetic standard controller completed both venues. All eight AI trials classified 43 cars. In the existing 30-second stopped-traffic test 32 opponents had passed, versus 42 at baseline. The regroup timing changed too, so that comparison measures the combined game changes.

Run the following from the candidate checkout. For the skidpad baseline, run the same corner-check script with the baseline src directory checked out and append --baseline after the output path. Historical full-field results are in ../field-after.json.

~~~powershell
node tools/corner-check.mjs output/corners.json
node tools/contact-check.mjs output/contact.json
node tools/race-back-check.mjs output/race-back.json
npm run verify
npm run build
node tools/browser-check.mjs http://127.0.0.1:4321 --finish
~~~
