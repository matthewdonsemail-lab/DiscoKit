---- MODULE ModelServerSpec ----
EXTENDS ModelServer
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
====
