---- MODULE DictateSpec ----
EXTENDS Dictate
\* Parakeet never processes more than five times the speech that was said.
BoundedWork == heard <= 5 * said
\* After stopping, every bit of speech has been heard.
NothingLost == stopped ~> (covered = said)
====
