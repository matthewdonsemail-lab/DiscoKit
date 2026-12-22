# Model server: research

[Research](__research__.md) · [Plan](../../../plans/engine/modelServer/up.md) · [Issue](https://github.com/matthewdonsemail-lab/DiscoKit/issues/1)

## Observations

Measured once per setting on a Ryzen 9 8945HS with 64 GB of memory, Windows 11, pocket-tts 4.0.1 and torch 2.16.0. Three lines each, after a warm-up.

| Pocket TTS | Time for a line | CPU time | Committed memory |
| --- | --- | --- | --- |
| float32 (now) | 3.2 to 3.7 s | 5.5 to 6.3 s | 2,139 to 2,155 MB |
| `--quantize` | 2.0 to 2.4 s | 3.6 to 4.3 s | 1,787 to 1,812 MB |

- Each line was 5.8 to 6.7 s of speech in a built-in voice, not a cloned one.
- pocket-tts already sets one torch thread, so a thread cap won't help it.
- `--quantize` used torch's older int8 path, because `torchao` isn't installed. pocket-tts says `torchao` is faster. That isn't measured here.
- `engine/voice/index.ts` starts the server with the game. Both servers are spawned detached, and nothing stops them.
- `parakeet_server.py` loads its model before it takes the port. Two games starting it together would load it twice, and one would then fail. This comes from reading the code. It hasn't been reproduced.

## Rationale

The idle timer has to sit beside the server. A timer in the game dies with the game, which is the case that leaves gigabytes behind.

A server that stops when idle creates a new risk: it can stop between the game's check and its request. So the request retries.

## Proof strategy

`pdd-kit` found no checker that takes these files in place, so the design is a TLA+ model in [`ModelServer.model`](../../../engine/modelServer/ModelServer.model/ModelServer.tla). It covers three games and two unlucky stops or crashes. It is a check of the design. The code now follows it, checked by tests, not by replaying its events against the model.

TLC explored all 7,612 reachable states and found no violation. Both concrete examples passed too. Then the design was broken in five ways, and TLC caught each one:

- loading without taking the port first
- an idle stop that ignores running requests
- no retry after a refused send
- starting with the game, as now
- never stopping, as now

Left out: how long anything takes, how much memory it uses, and games that ask more than once.

Once the code exists, record real start, request and stop events and replay them against the model.

## After the change

Built in `engine/modelServer/`, `scripts/pocketServe.ts` and `scripts/parakeet_server.py`. The tests are in `engine/modelServer/modelServer.test.ts`.

One line in each of three cloned voices (Logic, Electrochemistry, Volition):

| | CPU time | Committed memory |
| --- | --- | --- |
| Full precision | 6.7 to 6.9 s | 2,242 to 2,252 MB |
| int8 (now) | 4.9 to 5.5 s | 1,930 to 1,944 MB |

- The lines were 7.1 to 7.6 s long. For each second of speech, int8 takes about a quarter less CPU.
- Parakeet heard the same words in both. How they sound still needs a person.
- Two servers started together left one running, for both models. Both left no processes after the idle time.
- Loading takes about 13 s, so it starts when a turn begins, not at the first line.
- The first version could spend its retries while a dying server still said it was ready. Retries now wait in between.
