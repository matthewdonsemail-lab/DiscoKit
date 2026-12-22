# Live dictation: research

[Research](__research__.md) · [Plan](../../../../plans/web/lib/dictate/start_dictation.md) · [Issue](https://github.com/matthewdonsemail-lab/DiscoKit/issues/1)

## Observations

Parakeet TDT 0.6B v3 int8, onnx-asr on the CPU, one run per setting, on a Ryzen 9 8945HS. The audio was 12 s of generated speech.

| Setting | 12 s heard once | 12 s dictated live |
| --- | --- | --- |
| Default threads, spinning (now) | 5.6 CPU-seconds | 67.0 CPU-seconds |
| Default threads, no spinning | 2.5 | 29.0 |
| 4 threads, no spinning | 2.3 | 23.6 |
| 2 threads, no spinning | 1.7 | 21.8 |

- "Live" repeats the page's pattern: the whole stretch again every 0.6 s, 126 s of audio in all.
- With 2 threads the live run took 12.6 s for 12 s of speech, so it can't keep up. With 4 it took 8.8 s.
- Memory was about 1.08 GB in every setting.

## Rationale

Sending a stretch of length L every 0.6 s costs about L²/1.2 seconds of audio, so the cost grows with the square of the stretch. Waiting for a quarter more speech before each send keeps the total within a fixed multiple.

At 4 threads without spinning, 23.6 CPU-seconds for 126 s is about 0.19 per second of audio. At most 60 s would then cost about 11 CPU-seconds. That is an estimate, not a measurement.

## Proof strategy

The design is a TLA+ model in [`Dictate.model`](../../../../web/src/lib/Dictate.model/Dictate.tla). It covers up to 24 s of speech, a 6-second stretch, any delay in Parakeet's replies and a stop at any moment. It is a check of the design. The code now follows it, checked by tests, not by replaying its events against the model.

TLC explored all 3,251,511 reachable states and found no violation. Both concrete examples passed too. Then the design was broken in two ways, and TLC caught each one:

- sending every 0.6 s, as now
- not sending the last words after a stop

Left out: failed sends, and the time before Parakeet has started.

Once the code exists, record when real dictations send and replay that against the model. Compare the words with today's on the same recordings.

## After the change

Built in `web/src/lib/dictate.ts` and `scripts/parakeet_server.py`. The tests are in `web/src/lib/dictate.test.ts`.

- 12 s of speech sent 49.2 s of audio and took 12.1 CPU-seconds, down from 67.
- The slowest answer took 0.4 s.
- The words matched hearing the 12 s in one go, apart from one comma.
- 60 random lengths and delays stayed within five times, and no audio was lost.
