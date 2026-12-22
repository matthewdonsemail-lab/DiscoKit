# Painting: research

[Research](__research__.md) · [Plan](../../../../plans/web/lib/prism/mount_prism.md) · [Issue](https://github.com/matthewdonsemail-lab/DiscoKit/issues/2)

## Observations

Sign-in screen, 1024×768 window, Radeon 780M, three samples each.

| Setup | GPU 3D load | Screen updates a second |
| --- | --- | --- |
| As it is | 71, 71, 70% | 38 |
| Painting off, cards on | 4, 5, 11% | not measured |
| Painting at half width and height | 43, 45, 61% | 33 |

- Load is a share of the GPU's current clock speed, so these don't add up exactly.
- Quartering the pixels didn't quarter the load. A smaller picture alone won't reach the target.
- An RTX 4060 Laptop was at 99% and 51 W in one sample while a browser had DiscoKit open. The browser may have been doing other work.

Counted from [`prismShader.ts`](../../../../web/src/lib/prismShader.ts):

| Per pixel | Noise evaluations |
| --- | --- |
| 3 layers × 17 samples × 2 noise fields × 5 octaves | 510 |
| The glass: 4 heights × 3 fields × 5 octaves | 60 |
| Grit, haze and the two film layers | about 33 |

Portraits arrive at 720×1000. With mipmaps that is about 3.8 MB each, so 24 skills are about 92 MB per painting. The cache in `mountPrism` has no limit, and its cleanup doesn't dispose the portraits, the geometry or the colour table.

## Rationale

About 85% of the noise comes from `move()`, which runs again for each of a layer's 17 samples. Those samples sit close together, so their drift is nearly the same. Working it out once per layer removes most of that. Reading it from a prebaked texture removes nearly all of it. Neither is measured yet.

The frame cap matters most on fast screens. At 144 Hz it draws a fifth as many frames.

Stopping the loop adds a risk the code doesn't have today: a way back that forgets to start it. That's why waking up is its own promise.

## Proof strategy

`pdd-kit` found no checker that takes this file in place, so the design is a TLA+ model in [`Prism.model`](../../../../web/src/lib/Prism.model/Prism.tla). It covers four pictures, two on screen, three held and a gap of three refreshes. It is a check of the design, not of the code.

TLC explored all 7,029 reachable states and found no violation. All three concrete examples passed too. Then the design was broken in six ways, and TLC caught each one:

- drawing when it can't be seen
- no frame cap, as now
- a way back that doesn't wake the loop
- keeping late pictures, as now
- dropping pictures that are on screen
- no memory limit, as now

Left out: the look of the picture and the GPU load. Screenshots and load samples cover those.

The code is checked by tests instead, in [`prism.test.ts`](../../../../web/src/lib/prism.test.ts). Its events haven't been replayed against the model.

## After the change

Same Radeon 780M, 1024×768 window. GPU load is averaged over 10 or 25 seconds.

| | Before | After |
| --- | --- | --- |
| Sign-in screen, GPU load | 94% (71% in the earlier session) | 13% |
| The same, before the cards shared the loop | | 27% |
| Game screen, GPU load | not measured | 11% |
| One graded frame, 1024×768 | 14 to 27 ms | 2.0 ms |
| One graded frame, 1920×1080 | 30 ms | 3.2 ms |

- The game drew about 29 frames a second, none while a panel covered it or the window lost focus, and started again after both.
- Portraits: 13 were loaded over about 80 seconds and 10 were freed.
- The old and new shaders were given the same portraits and times. The mean difference was 0.03 to 1.6 steps in 255 over all 24 portraits.
- The cards were wrongly thought to be cheap. Each time they moved, the browser blended the whole screen again.
