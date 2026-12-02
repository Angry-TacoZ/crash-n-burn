# Structural damage and tire verification

Game revision 27ccfe8. The saved baseline field at ../turn-in/field.json is from ac49c23. Both runs use a 60 Hz step, 43 cars, seeds 19 and 41, both circuits, and fixed-lane and passing AI. All eight fields finished within the existing 330-second limit at both revisions. Passing-field completion times rose in all four comparisons. The road-course seed 19 passing field took 249.7 seconds versus 241.5 seconds at baseline. The comparison includes all intervening game changes.

One intermediate run with the new damage model left a car with three flats circulating too slowly to finish by the limit. AI now accounts for grip on its weaker axle when selecting corner speed and braking distance. The final field check also repeated a field and matched the classification and crossing times.

The controlled skid in smoke.png and no-smoke.png uses the same race frame and camera. The browser fixture also drove across a staged loose hood with a forced puncture draw and observed CUT and then FLAT in the HUD. The separate stress check pins both outcomes of the random draw and checks rubber, overhead debris and a clear near miss. The 32 m/s wall fixture displaced rendered frame vertices by up to 0.182 m. Measurements are simcade tuning results.

Reproduce from the game revision with the local dev server on port 4317:

~~~powershell
node tools/verify.mjs output/field.json
node tools/stress-check.mjs
node tools/handling-check.mjs output/handling.json
node tools/stress-view.mjs output/stress-view
~~~

The production browser check used a synthetic Xbox mapping on both circuits. It recorded no browser errors. A physical controller was not exercised during this pass.
