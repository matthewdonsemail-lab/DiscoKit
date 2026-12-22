# Line embedding: research

[Research](__research__.md) · [Plan](../../../plans/engine/embed/embed.md) · [Issue](https://github.com/matthewdonsemail-lab/DiscoKit/issues/1)

## Observations

all-MiniLM-L6-v2 at q8, transformers.js 4.3.2, onnxruntime-node 1.30.0, one run per setting on a Ryzen 9 8945HS.

| Threads | 512 lines | CPU time | One line | CPU time |
| --- | --- | --- | --- | --- |
| Default (now) | 893 ms | 7,203 ms | 4.4 ms | 34.7 ms |
| Default, no spinning | 837 ms | 3,328 ms | 5.6 ms | 13.4 ms |
| 8 | 955 ms | 7,313 ms | 4.7 ms | 34.7 ms |
| 4 | 1,142 ms | 4,422 ms | 4.7 ms | 19.7 ms |
| 4, no spinning | 970 ms | 2,640 ms | 5.0 ms | 10.6 ms |
| 2 | 1,504 ms | 2,939 ms | 5.1 ms | 10.0 ms |
| 2, no spinning | 1,530 ms | 2,656 ms | 5.2 ms | 6.3 ms |
| 1 | 2,442 ms | 2,469 ms | 5.9 ms | 8.1 ms |

ONNX Runtime's [threading guide](https://onnxruntime.ai/docs/performance/tune-performance/threading.html) says spinning is on by default and costs CPU time and power. It also describes a short, timed spin as a middle way. That isn't measured here.

The settings go in through `session_options` when the pipeline is made: `intraOpNumThreads: 4` and `extra.session.intra_op.allow_spinning: '0'`.

## Rationale

The bulk run happens only when the game's lines change. The single line happens every turn, several times. Both get cheaper with the same setting.

## Proof strategy

`pdd-kit` found no checker that takes `engine/embed/index.ts`, and no steps here overlap in time, so a model would add nothing. Tests cover this one: a CPU-time budget, and a comparison of rankings before and after. Save today's rankings before changing anything.

## After the change

Built in `engine/embed/index.ts`, measured on the same machine.

- 512 lines: about 1,100 ms and 2,900 CPU-ms, in two runs. Before, the same script took 782 ms and 6,203 CPU-ms.
- 50 test lines ranked the same five skill lines in the same order, and every vector was identical.
