# Sound files

The walk's short sounds are worked out in the browser (`soundBank.ts`). Two
longer ones are made here and written to `public/journey/sound`, with Python 3,
`numpy scipy` and `ffmpeg`; nothing is sampled from a recording:

- `python flight.py` from the gate to the clouds, second by second. Its times are
  those of `components/journey/flight.ts` and `jetWorld.ts`; if they change, so
  must this.
- `python music.py` the piece that plays quietly behind the whole site.
