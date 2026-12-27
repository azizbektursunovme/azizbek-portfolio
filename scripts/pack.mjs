/*
 * Packs the files of plain numbers that the walk loads (lib/asset.ts). Run it after making one of them anew:
 *   node scripts/pack.mjs
 * tests/asset.test.ts notices when it was forgotten.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { brotliCompressSync, constants } from "node:zlib";

for (const file of ["public/journey/jet/jet.bin", "public/journey/room/walls.bin"]) {
  const plain = readFileSync(file);
  const packed = brotliCompressSync(plain, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_SIZE_HINT]: plain.length } });
  writeFileSync(`${file}.br`, packed);
  console.log(file, plain.length, "->", packed.length);
}
