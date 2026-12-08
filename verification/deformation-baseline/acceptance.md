# Deformation comparison protocol

Baseline revision `9d8a9ba71a41089f79a3964c8976130ed56bb7a9`; `cage-matrix.json` was generated before candidate changes using `node tools/deformation-cases.mjs verification/deformation-baseline/cage-matrix.json 9d8a9ba71a41089f79a3964c8976130ed56bb7a9`. Values are deterministic synthetic cage inputs, not crash-test calibration. All impacts settle for 90 fixed 1/60 s steps. The 20 glancing hits deliberately stress cumulative response and are not a measurement of normal wall-contact frequency.

Candidate checks (engineering guardrails for this game, not claims of physical certification):

- Every case must preserve positive lateral, vertical and longitudinal node ordering; no adjacent gap may be less than 0.10 m.
- The moderate side and four-hit side cases must leave at least 1.30 m overall cage width and at least 0.45 m between neighboring lateral nodes. An untouched cage is 2.12 m wide.
- Twenty glancing hits must not shorten any longitudinal cell below 0.65 m (undamaged 1.21 m), or produce a larger response than the corresponding moderate direct impact at the cabin.
- A low frontal hit must leave visible permanent shell motion above 0.02 m. The severe front case must still exceed 0.35 m peak shell displacement and 0.05 m frame displacement. A severe repeated side case must produce structural motion above 0.05 m.
- For a moderate side hit the affected lower lateral node must move more than twice the opposite-side node; the center roof lateral movement should stay below 0.20 m. Stronger loads may transfer more force.
- These cage checks alone do not certify non-intersection with engine, cabin or loose parts. Detached-hull agreement, wheel mounting, sheet-metal creases, glass, visual believability, gameplay and 43-car performance require independent tests and matched captures.

The matrix covers front, rear, side, corners, repeated and synthetic glancing inputs. Real contact, pileup, tire, detached-hull and full-field scenarios must exercise the actual race interface separately. Candidate and baseline captures must use identical inputs and viewpoints, and changes to impact-to-panel or hull mappings must be tested against their owning consumers.
