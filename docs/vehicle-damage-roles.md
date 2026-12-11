# Vehicle damage roles (experimental)

The existing cage and frame carry independent offsets. `skinWeights` maps chassis-space vertices onto them. Panel meshes retain their `panel` IDs, snapshots and generated hulls; wheel pivots continue to use frame offsets. Driving colliders remain unchanged.

Optional glTF mesh extras `damageRole: "mechanical"` and `damageRole: "glass"` describe parts that should not respond like sheet metal. The procedural exporter marks the engine block, plenum, valve covers, hub carriers and differential housing as mechanical. Each mechanical mesh uses one precomputed chassis-space anchor at its bounding-box center; every vertex in that source mesh receives the same interpolated frame displacement. This provides translation, not physical rotation, individual mount failure, or rigid-body collision. Complex assets must author separate meshes for separately moving components. The procedural glazing uses the glass role; it follows the frame and becomes hidden when cabin-node frame displacements differ by over 0.30 m. This is a visual stand-in for shattered glass, not a glass physics model. Frame movement alone that is uniform does not trigger it. Existing assets without these extras still use their prior body behavior; one locally supplied textured asset was exercised in a browser fixture, but custom regional dimensions and general imported-asset compatibility remain unverified.

The optional `damageRole: "structure"` marks deformable cabin frame geometry such as roof, pillars and window-net supports. These vertices follow the frame offsets rather than shell offsets, and the roof-number decal uses the same offsets when the role exists. Imported assets need to author separate meshes and extras; the vehicle definition can tune stiffness separately.

`node tools/structural-roles-check.mjs http://127.0.0.1:5175` checks all three procedural vehicles for uniform translation, no stretch in the first authored mechanical component under nonuniform structural displacement, and glass visibility under synthetic translation and distortion. It does not verify every component's anchoring or real-world fracture. The panel/hull exporter ignores these non-panel role extras.

The structural envelope uses 30 shared lattice nodes, regional travel limits relative to the frame and neighbor ordering constraints. Each trilinear cell must maintain a positive signed volume throughout its interior. Local relaxation references the previously accepted frame, the yielded frame and the permanent shell in turn. The hood, rear deck and fenders layer local folds over that motion. These controls cannot guarantee that all individual triangles stay separate. The glass shares a single object; any detected severe cabin distortion hides all of it. Work remains before this can be called a structurally realistic damage system.

For groups with a base-color texture, the import path retains source alpha settings, authored vertex RGBA and UV channels referenced by material maps. `node tools/textured-loader-check.mjs` exercises a synthetic base texture on UV1, normal texture on UV2, vertex RGBA, blending, opacity and alpha test; it does not establish correctness for all glTF extensions or materials without a base-color texture. The importer explicitly rejects a merged panel group with mixed textured/untextured meshes or multiple textured materials rather than rendering it incorrectly.


## Authoring a compatible asset

Use the shared chassis coordinates in metres, with +Z forward, +Y up, and +X on the left. Assign the body entry in carspecs an optional damage object. The following values illustrate the default tuning.

```js
damage: { shellStiffness: 1, frameStiffness: 1, cabinStiffness: 1 }
```

Positive finite multipliers above one reduce motion for the same load. Shell stiffness scales post-yield crush. Frame stiffness scales the load on the outer two lattice stations. Cabin stiffness scales it on the three central stations. The factory cars use the same defaults to preserve race tuning. Run node tools/vehicle-stiffness-check.mjs to verify overrides in a mixed field.

Set panel extras to hood, nose, tail, doorL or doorR. Wheels use integer wheel indices 0 through 3, rear first and positive X second per axle. Give rubber meshes tire=true. Match the shared mounting locations in src/panels.js and regenerate the hull data with node art/build-debris-hulls.mjs after editing panels. A model on another wheelbase needs adapting to those mounts. This format supports the current vehicle class and does not infer attachment points from unlabelled geometry.

The painted skin and accent ranges receive contact streaks. Visible streaks use the live panel vertices and follow them on release. Cosmetic contacts do not modify the cage. Under repeated fastener loads, each hinged part moves about its mount and the released rigid body inherits that orientation. Driving colliders remain fixed to preserve predictable handling. After extreme crumpling the original collision footprint can extend beyond a visibly shortened end.
