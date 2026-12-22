Status: draft

# Live dictation Specification

| Author(s) | Tags |
| --- | --- |
| matthewdonsemail-lab | `performance`, `dictation`, `cpu` |

# Summary

- **What it does:** turns what you say into text in the chat box while you talk.
- **Entrypoints:**
  - `startDictation(onText, onState)` → `startDictation`: Hears the microphone and gives back the words while the player talks.

[Plan](__plan__.md) · [Research](../../../../research/web/lib/dictate/start_dictation.md) · [Proof strategy](../../../../research/web/lib/dictate/start_dictation.md#proof-strategy) · [Issue](https://github.com/matthewdonsemail-lab/DiscoKit/issues/1)

```mermaid
flowchart LR
A[Speech so far]-->B{Grew by a quarter?}
B-->|yes|C[Send, show the words]
A-->D{6 seconds long?}
D-->|yes|E[Send, lock the words]
F[Stop]-->G[Send only the unheard end]
```

**Caption:** The wait between sends grows with the stretch, so the same speech is heard a few times, not twenty.

In scope: when speech is sent to Parakeet and how much. Not covered: which words Parakeet hears, a send that fails, and stopping before Parakeet has started. Audio goes only to the server on this computer.

## Decisions

- **How far may the words lag behind you?** Now they update every 0.6 s, however long the stretch. The plan lets the gap grow to about 1.5 s near the end of a 6-second stretch. Still open: is 1.5 s fine? Until someone answers, the plan assumes yes.
- **How long is a stretch?** It is 12 s now. At 6 s the work is smaller, but there are twice as many joins, where a word can be cut. Still open: is 6 s fine? Until someone answers, the plan assumes yes.

# Entrypoints

## 1. `startDictation(onText, onState)` → [`startDictation`](../../../../web/src/lib/dictate.ts)

- **Description:** Hears the microphone and gives back the words while the player talks.

### Formal Model

<details>
<summary>Formal model</summary>

[`DictateSpec.tla`](../../../../web/src/lib/Dictate.model/DictateSpec.tla)

```tla
\* Parakeet never processes more than five times the speech that was said.
BoundedWork == heard <= 5 * said
\* After stopping, every bit of speech has been heard.
NothingLost == stopped ~> (covered = said)
```

</details>

### Invariants

<details>
<summary>Parakeet never processes more than five times the speech that was said.</summary>

```mermaid
flowchart LR
A[12 s said]-->|now|B[126 s processed]
A-->|planned|C[60 s at most]
```

**Caption:** The limit was checked for up to 24 seconds of speech, not only for 12.

**Formal model**

[`DictateSpec.tla:3-4`](../../../../web/src/lib/Dictate.model/DictateSpec.tla#L3-L4)

```tla
\* Parakeet never processes more than five times the speech that was said.
BoundedWork == heard <= 5 * said
```

**Tests**

<details>
<summary>Scenario: Twelve seconds of speech</summary>

```gherkin
@test @checked @spot_twelve_seconds_costs_sixty
Scenario: Twelve seconds of speech
  Given 12 seconds were said and dictation has finished
  When  all the audio sent is added up
  Then  it is at most 60 seconds
```

</details>

<details>
<summary>Scenario: One short word</summary>

```gherkin
@test @checked @spot_one_word_heard_once
Scenario: One short word
  Given 0.6 seconds were said and dictation has finished
  When  all the audio sent is added up
  Then  it is 0.6 seconds
```

</details>

</details>

<details>
<summary>After stopping, every bit of speech has been heard.</summary>

```mermaid
flowchart LR
A[Stop]-->B{Unheard speech left?}
B-->|yes|C[Send it once]
C-->D[All words in the box]
B-->|no|D
```

**Caption:** Stopping sends the unheard end, so the last words are never dropped.

**Formal model**

[`DictateSpec.tla:5-6`](../../../../web/src/lib/Dictate.model/DictateSpec.tla#L5-L6)

```tla
\* After stopping, every bit of speech has been heard.
NothingLost == stopped ~> (covered = said)
```

**Tests**

<details>
<summary>Scenario: Stopping in the middle of a stretch</summary>

```gherkin
@test @planned @stopping_in_the_middle_of_a_stretch
Scenario: Stopping in the middle of a stretch
  Given 7 seconds were said and the last send covered 6.6 seconds
  When  the player stops dictating
  Then  the rest is sent and its words are in the box
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Dictation

**said**:
How much speech the mic has taken in, in units of 0.6 s.

**heard**:
How much audio Parakeet has processed, counting repeats.

**covered**:
How far into the speech Parakeet has reached.

**stopped**:
The player has ended dictation.

**Stretch**:
The speech being heard now, whose words can still change.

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

- Speech is split into many **stretches**.
- **heard** is at least **covered**.

## Flagged ambiguities

- "Heard" meant both processed and reached. Settled: **heard** counts repeats, and **covered** does not.

## Trusted Computing Base

**Parakeet's reply** *(assumed)*:
Every send gets a reply. → [`dictate.ts`](../../../../web/src/lib/dictate.ts)

**The microphone** *(assumed)*:
The browser delivers all the audio, in order. → [`dictate.ts`](../../../../web/src/lib/dictate.ts)

</details>
