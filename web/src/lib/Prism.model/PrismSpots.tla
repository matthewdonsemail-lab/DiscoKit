---- MODULE PrismSpots ----
EXTENDS Prism
CONSTANTS logic, drama, empathy
\* While a panel covers the painting, no refresh draws.
spot_covered_draws_nothing == [][covered' => ~drew']_vars
\* Logic's portrait arrives after the painting is gone: it isn't kept.
spot_late_portrait_is_thrown_away == [][(~mounted /\ logic \in loading /\ logic \notin loading') => logic \notin held']_vars
\* On a 144 Hz screen, a drawn frame is followed by at least four refreshes that don't draw.
spot_five_refreshes_apart == [][drew' => since = 5]_vars
====
