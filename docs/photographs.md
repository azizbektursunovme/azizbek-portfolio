# Photographs in the 3D walk

The city and the workshop are ordinary three.js scenes, but most of what one
sees there is photographic: pictures laid back over the shapes they show
(`components/journey/photo.ts`). They are not photographs of real places. Each
one started as a still of our own scene, taken from a known spot, and was turned
into a photograph by an image model.

| What | Files | Where it is described | Made with |
| --- | --- | --- | --- |
| Avenue, 12 places along the walk | `public/journey/city/c00…c11.webp` | `cityShots.ts` | Nano Banana 3 (Higgsfield) |
| Sky and mountains, one for the whole walk | `public/journey/city/sky.webp` | `CITY_SKY` in the same file | FLUX.2 klein 4B |
| Plants for grass, ivy and trees | `public/journey/city/plants.webp` | cells as in `weather.ts` | FLUX.2 klein 4B |
| Asphalt, meadow, concrete, brick for close by | `public/journey/city/{asphalt,…}.webp` | `SKIN_MEAN`, `weather.ts` | Nano Banana 3 |
| Empty workshop, taken from six places and worked onto its surfaces | `public/journey/room/walls.webp`, `walls.bin` | `roomShots.ts`, `scripts/room-sheet` | Nano Banana 3 |
| The same in the evening, made from the day pictures | `public/journey/room/walls-dusk.webp` | same; fetched when the lamp is first lit | Nano Banana 3 |
| View from the window, day and dusk | `public/journey/room/city-{day,dusk}.webp` | `roomView.ts` | FLUX.2 klein 4B |
| Sea of clouds at sunset, 180 degrees wide; `-m` is the middle for upright phones | `public/journey/sky/clouds.webp` | `jetWorld.ts`; colours on top, how solid the clouds are along the horizon below | worked out by a program of our own (light marched through noise), no image model |
| Aeroplane, its light by day and in the evening, and the light around it on the ground | `public/journey/jet/{day,evening,ground,around}.webp`, `jet.bin` | `jetWorld.ts`, `scripts/jet` | modelled and lit by our own program with Blender's Cycles, no image model |
| Its cabin, all around from one seat; under the colours, how open the band with the windows is | `public/journey/jet/cabin.webp` | same | same |
| Hall of televisions seen through the star | `public/journey/room/star.webp` | `roomView.ts` | a still of our own scene |

Files ending in `-s` are the small versions for ordinary devices; the ones in
`public/journey/room/s` are for phones too (`npx tsx scripts/room-images.ts small`).
`jet.bin` and `walls.bin` travel packed: after making one of them anew, run
`node scripts/pack.mjs`, or a test fails.

## How they were made

1. A still of the scene without anything that moves, can be opened or carries
   text: no birds, dust, leaf curtains, project screens or lettering; in the
   workshop only the shell and the fixed furniture. The camera's place, turn and
   field of view are written down.
2. Four stills go to the model on one sheet, two by two, with the instruction to
   keep every outline and change only materials and light. Four at a time keeps
   cars, walls and carpets the same from one picture to the next.
3. The sheet is cut up again and each picture is compared with its still; they
   agree to about a pixel.

## When a scene changes

A picture only fits the shapes it was taken of. Move a house, a car, the desk or
the camera's way and the pictures that show it have to be made again. Where no
picture reaches, or none has loaded, the drawn materials show, so nothing breaks
in the meantime. The workshop, where one walks about freely, is different: its
pictures are not thrown at it while it is shown but were worked onto a flat sheet
ahead of time, with what no picture saw filled in (`scripts/room-sheet/README.md`).
If a wall or a cabinet changes, the sheet has to be made again; until then the
site notices, says so in the console and shows the drawn room. The window lattice
is always drawn, because its bars are too thin for a picture taken across the
room. Project screens, frames,
posters and every text are never part of a picture; the name on the wall is
painted over it by `cityWorld.ts`. When the television world changes, the picture
behind the star has to be taken again.
