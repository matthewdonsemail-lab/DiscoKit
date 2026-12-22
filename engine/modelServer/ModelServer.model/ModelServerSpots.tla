---- MODULE ModelServerSpots ----
EXTENDS ModelServer
CONSTANTS game1, game2
\* Two games asking for a line at the same moment share one loaded model.
spot_two_games_share_one_copy == (client[game1] = "sent" /\ client[game2] = "sent") => loaded = 1
\* With the game open and no line asked for, no model is loaded.
spot_open_game_loads_nothing == (client[game1] = "quiet" /\ client[game2] = "quiet") => loaded = 0
====
