// main.ts — Orkestrator png-squeeze v2.
// Membaca /input/<id>/image.png, memilih bentuk + filter terbaik,
// mengompresi dengan deflate optimal-parsing + block splitting,
// menulis /output/<id>/image.png (pixel-exact, deterministik).
// Semua keputusan dari konten/ukuran input — TIDAK PERNAH dari wall clock.

import { readFileSync, writeFileSync, mkdirSync, chmodSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng, encodePng } from './png.mjs';
import { candidateForms, screenCandidates } from './squeeze.mjs';
import { deflateZlib } from './deflate.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Proses satu instance: baca, pilih bentuk/filter, encode, verifikasi, tulis. */
export function processInstance(id) {
  const inPath = join(INPUT_DIR, id, 'image.png');
  const buf = readFileSync(inPath);
  const img = decodePng(buf);
  const { width, height, pixels } = img;

  // Kandidat bentuk + screening filter (zlib-6). Pakai pemenang zlib-6
  // langsung (tanpa re-ranking) agar waktu muat — re-ranking dengan encoder
  // cepat terbukti memberi peringkat yang tidak berkorelasi baik.
  const forms = candidateForms(pixels, width, height);
  const screened = screenCandidates(forms, pixels, width, height);
  const best = screened[0];
  const form = best.form;

  // Encode final dengan deflate penuh (2 iterasi, rantai 256).
  // filteredData sudah dihitung saat screening — pakai ulang.
  const png = encodePng(width, height, pixels, {
    colourType: form.colourType,
    palette: form.palette,
    trns: form.trns,
    filteredData: best.filtered,
  });

  // Self-check: decode hasil, harus pixel-exact (termasuk RGB piksel α=0).
  const back = decodePng(png);
  if (back.width !== width || back.height !== height) {
    throw new Error(id + ': dimensi berubah setelah encode');
  }
  for (let i = 0; i < pixels.length; i++) {
    if (back.pixels[i] !== pixels[i]) {
      throw new Error(id + ': piksel berbeda di offset ' + i);
    }
  }

  // Tulis output (chmod 644 — aturan kit).
  const outDir = join(OUTPUT_DIR, id);
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, 'image.png');
  writeFileSync(outPath, png);
  chmodSync(outPath, 0o644);
  return { id, bytes: png.length, form: form.name, strategy: best.strategy.name };
}

/** Daftar instance dari /input (atau dari argv bila diberikan). */
function listInstances() {
  const arg = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (arg.length > 0) return arg;
  if (!existsSync(INPUT_DIR)) return [];
  return readdirSync(INPUT_DIR).filter((d) => {
    try { return existsSync(join(INPUT_DIR, d, 'image.png')); } catch { return false; }
  }).sort();
}

function main() {
  const ids = listInstances();
  if (ids.length === 0) {
    console.error('tidak ada instance di /input');
    process.exit(1);
  }
  const results = [];
  for (const id of ids) {
    try {
      const r = processInstance(id);
      results.push(r);
      console.log(id + ' ' + r.bytes + 'B ' + r.form + '/' + r.strategy);
    } catch (e) {
      console.error(id + ' GAGAL: ' + e.message);
      // Fallback: salin input apa adanya (tetap valid, walau tidak terkompresi).
      try {
        const inPath = join(INPUT_DIR, id, 'image.png');
        const buf = readFileSync(inPath);
        const outDir = join(OUTPUT_DIR, id);
        mkdirSync(outDir, { recursive: true });
        const outPath = join(outDir, 'image.png');
        writeFileSync(outPath, buf);
        chmodSync(outPath, 0o644);
        console.log(id + ' fallback: salin input ' + buf.length + 'B');
      } catch (e2) {
        console.error(id + ' fallback juga gagal: ' + e2.message);
        process.exit(1);
      }
    }
  }
  const total = results.reduce((s, r) => s + r.bytes, 0);
  console.log('TOTAL ' + total + 'B untuk ' + results.length + ' instance');
}

main();
