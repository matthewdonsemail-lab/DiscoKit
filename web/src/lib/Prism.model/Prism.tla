---- MODULE Prism ----
\* Proposed drawing loop and picture memory for the painting. A design check: the code is prism.ts, drawLoop.ts and pictures.ts.
\* Idealizations: a display refresh is one Tick; Gap refreshes is the shortest time between two
\* drawn frames; what a frame looks like is outside the model.
EXTENDS Naturals, FiniteSets
CONSTANTS Pictures, Slots, MaxHeld, Gap
VARIABLES mounted, covered, hidden, focused, scheduled, since, drew, shown, held, loading
vars == <<mounted, covered, hidden, focused, scheduled, since, drew, shown, held, loading>>
view == <<covered, hidden, focused>>
pics == <<shown, held, loading>>

Allowed == mounted /\ ~covered /\ ~hidden /\ focused
Init == /\ mounted = TRUE /\ covered = FALSE /\ hidden = FALSE /\ focused = TRUE
        /\ scheduled = TRUE /\ since = Gap /\ drew = FALSE
        /\ shown = {} /\ held = {} /\ loading = {}

\* A display refresh. The loop draws if enough refreshes passed, and stops itself when not allowed.
Tick == /\ since' = IF scheduled /\ Allowed /\ since >= Gap THEN 1 ELSE IF since < Gap THEN since + 1 ELSE since
        /\ drew' = (scheduled /\ Allowed /\ since >= Gap)
        /\ scheduled' = (scheduled /\ Allowed)
        /\ UNCHANGED <<mounted, view, pics>>
\* Any change to what the player can see wakes the loop if it may draw again.
Change(c, h, f) == /\ covered' = c /\ hidden' = h /\ focused' = f /\ view' # view
                   /\ scheduled' = (scheduled \/ (mounted /\ ~c /\ ~h /\ f))
                   /\ drew' = FALSE /\ UNCHANGED <<mounted, since, pics>>
\* A picture is wanted. Make room first, but never by dropping one that's on screen.
Want(p) == /\ mounted /\ p \notin held \cup loading
           /\ \E drop \in SUBSET (held \ shown) :
                /\ Cardinality((held \ drop) \cup loading) < MaxHeld
                /\ held' = held \ drop
           /\ loading' = loading \cup {p} /\ drew' = FALSE
           /\ UNCHANGED <<mounted, view, scheduled, since, shown>>
\* It arrives. After unmounting it's thrown away.
Arrive(p) == /\ p \in loading /\ loading' = loading \ {p}
             /\ held' = IF mounted THEN held \cup {p} ELSE held
             /\ drew' = FALSE /\ UNCHANGED <<mounted, view, scheduled, since, shown>>
ShowPicture(p) == /\ mounted /\ p \in held \ shown
                  /\ \E out \in SUBSET shown : /\ Cardinality(shown \ out) < Slots
                                               /\ shown' = (shown \ out) \cup {p}
                  /\ drew' = FALSE /\ UNCHANGED <<mounted, view, scheduled, since, held, loading>>
Unmount == /\ mounted /\ mounted' = FALSE /\ scheduled' = FALSE /\ drew' = FALSE
           /\ shown' = {} /\ held' = {} /\ UNCHANGED <<view, since, loading>>

Next == \/ Tick \/ Unmount
        \/ \E c, h, f \in BOOLEAN : Change(c, h, f)
        \/ \E p \in Pictures : Want(p) \/ Arrive(p) \/ ShowPicture(p)
Spec == Init /\ [][Next]_vars /\ WF_vars(Tick) /\ \A p \in Pictures : WF_vars(Arrive(p))
====
