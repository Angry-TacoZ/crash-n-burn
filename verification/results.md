# November 30, 2026 verification

The tested game revision is `ae14093408b206d08f982e256c62841e4babfe06`. The acceptance criteria were recorded in `4f20910` before implementation. The fixed-lane reference and passing-lane candidate use the same game revision, physics, circuits, grid, vehicle parameters and 60 Hz step. Set `reference: true` in the Race constructor to reproduce the reference policy.

| Requirement | Observation |
| --- | --- |
| 43-car race | All 43 classified in each of eight full-field trials across the two policies, two seeds and two circuits. Repeating the candidate oval with seed 19 reproduced all 43 positions and crossing times. |
| Mixed-class field | Blender reopened the saved library with 148 coupe, 144 sedan and 156 pickup objects. The garage loaded all three exported models. The browser races started with 42 opponents. |
| Driver and race flow | The production build accepted synthetic analog RT/LT and steering, two garage selections, camera changes, pause/resume, rejoin and restart. The synthetic driver crossed the checkered line and returned to the garage on both circuits. |
| Damage | A 1.2 m/s lateral fixture registered wall contact and zero dent. A 24 m/s fixture produced 0.91 m maximum cage-axis displacement, 25% damage and a caution. The impacted side retained more than 16 times the opposite side's horizontal displacement. A separate keyboard-driven browser collision measured 0.35 m persistent displacement on the rendered body mesh. |
| Racing surface | Screen captures show the pack in a 22.8° banked oval turn and on a 4.9% descending road-course section. |
| Physical Xbox device | Windows listed an Xbox Controller and XINPUT HID. XInputGetState returned a live state packet from slot 0. Physical button presses, steering feel and vibration await a hands-on report. |
| Frame pacing | 90 sampled green-flag animation frames at 1280 × 760 on this PC's RTX 4090 had a 16.7 ms median and 16.8 ms 95th percentile. This is a short headless Chromium sample. |
| Build and console | Vite built successfully. The main JavaScript bundle includes Rapier's WASM and is 1.85 MB gzipped, above Vite's default warning threshold. Playwright recorded zero page or console errors on the built game. |

## Traffic comparison

The candidate used 333 contacts with normal impulse above the reporting threshold across four full races, versus 696 for the fixed-lane reference. Above-threshold wall contacts totaled 18 versus 38. The seed-41 oval had 25 candidate contacts and one caution versus 22 reference contacts and no cautions. The road course produced more contact than the oval in both policies. Actual human driving can change these outcomes.

In the stopped-traffic fixture, 27 of 42 opponents had passed the braking player after 30 seconds in the first implementation. The revised driver used closing speed for braking and checked a third or fourth lane when clear. In the final run all 42 had passed by 30 seconds, including automatic paced regrouping during cautions.

## Reproduce

Run `npm ci`, `npm run build` and `npm run verify`. Serve the build with `npm run preview -- --port 4321`, then run `node tools/browser-check.mjs http://127.0.0.1:4321 --finish`. Browser runs combine live frame callbacks with a deterministic time-step hook, so the exact traffic encountered by the synthetic driver can vary. The Node field trials are deterministic.

The production entry bundle SHA-256 was `2320376c6a56072c3ef52615609647ef5e6ee3b36ad4867f742009f3b99febb9`. The raw reports contain every synthetic entrant's start-to-finish progress, results, failures or contacts, and timed inputs or checkpoints for the browser scenarios. The two PNGs were captured from the built game using synthetic controller inputs.

## December 1 launcher retest

The first repeat launch failed because Vite found the project's existing server. The revised Windows launcher read Vite's recorded port and verified the garage page before reopening it. In a fresh local copy with no dependencies, the batch file installed packages and started on port 4318 while 4317 was occupied. A second invocation resolved the same port and exited successfully. Browser auto-opening was disabled for this automated check. Chromium then loaded that garage and started a 43-car Ironvale race.

Running the launcher with ordinary browser opening enabled then opened the original garage at port 4317. The foreground Chrome window title was “Crash ’n Burn · Race garage - Google Chrome.”

The rebuilt game bundle matched the SHA-256 above. The complete simulation suite and both production-browser finishes passed again. Windows still listed the Xbox Controller and XINPUT HID. A fresh Chromium page with the native Gamepad API reported zero exposed pads before physical interaction. Driver confirmation is pending.

[Simulation trials](simulation.json) · [Browser run](browser.json) · [Banked oval](oval-race.png) · [Road course](road-race.png)
