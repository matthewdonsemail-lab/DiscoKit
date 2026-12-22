Status: draft

# Painting Specification

| Author(s) | Tags |
| --- | --- |
| matthewdonsemail-lab | `performance`, `gpu`, `webgl`, `memory` |

# Summary

- **What it does:** draws the moving painting behind the game without keeping the GPU busy for nothing.
- **Entrypoints:**
  - `mountPrism(canvas, onReady, opts)` → `mountPrism`: Runs the moving painting on a canvas until it is taken down.

[Plan](__plan__.md) · [Research](../../../../research/web/lib/prism/mount_prism.md) · [Proof strategy](../../../../research/web/lib/prism/mount_prism.md#proof-strategy) · [Issue](https://github.com/matthewdonsemail-lab/DiscoKit/issues/2)

```mermaid
flowchart LR
A[Screen refresh]-->B{Can it be seen?}
B-->|no|C[Stop until something changes]
B-->|yes|D{1/30 s passed?}
D-->|no|E[Skip]
D-->|yes|F[Draw]
```

**Caption:** A refresh only leads to a drawing when someone can see it and enough time has passed.

In scope: when the painting draws, how much it costs, and which portraits it holds. The sign-in's sliding cards share the same drawing loop. Not covered: the check haze, which wasn't measured. The painting reads only the game's own pictures.

## Decisions

- **Should the painting freeze when you click into another window?** Freezing saves the most, but on a second screen you would see it stand still. Still open: freeze or keep moving? Until someone answers, the plan assumes it freezes on its last frame.
- **How smooth should it be?** The plan assumes at most 30 frames a second, because the motion is a slow drift.
- **How many portraits stay loaded?** Three are on screen. The plan assumes six, so the next ones are ready.
- **Can it look slightly different?** The smooth parts are now drawn at a quarter of the width and height. All 24 portraits came out within 1.6 brightness steps in 255 of the old version on average. Still open: is that close enough? Until someone answers, the plan assumes it is.

# Entrypoints

## 1. `mountPrism(canvas, onReady, opts)` → [`mountPrism`](../../../../web/src/lib/prism.ts)

- **Description:** Runs the moving painting on a canvas until it is taken down.

### Formal Model

<details>
<summary>Formal model</summary>

[`PrismSpec.tla`](../../../../web/src/lib/Prism.model/PrismSpec.tla)

```tla
\* Nothing is drawn while the painting is covered, hidden, out of focus or gone.
NoWastedFrames == [][drew' => Allowed]_vars
\* Two drawn frames are always at least the set gap apart.
FrameGap == [][drew' => since >= Gap]_vars
\* Whenever the painting can be seen, it draws again.
AlwaysWakes == Allowed ~> (drew \/ ~Allowed)
\* At most the set number of pictures is held or being loaded.
BoundedPictures == mounted => Cardinality(held \cup loading) <= MaxHeld
\* A picture on screen is never dropped from memory.
ShownStaysLoaded == shown \subseteq held
\* After the painting is taken down, it holds no pictures, even one that arrives late.
NothingLeftBehind == ~mounted => held = {}
```

</details>

### Invariants

<details>
<summary>Nothing is drawn while the painting is covered, hidden, out of focus or gone.</summary>

```mermaid
flowchart LR
A[Seen]-->|draws|A
A-->|covered, hidden or out of focus|B[Draws nothing]
B-->|seen again|A
```

**Caption:** Only a painting someone can see draws.

**Formal model**

[`PrismSpec.tla:3-4`](../../../../web/src/lib/Prism.model/PrismSpec.tla#L3-L4)

```tla
\* Nothing is drawn while the painting is covered, hidden, out of focus or gone.
NoWastedFrames == [][drew' => Allowed]_vars
```

**Tests**

<details>
<summary>Scenario: A panel covers the painting</summary>

```gherkin
@test @checked @spot_covered_draws_nothing
Scenario: A panel covers the painting
  Given the painting is drawing
  When  a panel covers it
  Then  no refresh draws while it is covered
```

</details>

Still open: should it freeze when the window loses focus? Until someone answers, the plan assumes it does.

</details>

<details>
<summary>Two drawn frames are always at least the set gap apart.</summary>

```mermaid
flowchart LR
A[Refresh 1: draw]-->B[Refreshes 2 to 5: skip]
B-->C[Refresh 6: draw]
```

**Caption:** On a 144 Hz screen one refresh in five draws, which is 28.8 frames a second.

**Formal model**

[`PrismSpec.tla:5-6`](../../../../web/src/lib/Prism.model/PrismSpec.tla#L5-L6)

```tla
\* Two drawn frames are always at least the set gap apart.
FrameGap == [][drew' => since >= Gap]_vars
```

**Tests**

<details>
<summary>Scenario: A 144 Hz screen</summary>

```gherkin
@test @checked @spot_five_refreshes_apart
Scenario: A 144 Hz screen
  Given a gap of five refreshes
  When  a frame is drawn
  Then  at least four refreshes since the last one drew nothing
```

</details>

</details>

<details>
<summary>Whenever the painting can be seen, it draws again.</summary>

```mermaid
flowchart LR
A[Panel covers it]-->B[Loop stops]
B-->|panel closes|C[Loop wakes]
C-->D[Draws]
```

**Caption:** Stopping the loop is only safe if every way back starts it again.

**Formal model**

[`PrismSpec.tla:15-16`](../../../../web/src/lib/Prism.model/PrismSpec.tla#L15-L16)

```tla
\* Whenever the painting can be seen, it draws again.
AlwaysWakes == Allowed ~> (drew \/ ~Allowed)
```

**Tests**

<details>
<summary>Scenario: Closing a panel</summary>

```gherkin
@test @checked @closing_a_panel
Scenario: Closing a panel
  Given a panel covered the painting for a minute
  When  the panel closes
  Then  the painting moves again within a tenth of a second
```

</details>

</details>

<details>
<summary>At most the set number of pictures is held or being loaded.</summary>

```mermaid
flowchart LR
A[6 portraits held]-->|a 7th is wanted|B[Drop one not on screen]
B-->C[Load the 7th]
```

**Caption:** Pictures still loading count too, so a burst of speakers cannot go over.

**Formal model**

[`PrismSpec.tla:9-10`](../../../../web/src/lib/Prism.model/PrismSpec.tla#L9-L10)

```tla
\* At most the set number of pictures is held or being loaded.
BoundedPictures == mounted => Cardinality(held \cup loading) <= MaxHeld
```

**Tests**

<details>
<summary>Scenario: Every skill speaks in turn</summary>

```gherkin
@test @checked @every_skill_speaks_in_turn
Scenario: Every skill speaks in turn
  Given a limit of six portraits
  When  all 24 skills speak one after another
  Then  the painting never holds more than six
```

</details>

</details>

<details>
<summary>A picture on screen is never dropped from memory.</summary>

```mermaid
flowchart LR
A[3 on screen]-->B[Always kept]
C[3 spare]-->D[May be dropped]
```

**Caption:** Only the spare pictures make room for a new one.

**Formal model**

[`PrismSpec.tla:11-12`](../../../../web/src/lib/Prism.model/PrismSpec.tla#L11-L12)

```tla
\* A picture on screen is never dropped from memory.
ShownStaysLoaded == shown \subseteq held
```

**Tests**

<details>
<summary>Scenario: A seventh portrait</summary>

```gherkin
@test @checked @a_seventh_portrait
Scenario: A seventh portrait
  Given three portraits on screen and three spare
  When  a seventh is wanted
  Then  a spare one is dropped and the three on screen stay
```

</details>

</details>

<details>
<summary>After the painting is taken down, it holds no pictures, even one that arrives late.</summary>

```mermaid
flowchart LR
A[Taken down]-->B[All pictures freed]
B-->|late picture arrives|C[Thrown away]
```

**Caption:** A download that ends after the painting is gone must not bring memory back.

**Formal model**

[`PrismSpec.tla:13-14`](../../../../web/src/lib/Prism.model/PrismSpec.tla#L13-L14)

```tla
\* After the painting is taken down, it holds no pictures, even one that arrives late.
NothingLeftBehind == ~mounted => held = {}
```

**Tests**

<details>
<summary>Scenario: A late portrait</summary>

```gherkin
@test @checked @spot_late_portrait_is_thrown_away
Scenario: A late portrait
  Given Logic's portrait is loading and the painting has been taken down
  When  the portrait arrives
  Then  it is not kept
```

</details>

</details>

<details>
<summary>The sign-in painting uses at most 20% of a Radeon 780M in a 1024×768 window.</summary>

```mermaid
flowchart LR
A[Before: 71%]-->B[Now: 13%]
```

**Caption:** 71% was measured before the change. After it, the same screen used 13%.

**Tests**

<details>
<summary>Scenario: The sign-in screen</summary>

```gherkin
@integration @checked
Scenario: The sign-in screen
  Given the sign-in screen in a 1024×768 window on a Radeon 780M
  When  GPU load is sampled for 10 seconds
  Then  the average is at most 20%
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Drawing

**Allowed**:
The painting is on the page, uncovered, visible and in the focused window.

**drew**:
Whether the last step drew a frame.

**since**:
How many screen refreshes have passed since the last drawn frame.

**Gap**:
The fewest refreshes between two drawn frames.

**mounted**:
The painting is on the page.

**vars**:
Every variable of the model together.

## Pictures

**held**:
The pictures in GPU memory.

**loading**:
The pictures on their way.

**shown**:
The pictures on screen.

**MaxHeld**:
The most pictures allowed in memory.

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

- Every **shown** picture is **held**.
- A picture is **loading** before it is **held**.

## Flagged ambiguities

- "Hidden" meant both covered by a panel and in a background tab. Settled: covered is the first, hidden is the second.

## Trusted Computing Base

**The browser's refresh** *(assumed)*:
`requestAnimationFrame` runs once per screen refresh while the page is visible. → [`prism.ts`](../../../../web/src/lib/prism.ts)

**`dispose()`** *(assumed)*:
three.js frees the GPU memory of what it is called on. → [`prism.ts`](../../../../web/src/lib/prism.ts)

</details>
