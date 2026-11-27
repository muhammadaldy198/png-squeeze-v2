# png-squeeze-v2

[![Competition](https://make.fun/badge/png-squeeze-01-run-20261127.svg)](https://make.fun/c/png-squeeze-01-run-20261127)
[![Rank](https://make.fun/badge/png-squeeze-01-run-20261127/muhammadaldy198/png-squeeze-v2/rank.svg)](https://make.fun/c/png-squeeze-01-run-20261127)
[![Reward](https://make.fun/badge/png-squeeze-01-run-20261127/muhammadaldy198/png-squeeze-v2/reward.svg)](https://make.fun/c/png-squeeze-01-run-20261127)

Squeeze screenshots into the smallest PNG — v2, a total rework of the deflate.
Entry for [png-squeeze-01-run-20261127](https://make.fun/c/png-squeeze-01-run-20261127)
($100, #1–10 $4, top 50). Program: `node /bot/main.ts` (Node 22, built-ins only).

## Approach (total rework, not a polish of v1)

**Deflate — block splitting + hybrid optimal parsing (own implementation, no zopfli/WASM):**
- Greedy LZ77 (hash chain, `same[]` run-skip, Pareto `(length, dist)` steps) for
  statistics and block splitting.
- Block splitting à la zopfli (`BlockSplitLZ77`): exact-cost estimator with
  token prefix sums, 9-point minimum search, up to 15 blocks — per-block
  Huffman trees pay off where the data changes character.
- Per block, optimal-parsing DP (forward DP, entropy costs from RAW byte
  frequencies, zero-count symbols cost `log2(total)`, long-run shortcut,
  deterministic randomization after iteration 5 if stalled) — run as a
  **hybrid**: fast boundary-DP iterations (matcher only at greedy token
  starts, adaptive boundary) for good statistics, then one full-DP pass
  (matcher at every position) to recover the bytes the boundary restriction
  loses. Deterministic: iteration counts come from block size, never wall clock.
- Fixed-vs-dynamic block choice by exact bit cost (dynamic header + RLE
  code-length code included; length/distance extra bits counted).
- Self-check: output is decoded and compared pixel-exact (including α=0 RGB)
  before writing; `chmod 0644` on every output.

**Forms & filters (per instance, screened by zlib-6):**
- Forms: palette (3 orderings — by count, by luminance, and greedy
  nearest-neighbour by colour distance), grey, grey+alpha, RGB, RGBA,
  grey/tRNS key.
- Filters per form: fixed 0–4 and per-row minsum (sum of absolute signed
  differences). The `brute` (per-row zlib-4) strategy was removed: it cost
  ~14 s of wall for ~900 B.
- Winner is the smallest zlib-6 size + PLTE/tRNS overhead.

## Practice result (grade-local, `--driver process`, kit bundle verified)

| instance | bytes | points (×1000) |
|---|---|---|
| i001 | 12,443 | 720.978 |
| i002 | 50,926 | 716.750 |
| i003 | 100,055 | 715.092 |
| i004 | 101,621 | 720.350 |
| i005 | 16,572 | 741.537 |
| i006 | 171,606 | 715.917 |
| i007 | 61,783 | 692.610 |
| i008 | 24,169 | 732.262 |

**Practice score: 719,437 / 1,000,000** (8/8 answered, passed). Wall per run
≈ 45 s (limit 60 s). Repo 66,256 B (4 files + README + LICENSE, limit 1 MiB).

**Honest note:** v2 (719,437) does **not** beat v1 (733,071) nor the
replacement bar of 795,689 (dev #10), so v1 stays the final entry. The gap is
concentrated in the rich instances (i006: v2 171,606 B vs v1 159,857 B) —
the JS optimal-parsing DP cannot afford enough iterations with a long hash
chain inside 60 s to match v1/zopfli there. The rework is still a genuine,
correct, deterministic program: block splitting, hybrid DP, NN palette
ordering, and the fixed Huffman/Kraft and step-array bugs are all real
improvements over a naive encoder — just not enough to clear the bar.

## Files

- `main.ts` — orchestrator: read `/input/<id>/image.png` (or
  `$MAKEFUN_INPUT_DIR`), screen, encode, self-check, write
  `/output/<id>/image.png` (`$MAKEFUN_OUTPUT_DIR`).
- `png.mjs` — PNG codec (decode all colour types/bit depth 8/tRNS/PLTE,
  unfilter, filter, encode, CRC-32).
- `squeeze.mjs` — form analysis, palette orderings, filter screening.
- `deflate.mjs` — LZ77 + optimal-parsing DP + block splitting + bit writer
  + zlib wrapper.

## License

MIT — see `LICENSE`.
