# Validation, version 0.10.0

| Test | Result |
| --- | --- |
| 370 models, including 66 bent or uneven wires, 42 off-center-fed dipoles, 30 end-fed wires, 24 fan dipoles, 42 loops and 16 inverted-Ls, against native nec2++ and the original Fortran | Within 0.13% impedance, 0.01 dB peak gain |
| Ground model against an exact integral sharing no code with NEC (96 cases) | Within 1% on radiation resistance |
| Average gain test, all models | Pass, limit 0.95 to 1.05 |
| Convergence when segments double | 313 pass, 56 pass as "sensitive", 1 fails |

**Sensitive** means impedance moves more than 5% but feedline loss moves less than 0.1 dB. They are long wires near a full-wave feedpoint, and end-fed wires on every band. Show their impedance as approximate. The one failure is a 20/15/10 m fan on 10 m, 0.12 dB against a limit of 0.10. The planner does not count a band that fails.

## What if, and how sure

- **What if** runs a second, complete plan. Each plan is tuned and passes the same checks on its own, and the two are then compared. Gains are not compared when the goal or direction differs.
- **The guess test** changes one thing at a time: every support 10% lower or higher, every wire 2% shorter or longer, very poor or very good soil. Nothing is tuned again.
- **When a support is lower,** the wire keeps its length and low ends stay where they are tied, so the slopes change. A test checks this on every type of antenna, on five lots.
- **Changes are measured on one mesh.** Each case is compared with the planned antenna at the same segment count, and the difference is added to the fully checked value. The nudged models pass the geometry checks but not the convergence check.
- **Scores keep their meaning.** With nothing nudged, the test gives the same scores as the plan. The two soil cases agree with the soil range in the band table within 0.12 dB.
- **What it leaves out:** two wrong guesses at once, wrong positions, feedline length, and anything the model leaves out.

As an independent check on one result, a 20 m inverted-V was solved alone from 30 to 70 ft. Its average low-angle gain rises 2.5 dB from 30 to 40 ft, 0.4 dB from 40 to 50 ft, and falls slightly above that. The planner's "a taller mast hardly helps here" is that effect.

## The same answer on every device

The hosting check on an iPhone found one delta loop 0.417% away from the reference in 0.8.0. The loop came to exactly 20.5 segments a side, and Safari's square roots and sines differ from Chrome's in about the sixteenth digit, so the two rounded it differently. Both models were sound, and the ranked plan was the same. From 0.8.1 such values are settled at the sixth decimal. A test skews every sine and root by one digit and requires the same segments on all 370 models and the same fit on all seven lots.

## New antennas in 0.7.0

- **Fan dipoles.** Joining several dipoles at one feed segment fails the average gain test by up to 27%, because NEC-2 mishandles wires meeting at a narrow angle. Each dipole gets its own feed instead, all driven with the same voltage, and the currents are added. That is what wiring them in parallel does. They hang 1 ft apart at the center, or 2 ft when the longest is for 80 or 60 m.
- **End-fed wires.** The feed sits between the wire and a counterpoise: 0.05 wavelengths for a half-wave, 13 or 29 ft for a random wire. A perfect choke is assumed. With "just the coax", the outside of the coax is modeled as a wire running straight to the station at feedpoint height, and it ends there. Coax on the ground is not modeled.
- **Transformer loss.** A 49:1 is assumed to lose 1 dB and a 9:1 to lose 0.5 dB into the load it is made for. The loss acts as a resistor across the winding, so a higher impedance loses more. Sources are in `docs/data-sources.md`. The 2:1 and 4:1 baluns are treated as perfect.
- **Loops.** Closed runs of wire. A metal mast through the middle is not modeled.
- **G5RV types.** The ladder line is ordinary feedline in the calculation. Trial lengths within 4% of the published size are compared.

A separate random search looked for end-fed wires and upright loops that the planner had wrongly refused on about 150 lots with a house and a tree. It found a way to run 1 of the 121 loops and none of the 29 random wires. The checks that no wire leaves the lot, touches a roof or breaks an obstacle rule cover the new shapes too.

Before 0.7.0, "it would fit if the mast were about N ft high" could name a height up to half a foot too low. The height named is now one that was tried.

## A feedline error found and fixed in 0.5.1

