---- MODULE ModelServer ----
\* Proposed lifetime of a local model server (Pocket TTS, Parakeet): started on first use,
\* one copy at a time, stopped when idle. Standalone design: every line is synth, no code yet.
\* Idealizations: each client asks once; time is the order of events, so "idle" can fire whenever
\* nothing is in flight; crashes and badly timed stops together happen at most MaxLosses times.
EXTENDS Naturals, FiniteSets
CONSTANTS Clients, MaxLosses
VARIABLES client, launchers, server, loaded, inflight, losses, why
vars == <<client, launchers, server, loaded, inflight, losses, why>>

Init == /\ client = [c \in Clients |-> "quiet"]
        /\ launchers = 0 /\ server = "off" /\ loaded = 0
        /\ inflight = {} /\ losses = 0 /\ why = "none"

Ask(c) == /\ client[c] = "quiet" /\ client' = [client EXCEPT ![c] = "checking"]
          /\ UNCHANGED <<launchers, server, loaded, inflight, losses, why>>
CheckUp(c) == /\ client[c] \in {"checking", "waiting"} /\ server = "ready"
              /\ client' = [client EXCEPT ![c] = "checked"]
              /\ UNCHANGED <<launchers, server, loaded, inflight, losses, why>>
\* Not up: launch one and wait. Two games can both do this.
CheckDown(c) == /\ client[c] = "checking" /\ server # "ready"
                /\ client' = [client EXCEPT ![c] = "waiting"] /\ launchers' = launchers + 1
                /\ UNCHANGED <<server, loaded, inflight, losses, why>>
\* The wait ran out and nothing is coming: look again.
WaitEnds(c) == /\ client[c] = "waiting" /\ server = "off" /\ launchers = 0
               /\ client' = [client EXCEPT ![c] = "checking"]
               /\ UNCHANGED <<launchers, server, loaded, inflight, losses, why>>
\* A launcher takes the port before it loads the model; if the port is taken it exits.
Bind == /\ launchers > 0 /\ server = "off"
        /\ launchers' = launchers - 1 /\ server' = "loading" /\ loaded' = loaded + 1
        /\ UNCHANGED <<client, inflight, losses, why>>
BindRefused == /\ launchers > 0 /\ server # "off" /\ launchers' = launchers - 1
               /\ UNCHANGED <<client, server, loaded, inflight, losses, why>>
Loaded == /\ server = "loading" /\ server' = "ready"
          /\ UNCHANGED <<client, launchers, loaded, inflight, losses, why>>
Send(c) == /\ client[c] = "checked" /\ server = "ready"
           /\ client' = [client EXCEPT ![c] = "sent"] /\ inflight' = inflight \cup {c}
           /\ UNCHANGED <<launchers, server, loaded, losses, why>>
\* It stopped between the check and the send: start again.
SendRefused(c) == /\ client[c] = "checked" /\ server # "ready"
                  /\ client' = [client EXCEPT ![c] = "checking"]
                  /\ UNCHANGED <<launchers, server, loaded, inflight, losses, why>>
Answer(c) == /\ c \in inflight /\ server = "ready"
             /\ client' = [client EXCEPT ![c] = "answered"] /\ inflight' = inflight \ {c}
             /\ UNCHANGED <<launchers, server, loaded, losses, why>>
Off(reason) == /\ server' = "off" /\ loaded' = loaded - 1 /\ why' = reason
Expecting == \E c \in Clients : client[c] \in {"checked", "waiting"}
IdleStop == /\ server = "ready" /\ inflight = {} /\ ~Expecting /\ Off("idle")
            /\ UNCHANGED <<client, launchers, inflight, losses>>
\* The idle stop lands just as someone is about to send.
UntimelyStop == /\ server = "ready" /\ inflight = {} /\ Expecting /\ losses < MaxLosses
                /\ Off("idle") /\ losses' = losses + 1
                /\ UNCHANGED <<client, launchers, inflight>>
Crash == /\ server \in {"loading", "ready"} /\ losses < MaxLosses
         /\ Off("crash") /\ losses' = losses + 1 /\ inflight' = {}
         /\ client' = [c \in Clients |-> IF c \in inflight THEN "checking" ELSE client[c]]
         /\ UNCHANGED launchers
Rest == /\ server = "off" /\ launchers = 0
        /\ \A c \in Clients : client[c] \in {"quiet", "answered"} /\ UNCHANGED vars

Next == \/ \E c \in Clients : \/ Ask(c) \/ CheckUp(c) \/ CheckDown(c) \/ WaitEnds(c)
                              \/ Send(c) \/ SendRefused(c) \/ Answer(c)
        \/ Bind \/ BindRefused \/ Loaded \/ IdleStop \/ UntimelyStop \/ Crash \/ Rest
Fair == /\ \A c \in Clients : /\ WF_vars(CheckUp(c)) /\ WF_vars(CheckDown(c)) /\ WF_vars(WaitEnds(c))
                              /\ WF_vars(Send(c)) /\ WF_vars(SendRefused(c)) /\ WF_vars(Answer(c))
        /\ WF_vars(Bind) /\ WF_vars(BindRefused) /\ WF_vars(Loaded) /\ WF_vars(IdleStop)
Spec == Init /\ [][Next]_vars /\ Fair
====
