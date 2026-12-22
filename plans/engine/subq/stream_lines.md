Status: draft

# Streamed lines Specification

| Author(s) | Tags |
| --- | --- |
| matthewdonsemail-lab | `performance`, `subq`, `streaming` |

# Summary

- **What it does:** shows and speaks each line the moment SubQ finishes it, while SubQ is still writing the next.
- **Entrypoints:**
  - `streamLines()` → `engine/subq/lines.ts`: Shows each line of a reply as soon as it's written.

[Plan](__plan__.md) · [Research](../../../research/engine/subq/stream_lines.md) · [Proof strategy](../../../research/engine/subq/stream_lines.md#proof-strategy)

```mermaid
flowchart LR
A[SubQ writes line 1]-->B[Line 1 on the page]
B-->C[Its voice is made]
A-->D[SubQ writes line 2]
D-->E[Line 2 on the page]
```

**Caption:** Before, no line was shown until SubQ had written them all.

In scope: reading a streamed reply, showing its lines, asking again when it breaks, and the cache key every request carries. Used by the game on a computer and on the web. Not covered: what SubQ writes and how fast it writes it. When SubQ looks things up in the same pass as writing (the opening), its lines still come together at the end.

## Decisions

- **What happens to a line already shown when the reply then breaks?** It stands, and the rest is asked for again. Taking it back would unsay something already heard. *(assumed)*
- **Which cache key?** One made from the first message of a request, so all requests that start with the same long text share it. *(assumed)*
- **Should SubQ reason less (`reasoning_effort: "low"`)?** Not changed. It could make the replies worse, so it needs a side by side first.

# Entrypoints

## 1. `streamLines()` → [`lines.ts`](../../../engine/subq/lines.ts)

- **Description:** Shows each line of a reply as soon as it's written.

### Formal Model

<details>
<summary>Formal model</summary>

[`LinesSpec.tla`](../../../engine/subq/Lines.model/LinesSpec.tla)

```tla
\* Every line is shown at most once, in the order it was written.
OnceInOrder == shown = UpTo(Len(shown))
\* A line that has been shown is never taken back.
NeverTakenBack == [][Len(shown') >= Len(shown) /\ SubSeq(shown', 1, Len(shown)) = shown]_vars
\* A finished reply has shown all of its lines.
AllShown == state = "done" => shown = UpTo(Total)
\* The turn is an error only when no line was shown.
ErrorOnlyIfSilent == state = "error" => shown = <<>>
\* Every reply ends, after two tries at most.
Ends == <>(state # "writing")
```

</details>

### Invariants

<details>
<summary>Every line is shown at most once, in the order it was written.</summary>

```mermaid
flowchart LR
A[Reply 1: lines 1, 2, then it breaks]-->B[Lines 1 and 2 on the page]
B-->C[Reply 2: lines 1, 2, 3]
C-->|only line 3|D[Lines 1, 2, 3 on the page]
```

**Caption:** The second reply starts over, but only what is new is shown.

**Formal model**

[`LinesSpec.tla:3-4`](../../../engine/subq/Lines.model/LinesSpec.tla#L3-L4)

```tla
\* Every line is shown at most once, in the order it was written.
OnceInOrder == shown = UpTo(Len(shown))
```

**Tests**

<details>
<summary>Scenario: A reply cut off after two lines</summary>

```gherkin
@test @checked @a_reply_cut_off_after_two_lines
Scenario: A reply cut off after two lines
  Given SubQ has written two of three lines and the connection drops
  When  the whole reply is asked for again and arrives
  Then  the page has lines 1, 2 and 3, once each
```

</details>

</details>

<details>
<summary>A line that has been shown is never taken back.</summary>

```mermaid
flowchart LR
A[Line 1 shown and spoken]-->|reply breaks|B[Line 1 stays]
```

**Caption:** A line may already have been heard, so it stands.

**Formal model**

[`LinesSpec.tla:5-6`](../../../engine/subq/Lines.model/LinesSpec.tla#L5-L6)

```tla
\* A line that has been shown is never taken back.
NeverTakenBack == [][Len(shown') >= Len(shown) /\ SubSeq(shown', 1, Len(shown)) = shown]_vars
```

**Tests**

<details>
<summary>Scenario: Cut off twice</summary>

```gherkin
@test @checked @cut_off_twice
Scenario: Cut off twice
  Given both replies break after line 1
  When  the turn ends
  Then  line 1 is still there and the turn is not an error
```

</details>

</details>

<details>
<summary>A finished reply has shown all of its lines.</summary>

```mermaid
flowchart LR
A[A slip in line 3]-->B[Lines 1 and 2 shown at once]
B-->|reply ends, slip mended|C[Line 3 shown]
```

**Caption:** A slip in the JSON only delays the lines after it.

**Formal model**

[`LinesSpec.tla:7-8`](../../../engine/subq/Lines.model/LinesSpec.tla#L7-L8)

```tla
\* A finished reply has shown all of its lines.
AllShown == state = "done" => shown = UpTo(Total)
```

**Tests**

<details>
<summary>Scenario: A slip in the JSON</summary>

```gherkin
@test @checked @a_slip_in_the_json
Scenario: A slip in the JSON
  Given the third line has a stray comma
  When  the reply is complete
  Then  all three lines are shown and nothing is asked again
```

</details>

</details>

<details>
<summary>The turn is an error only when no line was shown.</summary>

```mermaid
flowchart LR
A[Two unreadable replies]-->B{Any line shown?}
B-->|no|C[Error, your message goes back in the box]
B-->|yes|D[The lines stand, no options]
```

**Caption:** You are only asked to send it again when nothing came back.

**Formal model**

[`LinesSpec.tla:9-10`](../../../engine/subq/Lines.model/LinesSpec.tla#L9-L10)

```tla
\* The turn is an error only when no line was shown.
ErrorOnlyIfSilent == state = "error" => shown = <<>>
```

**Tests**

<details>
<summary>Scenario: Nothing readable twice</summary>

```gherkin
@test @checked @nothing_readable_twice
Scenario: Nothing readable twice
  Given neither reply is JSON
  When  the turn ends
  Then  it is an error and no line was shown
```

</details>

</details>

<details>
<summary>Every reply ends, after two tries at most.</summary>

```mermaid
flowchart LR
A[Ask]-->|breaks|B[Ask once more]
B-->|breaks|C[Stop]
```

**Caption:** A broken reply is never asked for a third time.

**Formal model**

[`LinesSpec.tla:11-12`](../../../engine/subq/Lines.model/LinesSpec.tla#L11-L12)

```tla
\* Every reply ends, after two tries at most.
Ends == <>(state # "writing")
```

**Tests**

<details>
<summary>Scenario: Two tries</summary>

```gherkin
@test @checked @two_tries
Scenario: Two tries
  Given the first reply breaks
  When  the second one breaks too
  Then  SubQ is not asked again
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

**shown**: The lines on the page, in order.

**slip**: A mistake in the reply's JSON. Often it can be mended once the whole reply is in.

**vars**: Every variable of the model together.

## Trusted Computing Base

**SubQ repeats the lines already said** *(assumed)*: When asked again it is told to begin with them word for word. If it words them differently, the lines after them may not follow on perfectly. → [`lines.ts`](../../../engine/subq/lines.ts)

**`[DONE]`** *(assumed)*: SubQ ends every complete stream with it, as its documentation says. → [`stream.ts`](../../../engine/subq/stream.ts)

</details>
