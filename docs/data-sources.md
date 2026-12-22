# Data sources

- **Ground types:** [Cebik, W4RNL](https://antenna2.github.io/cebik/content/amod/amod11.html), adapted from the ARRL Antenna Book and Terman. "Dry" and "poor" are his 0.002 S/m rows. They are broadcast-era soil classes, not measurements of a given yard.
- **Window line:** [N7WS, Balanced Transmission Lines in Current Amateur Practice](https://www.casa.co.nz/equipment/Aerials/Ladder-Line/LadderLines-7132619_9p.pdf), measured at 50 MHz and scaled by the square root of frequency. Copper-clad steel wire can lose more than this at low HF.
- **LMR-240, LMR-400:** Times Microwave k1 and k2, from the [coax selection guide](https://www.rfparts.com/old_site/pdf_docs/LMR/Coax_Selection_Guide.pdf).
- **RG-58, RG-8X, RG-213:** square-root fit to a [published table](https://www.jpole-antenna.com/?p=1213) at 10, 30 and 50 MHz. The fit is up to 0.12 dB per 100 ft off at 10 MHz. Velocity factors are typical values: 0.66 solid, 0.80 foam.
