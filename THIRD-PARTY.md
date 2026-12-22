# Third-party components

| Component | Version | License | Use |
| --- | --- | --- | --- |
| [nec2c](https://github.com/KJ7LNW/nec2c), N. Kyriazis 5B4AZ | commit 55be1e0 | GPL-3.0 (its COPYING file) | Solver, shipped |
| [AntennaSim](https://github.com/EA1FUO/AntennaSim) Emscripten patch | 1.4.2 | GPL-3.0-or-later | Build patch, shipped |
| [Emscripten](https://emscripten.org) runtime | 3.1.6 | MIT / NCSA | Loader code, shipped |
| [nec2++](https://github.com/tmolteno/necpp), T. Molteno | commit 507341f | GPL-2.0-or-later | Reference results only |
| NEC-2 Fortran, Lawrence Livermore | copy in nec2++ | See its source header | Reference results only |
| [esbuild](https://esbuild.github.io) | 0.28.2 | MIT | Build tool only |

Changes to nec2c: the patches in `engine/patches` (browser support, and a ground-table fix described in `docs/validation.md`), and `main` renamed at compile time so `engine/entry.c` can call it.
