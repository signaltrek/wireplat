# How Wireplat ranks antennas

1. **Fit.** Each leg of a wire finds its own direction and slope, from 15 to 60 degrees below level. If it still does not fit, up to 35% of its end hangs down or turns level. If that fails too, a finer search allows 12 degrees and 45%. The angle between legs stays at 60 degrees or more. A wire between two supports may sit anywhere along the line, with each end hanging by a different amount. A vertical too tall for its support has its top bent over, up to 60% of the wire. Wires may cross the house if they clear the roof peak by 4 ft; within 8 ft of a support on the house they only need to stay above that support's own level. An antenna is called a poor fit only when no shape of it works, with the obstacle found by lifting one limit at a time. Support moves of up to 40 ft are searched for ones that would fit.
   End-fed wires start at a low feedpoint, rise to a support and carry on past it, or run between two supports. Upright loops hang from one support as a triangle, no flatter than 0.2 of the wire length, or between two as a rectangle. Level loops need three or four supports. A fan has the main band and one or two others; 15 m is left out beside 40 m, which already covers it.
2. **Tune.** A bounded search of at most six solves a band sets each resonant length, within 7% of the starting value. Off-center-fed dipoles and end-fed half-waves are tried at four lengths, keeping the one with the lowest SWR across the wanted bands. A G5RV type is tried at its published wire lengths with five lengths of ladder line. A fan is tuned one wire at a time, twice. Random wires are not tuned.
3. **Screen.** Each candidate is solved on every wanted band. A band counts as covered only if feedline loss is 3 dB or less and the SWR at the radio is within reach: 2:1 directly, 3:1 with a built-in tuner, 10:1 with a wide-range tuner. From 10:1 to 100:1 with a wide-range tuner counts 60% and is labelled hard to match.
4. **Rank.** Five criteria, each 0 to 1, combined as a weighted average.
5. **Check.** The top candidates go through the numerical gates, two more ground types and an SWR sweep. Their results replace the screening values, and the ranking is repeated.

| Criterion | Score |
| --- | --- |
| Band coverage | Share of wanted bands covered; the main band counts double |
| Signal | Average over covered bands of 1 minus (dB behind the best candidate on that band, divided by 8) |
| Easy to put up | 1 minus (effort minus 1) / 4. Effort is supports, plus 0.5 per tie-off, 0.5 per radial, 0.5 for a counterpoise, 1 for ladder line to the station, 0.5 for a G5RV type's, 0.5 per bent end |
| Little to buy | 1 minus items to buy / 3 |
| Hard to see | 1 minus 0.8 times wire length, divided by the longest candidate's |

Gain by goal, after line loss: DX uses 5 to 25 degrees elevation, averaged over azimuth or within 20 degrees of a chosen direction. Regional uses 45 degrees and up. "A bit of both" averages the two in dB.

Up to six antennas are listed, one per type: all half-wave dipoles for one band count as one type. A random wire length that was asked for is always listed if it works on any band.

The tuner limits, the 3 dB loss limit, the 8 dB scale and the effort points are design choices, not physics. They are in `src/planner.ts` and `src/candidates.ts`.

The guess test ranks the listed antennas again with the same scores and weights, one wrong guess at a time. A change of 1 dB is treated as the smallest worth mentioning.

Coax used after ladder line is the type chosen on the form. Too much voltage on it is a warning and does not change the ranking.

An antenna already up is compared, never ranked. The difference shown is gain for the chosen goal after line loss, suggestion minus existing.
