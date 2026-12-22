---- MODULE LinesSpec ----
EXTENDS Lines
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
====
