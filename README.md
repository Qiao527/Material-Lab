# Maat

Maat reads contact force back out of robot recordings that were never made to measure it.

This repository holds the public website, a research-stage demo. Everything on the page runs in the visitor's browser:

- `js/engine.js`: learns the arm's own weight, offset and friction from a single log (robust fit, no force sensor), subtracts it, and converts the remaining joint torque into force at the gripper.
- `js/arm.js`: the 3D arm (three.js). The drawing is original; the joint geometry follows the KUKA LBR iiwa 7 description distributed with RH20T.
- `js/site.js`: smooth scrolling, scroll scenes and the interactive demos.
- `data/runs.json`: 40 recorded runs used for the demos and the benchmark.

## Results shown on the site

Average error while in contact (sensor above 10 N), against a real wrist force sensor:

| | Setup A (cfg 6) | Setup B (cfg 7) |
|---|---|---|
| No force data | 68.3 N | 57.2 N |
| KUKA's built-in estimate | 9.6 N | 10.0 N |
| Maat | 9.3 N | 12.0 N |

Across all 28 runs with contact: Maat 10.5 N, KUKA's estimate 9.8 N. Maat was closer than KUKA's estimate in 10 of the 28 runs.

Limits: tested only on one arm model that has torque sensing in every joint; logs run at about 10 Hz; free motion can produce false spikes; no downstream training benefit has been measured yet.

## Run locally

Any static file server works, for example `python3 -m http.server` in this folder, then open http://localhost:8000.

## Data and credits

`data/runs.json` is adapted from [RH20T](https://rh20t.github.io/) (Fang et al.), commercial-use scenes 1–5 of configurations 6 and 7. Joint, force and factory readings were extracted, time-matched and rounded. This adapted data is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Maat is not affiliated with KUKA or the RH20T authors.
