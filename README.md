# Wireplat

Finds which HF antennas fit a property, using real NEC-2 simulation in the visitor's browser.
For W5KV.com. Status: Phase 3, a working visual planner under review. It is not yet a WordPress plugin.

## What is here

- `engine/`: nec2c source, browser patch, build script and the built WebAssembly solver
- `src/model.ts`: five antenna templates and the NEC input writer
- `src/gates.ts`, `src/evaluate.ts`: the checks a model must pass before its numbers are used
- `src/candidates.ts`: which antennas fit the yard, and why others do not
- `src/shape.ts`: lots and buildings of any shape
- `src/planner.ts`: tuning, screening, checking, ranking and explanations
- `src/scenarios.ts`: seven test lots
- `web/`: the planner page
- `src/line.ts`, `src/data.ts`: feedline loss, ground types and cable data
- `src/solver-browser.ts`, `src/solver-worker.ts`: Web Worker solver with a timeout
- `test/`: automated tests and reference results
- `device-test/`: the speed and accuracy page

## New in 0.6.0

- Lots and buildings of any shape, with up to 12 corners
- Everything is placed, drawn, reshaped and undone directly on the plan
- A choice of coax after ladder line, and a warning when it would see too much voltage

## Commands

Needs Node 22.18 or later. The tests need no other packages.

    npm test                       # all tests
    npm run scan                   # all numerical checks on 274 models
    npm run scenarios              # the seven test lots, as text
    npm run build:engine           # rebuild the solver; needs Emscripten
    npm i --no-save esbuild@0.28.2 && npm run build:web

`scripts/reference.ts` rebuilds the reference results and needs native nec2++ and Fortran builds.
`scripts/exact_ground.py` rebuilds the exact ground values and needs SciPy.

## License

GPL-3.0-or-later. See `LICENSE` and `THIRD-PARTY.md`.
