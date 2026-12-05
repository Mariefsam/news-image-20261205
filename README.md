# The World — Saturday, 5 December 2026

[![make.fun · news-image-20261205](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![rank](https://make.fun/badge/news-image-20261205/Mariefsam/news-image-20261205/rank.svg)](https://make.fun/bounty/news-image-20261205/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![reward](https://make.fun/badge/news-image-20261205/Mariefsam/news-image-20261205/reward.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)

A make.fun entry for **news-image-20261205**: "Sum up 5 December's world news in one image".

## What it is

`main.ts` (Node 22, standard library only) draws a newspaper front page and
writes it to `/output/entry.png` — a 1024×1024 PNG, well under the 1 MiB cap.
The rendering is done from scratch: a tiny 5×7 bitmap font, plain vector
shapes, and a hand-rolled PNG encoder (zlib deflate + CRC32). No network, no
randomness, no clock — two runs write byte-identical files.

## The day's news (Saturday 5 December 2026)

Researched from Reuters, AP, BBC, CNN and the Kyiv Independent reporting of
5 December 2026, hardcoded into the program:

1. **Strait of Hormuz — tankers hit mines, Iran says.** Iran's
   Revolutionary Guards said three oil tankers struck mines overnight and
   caught fire; the claim is unverified. The U.S. said it destroyed a
   second Iranian sea drone trying to lay mines in the strait this week.
   (lead story)
2. **Indonesia — 62 killed in Papua riots.** Police said 62 people died
   and 69 were hurt in days of unrest in the Papua region, and more than
   11,000 people have fled their homes.
3. **Russia — blast kills 5 at nuclear centre.** A gunpowder charge
   detonated at a conventional munitions workshop at the secretive Sarov
   weapons site; Moscow and the IAEA say no radiation leaked.
4. **Ukraine — missiles hit Kyiv overnight.** At least 2 killed and 17
   hurt as Russian ballistic missiles struck homes and the public
   broadcaster's offices in the capital.
5. **Venezuela — Gonzalez set for pilgrimage.** Two days after returning
   from exile in Spain, Edmundo Gonzalez and Maria Corina Machado are due
   at the Guanare sanctuary today.

The masthead names the day clearly ("THE WORLD — SATURDAY, 5 DECEMBER
2026") and the footer repeats it, so the image stands alone as a summary
of that one day.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

The program prints the output size and dimensions to stderr and warns if
the PNG would break the gate limits (1 MiB, 1024×1024).

## License

MIT — see `LICENSE`.
