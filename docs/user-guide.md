# Using Wireplat

Wireplat finds wire antennas that fit your lot, simulates them in your browser, and shows what each one gives up.

## 1. Draw the lot

The plan is the editor, with north at the top. Tap something to select it, then drag it or type its numbers. **Undo** steps back.

- **Lot and house.** Set the size. If either is not a rectangle, choose "is not a rectangle", then drag the corners or open **Type the corners** and enter them from a survey.
- **Supports.** Up to four. Enter the usable height, meaning where a wire can really be tied, not the top of the tree.
- **Station.** Put it where the feedline enters the building.
- **Trees, sheds, power lines, no-wire areas.** Add everything you can. Wireplat only avoids what you draw. Include the power line to your house and any along the street.

To compare with an antenna you already have, tick that box and enter its wire.

## 2. Say what you want and have

Pick your bands and the one that matters most, then distance, regional or both. Enter your feedline, tuner, transformers and power. If you do not know your soil, leave it at "Not sure".

## 3. Find antennas

A plan usually takes under ten seconds. You get up to six antennas, best first. Tap one for its drawings, build steps, materials and band table.

- **Gain** is in dBi after line loss. 1 dB is about the smallest change you can hear. One S-unit is about 6 dB.
- **Low angles** suit distance. **High angles** suit contacts within a few hundred miles.
- **Not counted** means the band is out of reach, with the reason.
- **Other antennas**, at the bottom, says why the rest did not fit or ranked lower.

## 4. Test the answer

- **Change what matters most** re-ranks the same antennas.
- **What if you changed something?** compares a taller support, other coax or another tuner with your plan.
- **How much could your guesses matter?** repeats the plan with heights, wire length and soil a little wrong. If the first choice changes, the top two are close. Build the easier one.

## 5. Keep it

Your lot is saved in your browser and nowhere else. Clearing browser data removes it. **Save this lot** makes a small file you can keep, move to another device, or open again with **Open a lot**. To try two versions, save one file for each. The file has your lot, gear and any names you typed. It has no address unless you typed one.

You can also copy the plan as text, or print it.

## Before you build

- Keep the antenna and its supports at least twice their height from power lines.
- Check RF exposure for your power with the [ARRL calculator](https://www.arrl.org/rf-exposure-calculator).
- Wireplat does not check whether a tree, mast or roof can carry the load.
- Cut wires long and trim. Trees, metal and buildings are not in the simulation, and they move the tuning.

## Without a mouse, or with a screen reader

Everything on the plan is also in the list under "Your lot". Choosing an item moves you to its numbers, and **Done** brings you back. Items added from the keyboard start in the middle of the lot. Progress and results are announced in one line.

## If something goes wrong

- **"The solver file could not be loaded".** Check the connection and try again. A work or school network may block it.
- **No antenna fits.** Open "Other antennas" for the reasons. More height, a second support or a higher band usually helps most.
- **Your real SWR is very different.** Enter that antenna under "Compare with an antenna I already have" and check its lengths and heights. If they are right, something nearby is affecting it.
