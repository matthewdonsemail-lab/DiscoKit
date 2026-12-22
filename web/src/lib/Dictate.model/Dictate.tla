---- MODULE Dictate ----
\* Proposed pacing for live dictation. Standalone design: synth, no code yet.
\* One unit is 0.6 s of speech. Idealizations: every send gets a reply; the server is already up.
EXTENDS Naturals
CONSTANTS Stretch, MaxSaid
VARIABLES said, from, last, sending, heard, covered, stopped
vars == <<said, from, last, sending, heard, covered, stopped>>
Len == said - from
\* Send when the stretch grew by a quarter since the last send, or is long enough to lock in.
Due == Len > last /\ (4 * Len >= 5 * last \/ Len >= Stretch)

Init == said = 0 /\ from = 0 /\ last = 0 /\ sending = 0 /\ heard = 0 /\ covered = 0 /\ stopped = FALSE
Talk == /\ ~stopped /\ said < MaxSaid /\ ~(sending = 0 /\ Due) /\ said' = said + 1
        /\ UNCHANGED <<from, last, sending, heard, covered, stopped>>
Send == /\ sending = 0 /\ ~stopped /\ Due /\ sending' = Len /\ last' = Len /\ heard' = heard + Len
        /\ UNCHANGED <<said, from, covered, stopped>>
Reply == /\ sending > 0 /\ covered' = from + sending /\ sending' = 0
         /\ IF sending >= Stretch THEN from' = from + sending /\ last' = 0 ELSE UNCHANGED <<from, last>>
         /\ UNCHANGED <<said, heard, stopped>>
Stop == /\ ~stopped /\ stopped' = TRUE /\ UNCHANGED <<said, from, last, sending, heard, covered>>
\* After stopping, whatever hasn't been heard is sent once.
Finish == /\ stopped /\ sending = 0 /\ covered < said /\ sending' = Len /\ last' = Len /\ heard' = heard + Len
          /\ UNCHANGED <<said, from, covered, stopped>>
Next == Talk \/ Send \/ Reply \/ Stop \/ Finish
Spec == Init /\ [][Next]_vars /\ WF_vars(Send) /\ WF_vars(Reply) /\ WF_vars(Finish)
====
