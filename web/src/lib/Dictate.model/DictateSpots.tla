---- MODULE DictateSpots ----
EXTENDS Dictate
Finished == stopped /\ sending = 0 /\ covered = said
\* Twelve seconds of speech (20 units) costs at most 60 seconds of processing (100 units).
spot_twelve_seconds_costs_sixty == (Finished /\ said = 20) => heard <= 100
\* One short word (one unit) is heard once.
spot_one_word_heard_once == (Finished /\ said = 1) => heard = 1
====
