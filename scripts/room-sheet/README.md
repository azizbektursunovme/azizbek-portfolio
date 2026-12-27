# The workshop's photograph sheet

Makes `public/journey/room/walls*.webp` and `walls.bin`. Run in this folder,
one after the other, with Python 3 and `numpy scipy numba opencv-python pillow`:

1. `python unwrap.py` lays every fixed surface out flat (`layout.npz`);
2. `python bake.py` colours each point from the pictures that truly see it;
3. `python fill.py` colours what no picture saw from the nearest places of the
   same material, and writes the site's files;
4. `node scripts/pack.mjs`, from the root of the project, packs `walls.bin`.

They read, and git does not keep:

- `shell.json`: the meshes of the workshop whose material has `userData.real`,
  in the order `scene.traverse` meets them, as `[{ name, color, drawn, p, n }]`
  with world positions and normals of every corner (not indexed). Things that
  hide the room in the pictures but are drawn themselves (the window's frame and
  lattice) belong in the list too, with `drawn: true`;
- `shots/r0…r5.json`: `{ p, q, fov }` of the six cameras;
- `fit/r0…r5.png` and `fit/d0…d5.png`: the pictures by day and in the evening.
