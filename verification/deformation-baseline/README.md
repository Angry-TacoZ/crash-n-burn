# Damage baseline

Baseline PR head: e1c89e928cc3b177fe1e027fdb5c8175063ad0fd. `node tools/deformation-baseline.mjs` applies 1, 4 and 12 identical synthetic side impacts at the recorded contact, direction and speed, settling for 90 fixed steps after each. This isolates the cage and does not model Rapier contact cooldowns or panel loss. After four hits a 2.12 m cage row is 0.829 m wide and the upper center node has risen 1.38 m. The fixture demonstrates excessive cumulative displacement; it does not establish the impact sequence in the user's screenshot.

`before.png`, `after.png` and `impact.json` come from `node tools/impact-view.mjs http://127.0.0.1:5175 output/deformation-baseline 32`. They show a separate controlled wall impact, not the synthetic side fixture. The user's screenshot shows the imported local experiment, which is not part of this PR; its body is severely narrowed at 0% body health. The shared cage and renderer are common to both experiments.

No candidate implementation or comparative visual/performance evaluation is included yet. Cage inversion, internal penetration, glass, panel alignment and 43-car performance remain to be tested against explicitly chosen acceptance criteria.
