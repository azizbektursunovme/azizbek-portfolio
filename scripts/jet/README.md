# The aeroplane

Makes everything in `public/journey/jet`. Runs in this folder with Python 3.13;
`bpy` is Blender as a package (`pip install bpy numpy scipy pillow opencv-python`).

1. `silk.png` and `rug.png`: the woven silk and the carpet of the workshop, saved
   from `adras()` and `carpet()` in `components/journey/roomLight.ts`;
   `python ticket.py` draws the boarding pass on the table.
2. `python livery.py` paints the fuselage.
3. `python bake.py 2048 48 4` models the aeroplane (`jet.py`) and works the light
   of the apron and of the evening into one sheet (about a quarter of an hour).
   Copy `mesh.npz` to `mesh2.npz`.
4. `python cabin.py 4096 64 cabin.png` renders the cabin around the seat (about
   half an hour).
5. `python pack.py` writes the web files; then `node scripts/pack.mjs`, from the
   root of the project, packs the model.

git keeps neither the pictures nor the sheets in between.
