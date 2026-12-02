# Crash ’n Burn

A local, single-player stock-car racing game for Windows. Pick one of three Blender-built cars, take the thirteenth grid spot, and race 42 computer drivers.

## Play

[Play Crash ’n Burn on GitHub Pages](https://angry-tacoz.github.io/crash-n-burn/).

The Bristol track model is adapted for race rendering, surface sampling and barriers. [Bristol-motorspeedway by Dakta.Grower.Nzl](https://sketchfab.com/3d-models/bristol-motorspeedway-13bfbf38facb4a37a2fdac3fb95df950) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Double-click **Play Crash n Burn.cmd**. Leave its server console open while playing. A second launch reopens the running garage in your browser. The launcher installs dependencies on first use if necessary. Node.js 24 LTS with npm and a WebGL 2 browser such as Edge or Chrome are required.

With the garage focused, press a button on the Xbox controller so the browser can detect it. Use the D-pad to choose a car and circuit, then press **A**. The game drives the pack during the rolling start. Take control at green.

| Action | Xbox controller | Keyboard |
| --- | --- | --- |
| Choose car / circuit | D-pad left-right / up-down | Left-right / up-down arrows |
| Start | A | Focus Start race, press Enter |
| Steer | Left stick | A/D or left/right arrows |
| Throttle / brake | RT / LT | W/S or up/down arrows |
| Cycle chase, high chase, hood | Y | C |
| Look behind | Hold right-stick click (RS) or LB | Hold B |
| Rejoin in a safe gap | X | R |
| Pause / resume | Menu | Esc or P |
| Open controls in garage | View | View controls button |
| Fullscreen | | F |

## Cars and circuits

| Car | Design reference | Handling |
| --- | --- | --- |
| #27 Harrow Kestrel R | American fastback muscle coupe, inspired by the Ford Mustang | Highest top speed |
| #64 Ardent Vector RS | Four-door sport sedan, inspired by the Toyota Camry stock car | Highest lateral grip |
| #81 Forge Hauler ST | Short-bed racing pickup, inspired by the Ford F-150 race truck | Strongest initial acceleration, heaviest chassis |

The cars, liveries and Kettle Ridge layout are original to the demo.

**Bristol Motor Speedway** uses the supplied textured stadium, concrete oval and twin pit roads. Six laps follow a measured 855.9 m centerline. The car height, banking and barriers are sampled from the model. The apron and pit approaches are driveable. [Bristol track facts](https://www.bristolmotorspeedway.com/media/media-guide.html)

“Bristol-motorspeedway” by Dakta.Grower.Nzl is credited under CC BY 4.0 in the supplied file. The game adjusts material rendering, hides timing helper meshes and derives a driving surface and collision boundaries. [Original model](https://sketchfab.com/3d-models/bristol-motorspeedway-13bfbf38facb4a37a2fdac3fb95df950) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

**Kettle Ridge** is a two-lap, 1.76 km road course. Long acceleration zones connect a downhill braking section, a carousel and a climb back to the timing line. The design draws on Road America’s mix of hills, straights and technical corners. [Road America track notes](https://www.roadamerica.com/sites/main/files/file-attachments/road_america_track_notes_2023_july_for_web.pdf)

The fictional short-feature rules use a double-file rolling start, full-course yellows for a recently crashed car obstructing approaching traffic before the final lap, a race back to the start/finish line, a five-second double-file regroup, green restarts, a white flag for the leader's last lap, and a checkered finish. Keep racing under yellow until your position is scored at the stripe. Auto-pace then takes over while the rest of the field crosses. A stopped player can use X to rejoin in a gap. Once the winner crosses, lapped cars finish on their next crossing. Classification uses completed distance and crossing order. [NASCAR double-file restart reference](https://www.nascar.com/news-media/2013/09/15/nascar-clarifies-restart-rules-to-drivers/)

## Simulation

Rapier resolves car and wall contacts at 60 Hz. Local closing speed and effective mass determine the load on the 30-node body cage. The shell dents first. Repeated overloads fatigue the mounts, and heavier hits permanently bend the frame and move the wheel hubs. Doors, clips, the hood, wheel assemblies and tire beads have separate breakaway thresholds. Bent axles change the car's tracking.

Each tire wears with distance and loses tread faster under braking load and sideways scrub. Low tread and pressure reduce braking and cornering grip. The tire readout shows the worst corner and its remaining tread, or CUT, LEAK, FLAT or OFF. Crossing sharp debris can puncture a tire and start a pressure loss. Wheels can kick loose parts across the track. Sliding tires leave a smoke trail.

Loose panels, wheels and tires stay solid after they settle. They remain on track under green and during the yellow-flag race back to the line. Cleanup removes the pieces when the scored field begins regrouping for the restart.

The simcade chassis works in the track plane. The sampled road surface supplies elevation, grade and banking. Steering, slip, longitudinal load transfer and combined tire grip affect handling. The tires keep a rear grip reserve for clean corner entry. At larger slip angles, a rear-quarter collision can still spin the car. The chassis model omits full suspension travel and rollovers.

Opponents look ahead for cornering and braking, measure gaps to traffic, and choose an adjacent passing lane when space allows. The garage, pause screen, race and finish screen support controller navigation. Engine audio is synthesized locally with Web Audio.

## Build and verify

```powershell
npm ci
npm run dev
npm run build
npm run preview
npm run verify
```

The simulation check runs complete fixed-lane and passing-driver fields, repeatability, stopped traffic, controlled impacts and malformed controller input. It writes per-driver measurements to `output/simulation.json`.

With a server running, exercise the browser flow on both tracks using the URL Vite printed.

```powershell
npx playwright install chromium
node tools/browser-check.mjs http://127.0.0.1:4317 --finish
```

The browser check supplies a synthetic standard-mapping gamepad and real keyboard events. It saves screenshots and measurements in `output/browser`. The accepted run and per-case evidence are in `verification/`.

## Blender assets

Open `art/field.blend` to inspect the three editable vehicles. The game loads the exports in `public/cars/`. To regenerate the library and exports from the procedural source, run the following from the repository root with Blender on PATH.

```powershell
blender --background --python-exit-code 1 --python art/build_cars.py
node art/build-debris-hulls.mjs
```
