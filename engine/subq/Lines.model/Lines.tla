---- MODULE Lines ----
\* One written reply (engine/subq/lines.ts): its lines go to the page as they are finished, and a
\* reply that breaks is asked for once more. Follows streamLines, by hand.
\* Idealizations: a line is a number; the second reply repeats the lines already said, as it is
\* told to; a break (the stream cut, or JSON past mending) can come at any moment.
EXTENDS Naturals, Sequences
CONSTANT Total
VARIABLES state, try, got, clean, shown
vars == <<state, try, got, clean, shown>>
UpTo(n) == [i \in 1..n |-> i]

Init == state = "writing" /\ try = 1 /\ got = 0 /\ clean = TRUE /\ shown = <<>>

\* SubQ finishes a line. Until a slip in the JSON it goes straight to the page, unless the first
\* reply already put it there.
Line == /\ state = "writing" /\ got < Total /\ got' = got + 1
        /\ shown' = IF clean /\ got + 1 > Len(shown) THEN Append(shown, got + 1) ELSE shown
        /\ UNCHANGED <<state, try, clean>>
\* A slip: nothing more is read as it arrives; the whole reply is read at the end.
Slip == /\ state = "writing" /\ clean /\ clean' = FALSE /\ UNCHANGED <<state, try, got, shown>>
\* The whole reply is in and reads (mended if need be): the lines not yet shown follow.
Whole == /\ state = "writing" /\ got = Total /\ state' = "done" /\ shown' = UpTo(Total)
         /\ UNCHANGED <<try, got, clean>>
Breaks == /\ state = "writing"
          /\ IF try = 1 THEN state' = "writing" /\ try' = 2 /\ got' = 0 /\ clean' = TRUE
             ELSE /\ state' = IF shown = <<>> THEN "error" ELSE "kept"
                  /\ UNCHANGED <<try, got, clean>>
          /\ UNCHANGED shown
Rest == state # "writing" /\ UNCHANGED vars
Next == Line \/ Slip \/ Whole \/ Breaks \/ Rest
Spec == Init /\ [][Next]_vars /\ WF_vars(Line) /\ WF_vars(Whole)
====
