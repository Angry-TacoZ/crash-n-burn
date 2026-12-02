# Race demo acceptance cases

Run at a fixed 60 Hz with fixed grid slots and deterministic driver traits. Use the same circuits and field for all comparisons. The reference driver follows a fixed assigned lane and slows for traffic. The candidate may select a clear passing lane. Compare progress, classified finishers, lane changes, contacts, wall hits and simulation time. The comparison is descriptive. New lane changes must not strand the field.

| Case | Expected |
| --- | --- |
| Short feature on each layout | Exactly 43 entrants, 42 opponents, starts two abreast, every opponent advances, a white flag and unique checkered classifications |
| Traffic with a slow car | Following drivers adjust pace or take an open lane. No nonfinite positions or lost vehicles |
| Stationary / severe contact | A stopped car can be passed. A hard contact deforms the nearest body panels, retains a dent after settling and reduces performance. A gentle touch does not trigger a caution |
| Control and race states | Trigger pressure and deadzone are respected, pause freezes progress, restart resets damage, return to garage allows changing both circuit and car |
| Assets and rendering | All three Blender exports load in the normal UI, distinct silhouettes, legible HUD, 3D chase view, road-course elevation and oval banking |
| Physical controller | Distinguish OS enumeration, simulated browser inputs and a hands-on drive. The last requires input from the driver |
