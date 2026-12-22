Status: draft

# Model server Specification

| Author(s) | Tags |
| --- | --- |
| matthewdonsemail-lab | `performance`, `memory`, `voice`, `dictation` |

# Summary

- **What it does:** has Pocket TTS or Parakeet running when a line or a dictation needs it, and out of memory when nothing does.
- **Entrypoints:**
  - `up()` → `createPocketServer`: Makes sure one local model server is running and ready for a request.

[Plan](__plan__.md) · [Research](../../../research/engine/modelServer/up.md) · [Proof strategy](../../../research/engine/modelServer/up.md#proof-strategy) · [Issue](https://github.com/matthewdonsemail-lab/DiscoKit/issues/1)

```mermaid
flowchart LR
A[A line or the mic]-->B{Server ready?}
B-->|yes|C[Send, get the answer]
B-->|no|D[Take the port, load]
D-->B
C-->E[Idle for 5 minutes]
E-->F[Stop, memory freed]
```

**Caption:** The model loads on first use and leaves when idle. If the server stops at a bad moment, the request starts it again.

In scope: starting, sharing and stopping the Pocket TTS and Parakeet servers. Both `up()` functions would share one proposed module, `engine/modelServer/`. Not covered: how a voice sounds and what Parakeet hears. The servers listen on this computer only.

## Decisions

- **When should the voice model load?** Now it loads when the game opens. Loading on the first line saves about 2 GB until then, but that first line waits for the load. Still open: which one? Until someone answers, the plan assumes loading on the first line.
- **How long should a model stay loaded with nothing to do?** A shorter time frees memory sooner, but the next line waits for a reload. Still open: how long? Until someone answers, the plan assumes 5 minutes.
- **Should Pocket TTS use int8 kernels?** They took about a third less CPU time in one test. The cloned voices could sound different. Still open: do they sound right? Until someone listens, the plan assumes int8, with float32 as a setting.

# Entrypoints

## 1. `up()` → [`createPocketServer`](../../../engine/voice/pocketServer.ts)

- **Description:** Makes sure one local model server is running and ready for a request.

### Formal Model

<details>
<summary>Formal model</summary>

[`ModelServerSpec.tla`](../../../engine/modelServer/ModelServer.model/ModelServerSpec.tla)

```tla
\* No model is loaded before something asks for it.
NothingBeforeAsked == (\A c \in Clients : client[c] = "quiet") => loaded = 0
\* At most one copy of a model is ever in memory, even when two games start it together.
OneCopy == loaded <= 1
\* An idle stop never cuts off a request that is being answered.
NeverCutOff == [][(server = "ready" /\ server' = "off" /\ why' = "idle") => inflight = {}]_vars
\* Every request is answered in the end, as long as the server is only lost a limited number of times.
EveryoneAnswered == \A c \in Clients : (client[c] = "checking") ~> (client[c] = "answered")
\* Once nobody needs the model, it leaves memory and stays out.
LeavesMemory == <>[](loaded = 0 /\ server = "off")
```

</details>

### Invariants

<details>
<summary>No model is loaded before something asks for it.</summary>

```mermaid
flowchart LR
A[Game opens]-->B[No model in memory]
B-->|first line|C[Model loads]
```

**Caption:** Opening the game costs no model memory. The first line starts the load.

**Formal model**

[`ModelServerSpec.tla:3-4`](../../../engine/modelServer/ModelServer.model/ModelServerSpec.tla#L3-L4)

```tla
\* No model is loaded before something asks for it.
NothingBeforeAsked == (\A c \in Clients : client[c] = "quiet") => loaded = 0
```

**Tests**

<details>
<summary>Scenario: Two open games and no line asked for</summary>

```gherkin
@test @checked @spot_open_game_loads_nothing
Scenario: Two open games and no line asked for
  Given two games are open
  When  neither has asked for a line
  Then  no model is loaded
```

</details>

</details>

<details>
<summary>At most one copy of a model is ever in memory, even when two games start it together.</summary>

```mermaid
flowchart LR
A[Game 1 starts it]-->B[Takes the port, loads]
C[Game 2 starts it]-->D[Port taken: exits, loads nothing]
```

**Caption:** The port is taken before the model loads, so the second start costs nothing.

**Formal model**

[`ModelServerSpec.tla:5-6`](../../../engine/modelServer/ModelServer.model/ModelServerSpec.tla#L5-L6)

```tla
\* At most one copy of a model is ever in memory, even when two games start it together.
OneCopy == loaded <= 1
```

**Tests**

<details>
<summary>Scenario: Two games ask at the same moment</summary>

```gherkin
@test @checked @spot_two_games_share_one_copy
Scenario: Two games ask at the same moment
  Given two games have each sent a line
  When  both lines are being spoken
  Then  exactly one model is loaded
```

</details>

</details>

<details>
<summary>An idle stop never cuts off a request that is being answered.</summary>

```mermaid
flowchart LR
A[Idle time passes]-->B{A request running?}
B-->|yes|C[Keep running]
B-->|no|D[Stop]
```

**Caption:** Being idle means no request is running, not only that no new one came.

**Formal model**

[`ModelServerSpec.tla:7-8`](../../../engine/modelServer/ModelServer.model/ModelServerSpec.tla#L7-L8)

```tla
\* An idle stop never cuts off a request that is being answered.
NeverCutOff == [][(server = "ready" /\ server' = "off" /\ why' = "idle") => inflight = {}]_vars
```

**Tests**

<details>
<summary>Scenario: A long line outlasts the idle time</summary>

```gherkin
@test @planned @a_long_line_outlasts_the_idle_time
Scenario: A long line outlasts the idle time
  Given the idle time is 1 second and a line takes 3 seconds to speak
  When  the idle time passes while it is being spoken
  Then  the line finishes and the server stops afterwards
```

</details>

</details>

<details>
<summary>Every request is answered in the end, as long as the server is only lost a limited number of times.</summary>

```mermaid
flowchart LR
A[Check: ready]-->B[Server stops]
B-->C[Send fails]
C-->D[Start again]
D-->E[Send, answer]
```

**Caption:** A stop between the check and the send is retried, not shown as an error.

**Formal model**

[`ModelServerSpec.tla:9-10`](../../../engine/modelServer/ModelServer.model/ModelServerSpec.tla#L9-L10)

```tla
\* Every request is answered in the end, as long as the server is only lost a limited number of times.
EveryoneAnswered == \A c \in Clients : (client[c] = "checking") ~> (client[c] = "answered")
```

**Tests**

<details>
<summary>Scenario: The server stops just before a line is sent</summary>

```gherkin
@test @planned @the_server_stops_just_before_a_line_is_sent
Scenario: The server stops just before a line is sent
  Given the check said the server was ready
  When  the server is stopped before the line is sent
  Then  it starts again and the line is spoken
```

</details>

</details>

<details>
<summary>Once nobody needs the model, it leaves memory and stays out.</summary>

```mermaid
flowchart LR
A[Last answer, or game closed]-->|5 minutes|B[Stop]
B-->C[Memory freed]
```

**Caption:** The timer lives beside the server, so it also works after the game has closed.

**Formal model**

[`ModelServerSpec.tla:11-12`](../../../engine/modelServer/ModelServer.model/ModelServerSpec.tla#L11-L12)

```tla
\* Once nobody needs the model, it leaves memory and stays out.
LeavesMemory == <>[](loaded = 0 /\ server = "off")
```

**Tests**

<details>
<summary>Scenario: The game closes</summary>

```gherkin
@test @planned @the_game_closes
Scenario: The game closes
  Given Pocket TTS is loaded and the game has closed
  When  the idle time passes
  Then  no process of the voice server is left
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## The server

**loaded**:
How many copies of a model are in memory.

**client**:
A game that may ask for a line or a dictation. `quiet` means it hasn't asked, `checking` that it wants the server, `answered` that it's done.

**inflight**:
The requests being answered now.

**why**:
The reason the server last stopped: `idle` or `crash`.

**server**:
Whether the model server is `off`, `loading` or `ready`.

**vars**:
Every variable of the model together.

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal model** or the running app.
_Avoid_: SPOT

**Formal model**:
A description of the code's behaviour in a modelling language, checked in place of the code.

## Relationships

- One **server** answers many **clients**.
- A **server** that is `off` has nothing **loaded**.

## Flagged ambiguities

- "Ready" meant both that the process exists and that it answers. Settled: it answers `/health`.

## Trusted Computing Base

**The port** *(assumed)*:
Windows lets only one process listen on a port. → [`pocketServer.ts`](../../../engine/voice/pocketServer.ts)

**`/health`** *(assumed)*:
A server that answers it can take a request. → [`pocketServer.ts`](../../../engine/voice/pocketServer.ts)

**A request can be repeated** *(assumed)*:
Speaking or hearing the same input twice has no other effect. → [`pocketServer.ts`](../../../engine/voice/pocketServer.ts)

</details>
