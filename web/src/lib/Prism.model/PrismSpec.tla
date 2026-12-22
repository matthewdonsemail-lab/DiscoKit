---- MODULE PrismSpec ----
EXTENDS Prism
\* Nothing is drawn while the painting is covered, hidden, out of focus or gone.
NoWastedFrames == [][drew' => Allowed]_vars
\* Two drawn frames are always at least the set gap apart.
FrameGap == [][drew' => since >= Gap]_vars
\* The gap counter restarts with every drawn frame.
GapCounts == [][drew' => since' = 1]_vars
\* At most the set number of pictures is held or being loaded.
BoundedPictures == mounted => Cardinality(held \cup loading) <= MaxHeld
\* A picture on screen is never dropped from memory.
ShownStaysLoaded == shown \subseteq held
\* After the painting is taken down, it holds no pictures, even one that arrives late.
NothingLeftBehind == ~mounted => held = {}
\* Whenever the painting can be seen, it draws again.
AlwaysWakes == Allowed ~> (drew \/ ~Allowed)
====