Earlier versions assumed a purely resistive line impedance, which shares loss equally between metal and insulation. At HF nearly all the loss is in the metal, so it follows the current. The error was small on ordinary lines, but reached several dB on a few feet of coax after ladder line at very high SWR. One case, 60 ft of window line and 10 ft of RG-8X on a 44 ft doublet at 7.12 MHz, read 7.3 dB and is 4.1 dB.

The corrected formula matches a piece-by-piece sum of the heat within 0.0001 dB on 400 random lines. It also reproduces the [AC6LA example](https://ac6la.com/swrloss.html) in which loss falls below the matched figure under about 55 ft.

## A bug found and fixed in nec2c

Testing bent wires exposed one case where nec2c disagreed with both references. In `somnec.c`, `evlua()` skips both integration paths when the path between the branch cuts is not used, while the Fortran continues at label 8. Some entries in the ground tables then have the wrong sign. It affects widely spaced parts of an antenna over more conductive ground, such as average soil on 80 m or seawater on any band. A misplaced parenthesis in `gshank()` also loosened its convergence test.

`engine/patches/somnec-ground-table.patch` fixes both. Across 7 ground types and 15 frequencies, the tables now match the Fortran to better than 0.1%. Before the fix, up to 216 of 1,068 entries were wrong. Versions 0.1.0 and 0.2.0 had this bug.

## The fit check, against an independent search

A separate random search, with its own clearance rules, looked for a way to run every antenna Wireplat said would not fit. The test used 300 lots with a 40 ft mast and a house.

| Version | Antennas called a poor fit | Wrong |
| --- | --- | --- |
| 0.3.0, first 150 lots | 585, of which 240 fit in another shape | 12 of the 14 the search could test |
| 0.4.0, all 300 lots | 404 | 0 of 5 the search could test |

The other 399 in 0.4.0 are raised radials with no straight run. The search does not cover those.

Version 0.5.0 added trees, no-wire areas and power lines to this test. Of 503 antennas it called a poor fit on the crowded lots, the search could test 38. It found a way to run 2 of them, both around a tree, so a very tight fit can still be missed.

Version 0.6.0 added irregular lots. On six-sided lots with a house, a tree, a no-wire area and a power line, it rejected 504 antennas. The search could test 79 of them and found a way to run none.

## Irregular lots and houses

A test on 160 lots with angled or L-shaped lines and an L-shaped house crosses every wire with every lot line, and checks every wire over the roof. A lot drawn as four corners gives exactly the same results as a plain rectangle.

## Voltage on the coax

The highest voltage on each line is taken from the same solution as its loss, and matches a piece-by-piece walk along the line within 0.2%. It is an RMS value at the power entered, with a perfectly matched tuner. Coax is flagged when it exceeds the rating of the one named product in `docs/data-sources.md`. Connectors, baluns and tuners have limits of their own, which are not checked.

## Things to avoid

A test on 200 random crowded lots checks every wire and support against rules written separately from the planner.

| Obstacle | Rule |
| --- | --- |
| Tree | Wires stay 2 ft from the branches, or 2 ft above the top. None pass underneath. A support in the tree is excused from that tree |
| Shed, garage | Wires clear the roof peak by 4 ft, as over the house |
| No-wire area | No wire at any height, and no support inside it is used |
| Power line | Every support and wire stays at least its own height plus 10 ft away |

The power line rule follows the US licence exam: if the antenna falls, no part may come within 10 ft of the wires. Inside twice the support's height, the planner also warns, following the RSGB. It does not cover a broken wire swinging sideways, or a line the user did not draw.

## The antenna already up

It goes through the same solver and checks as every suggestion, with no tuning. A test enters an antenna identical to a suggestion and requires the difference to be under 0.02 dB on every band. It is modeled as two straight legs of 14 AWG copper.

## Height limits

- Over land, no wire below 0.03 wavelengths: 8.2 ft on 80 m, 4.2 ft on 40 m, 2.1 ft on 20 m.
- Over seawater the limit is the same.

These are accuracy limits, not safety limits. Raised wires that people can reach need more height than this.

The exact-ground test uses very short dipoles, because the exact answer is known for them. Full-size models rely on the convergence and average gain tests as well.

## Not modelled

Buried or ground-mounted radials, trees, buildings, gutters, wire insulation, feedline common-mode current, balun and tuner loss.
