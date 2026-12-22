Status: draft

# Line embedding Specification

| Author(s) | Tags |
| --- | --- |
| matthewdonsemail-lab | `performance`, `cpu`, `embeddings` |

# Summary

- **What it does:** turns lines into vectors, so the game can tell which skills and thoughts fit what you said.
- **Entrypoints:**
  - `embed(texts)` → `embed`: Turns each text into a vector that captures its meaning.

[Plan](__plan__.md) · [Research](../../../research/engine/embed/embed.md) · [Proof strategy](../../../research/engine/embed/embed.md#proof-strategy) · [Issue](https://github.com/matthewdonsemail-lab/DiscoKit/issues/1)

```mermaid
flowchart LR
A[What you said]-->B[MiniLM on 4 threads]
B-->C[Vector]
C-->D[Compared with 12,519 skill lines]
```

**Caption:** The model stays the same. Only the threads it uses change.

In scope: the threads MiniLM uses, the CPU time it takes, and that the ranking stays the same. Not covered: how good MiniLM is. Everything runs on this computer.

## Decisions

- **How many threads?** One thread is cheapest, and eight are fastest. Four without spinning took 9% longer than now on 512 lines and used 63% less CPU time. The plan assumes four.
- **Should `scores()` move to SIMD now?** Its share of the time isn't measured. The plan assumes measuring first.

# Entrypoints

## 1. `embed(texts)` → [`embed`](../../../engine/embed/index.ts)

- **Description:** Turns each text into a vector that captures its meaning.

### Invariants

<details>
<summary>Embedding uses at most four threads, and they sleep when there is no work.</summary>

```mermaid
flowchart LR
A[No work]-->|now|B[8 threads spin]
A-->|planned|C[4 threads sleep]
```

**Caption:** Waiting threads stop using the CPU, which is where most of the saving comes from.

**Tests**

<details>
<summary>Scenario: Embedding 512 lines</summary>

```gherkin
@integration @planned
Scenario: Embedding 512 lines
  Given 512 lines on a Ryzen 9 8945HS
  When  they are embedded
  Then  it takes at most 3 CPU-seconds and 1.2 seconds
```

</details>

</details>

<details>
<summary>The same text ranks the same skills as before the change.</summary>

```mermaid
flowchart LR
A[Same line]-->B[Ranking before]
A-->C[Ranking after]
B---|same five, same order|C
```

**Caption:** A faster setting that changes who speaks counts as a failure.

**Tests**

<details>
<summary>Scenario: A fixed set of lines</summary>

```gherkin
@integration @planned
Scenario: A fixed set of lines
  Given 50 saved lines and the five skills each one ranks first today
  When  they are ranked with the new settings
  Then  each line has the same five skills in the same order
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Embedding

**Vector**:
384 numbers that stand for a text's meaning.

**Spinning**:
A thread that checks for work over and over instead of sleeping.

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

- One text has one **vector**.

## Flagged ambiguities

- None found.

## Trusted Computing Base

**ONNX Runtime** *(assumed)*:
It runs MiniLM correctly at any thread count. → [`index.ts`](../../../engine/embed/index.ts)

</details>
