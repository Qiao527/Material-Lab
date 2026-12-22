<p align="center">
  <a href="https://qiao527.github.io/Material-Lab/"><img src="assets/hero.jpg" alt="Maat: The force was always in the log" width="100%"></a>
</p>

<h1 align="center">Maat</h1>

<p align="center"><b>The force was always in the log.</b><br>
Maat reads contact force back out of robot recordings that were never made to measure it.</p>

<p align="center">
  <a href="https://qiao527.github.io/Material-Lab/"><b>Live site</b></a> ·
  <a href="https://qiao527.github.io/Material-Lab/#replay">Replay a real run</a> ·
  <a href="https://qiao527.github.io/Material-Lab/#log">Try your own log</a> ·
  <a href="#results">Results</a>
</p>

<p align="center">
  <img alt="Status: research stage" src="https://img.shields.io/badge/status-research%20stage-12b5a0">
  <img alt="Runs in the browser" src="https://img.shields.io/badge/runs-in%20the%20browser-202121">
  <img alt="Data: CC BY-SA 4.0" src="https://img.shields.io/badge/data-CC%20BY--SA%204.0-54595a">
</p>

---

## Why

Robots learn from recordings. Most recordings show what a camera saw, never how hard anything was pressed. A force sensor only helps the next recording; it cannot go back in time.

Yet many robot logs already hold joint torque. The contact force is in there, mixed with the arm's own weight and friction. Maat separates them, so archives that already exist can become force-aware training data without collecting anything new.

## How it works

<img src="assets/method.jpg" alt="The method replaying a recorded run: logged torque, the arm's own share, and the contact left over" width="100%">

Like an electric fish, which senses the world by first subtracting the signals its own body makes:

1. **Ignore.** Most of a run touches nothing. A robust fit keeps the 70% of moments that agree with one another and sets the rest aside.
2. **Learn.** From one old log, Maat learns 42 numbers for that arm: link weights, balance, sensor offset and friction. No calibration session, no factory model.
3. **Subtract.** Logged torque minus the arm's own share leaves contact. The arm's geometry turns it into newtons and a direction at the gripper.

No wrist force sensor, factory force model or new data collection is used. The real sensor is used only to grade the answer.

## Results

<img src="assets/proof.jpg" alt="Average error in contact for Maat, KUKA's built-in estimate and assuming zero force" width="100%">

40 public runs on two KUKA LBR iiwa 7 setups from the RH20T dataset. Error is the average distance from a real wrist force sensor while the arm was really pushing (sensor above 10 N).

| Average error in contact | Setup A (15 runs) | Setup B (13 runs) | All 28 runs |
|---|---:|---:|---:|
| Assume zero force | 68.3 N | 57.2 N | 63.1 N |
| KUKA's built-in estimate | 9.6 N | 10.0 N | 9.8 N |
| **Maat** | **9.3 N** | **12.0 N** | **10.5 N** |

Maat was closer than KUKA's built-in estimate in 10 of the 28 runs. The whole benchmark reruns in your browser on the live site.

**Blind test on unseen tasks.** A separate set of 35 setup-B runs was frozen before anyone looked at its force labels. 34 were complete in the pinned archive; 28 of them come from four tasks never used to build or tune Maat. On those 28 runs, while the sensor read 20 N or more (132 samples), Maat's average error was 10.3 N and KUKA's built-in estimate 10.4 N. Across all 34, Maat 13.9 N and KUKA 12.9 N. Assuming zero force gives 49–66 N.

### Limits

- Tested on one arm model, which senses torque in every joint. Arms that log only motor current are not yet proven.
- These logs hold about 10 samples a second, so sharp impacts blur.
- In free motion Maat is noisier than the factory estimate and can show false spikes above 20 N.
- An arm that never lets go can have constant contact mistaken for its own weight.
- Whether recovered force makes robots learn better has not been measured yet.

## On the site

<img src="assets/replay.jpg" alt="Replay of a recorded run with the recovered force in 3D" width="100%">

- **Push the arm.** Drag the gripper and watch one push spread into seven joints.
- **Scroll through the method.** A real recorded run replays as you scroll.
- **Rerun the benchmark.** All 40 runs, computed on your device in about a second.
- **Replay any run.** The sensor stays hidden until you switch it on and grade the result.
- **Try your own log.** Paste or drop a CSV of joint angles and torques. Nothing leaves your browser.

## What has to be true next

| Status | Step |
|---|---|
| Working | Joint torque to force on one arm model, two setups, three tasks |
| Next gate | Motor current to force on an arm without torque sensors, on days the method has never seen |
| Then | Train the same policy with and without recovered force, and measure whether the robot improves |
| Product | Teams hand over logs they already own and get back force, direction, confidence, and a plain "cannot tell" |

## Repository

```
index.html        the page
css/style.css     all styles
js/engine.js      force recovery: learn the arm, subtract it, solve for force
js/arm.js         the 3D arm (three.js); original drawing, KUKA LBR iiwa 7 joint geometry
js/core.js        shared helpers, smooth scrolling, the frame loop and data loading
js/hero.js, push.js, method.js, proof.js, replay.js, log.js
                  one file per section of the page
data/runs.json    the 40 recorded runs used on the site
assets/           screenshots and the social preview image
```

Run it locally with any static file server, for example:

```
python3 -m http.server
```

then open http://localhost:8000.

## Data and credits

`data/runs.json` is adapted from [RH20T](https://rh20t.github.io/) (Fang et al.), commercial-use scenes 1–5 of configurations 6 and 7. Joint, force and factory readings were extracted, time-matched and rounded. This adapted data is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The name comes from Ma'at, the Egyptian goddess whose feather was weighed against the heart: a way to measure what cannot be seen. Maat is not affiliated with KUKA or the RH20T authors.

## Contact

Maat is at the research stage, founded by Qiao Long. To test it on your own robot logs, or to ask a question, [open an issue](https://github.com/Qiao527/Material-Lab/issues).
