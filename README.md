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

### A second robot: motor current only

<img src="assets/omx_pushes.png" alt="Force from a fixture sensor and force recovered from motor current on six held-out pushes" width="100%">

The same idea on a very different body: an OpenManipulator-X, a low-cost arm with four hobby servos that log motor current and no torque. Data is the public [NAD dataset](https://huggingface.co/datasets/frankzydou/NAD) (Dou et al., RSS 2026). Maat learned the arm's own gravity and friction from its separate contact-free logs, with no force labels, subtracted that from the current during pushes, and mapped the rest through the arm's geometry to a force at the gripper.

| Held-out pushes, up to about 7 N | Average error per axis |
|---|---:|
| Assume zero force | 1.23 N |
| **Maat, no force labels** | **0.65 N** |
| Subtracting a matched no-contact replay (an oracle real logs never have) | 0.66 N |
| A model trained with force labels on this dataset (NeuralActuator, as reported) | 0.36–0.39 N |

Correlation with the sensor: 0.92, 0.94 and 0.88 on x, y and z. In matched runs without contact, 0.1% of samples showed more than 2 N. Contact above 2 N was found with 0.96 precision and 0.92 recall.

### Limits

- Arms with joint torque sensors and one low-cost current-only arm are now tested. Industrial arms that log currents, such as Universal Robots, are not yet.
- On the servo arm, Maat needed the arm's other contact-free logs; fitting on the push log alone failed on two axes.
- Small static loads are mostly hidden by servo gear friction: on held weights of 200–500 g, Maat (0.97 N) barely beat assuming zero (1.07 N).
- A model trained with force labels is still about twice as accurate on the servo arm.
- These logs hold about 10 samples a second, so sharp impacts blur.
- In free motion Maat is noisier than the factory estimate and can show false spikes above 20 N.
- An arm that never lets go can have constant contact mistaken for its own weight.
- Whether recovered force makes robots learn better has not been measured yet.

## On the site

<img src="assets/replay.jpg" alt="Replay of a recorded run with the recovered force in 3D" width="100%">

- **Push the arm.** Drag the gripper and watch one push spread into seven joints.
- **Scroll through the method.** A real recorded run replays as you scroll.
- **Rerun the benchmark.** All 40 runs, computed on your device in about a second.
- **Scrub a second robot.** Six held-out pushes on a servo arm that logs only motor current, sensor against Maat.
- **Replay any run.** The sensor stays hidden until you switch it on and grade the result.
- **Try your own log.** Paste or drop a CSV of joint angles and torques. Nothing leaves your browser.

## What has to be true next

| Status | Step |
|---|---|
| Working | Joint torque to force on one arm model, two setups, blind test on four unseen tasks |
| Working | Motor current to force on a low-cost servo arm with no torque sensors, no force labels |
| Next gate | Industrial arms that log only currents (Universal Robots), and logs with no contact-free stretches |
| Then | Train the same policy with and without recovered force, and measure whether the robot improves |
| Product | Teams hand over logs they already own and get back force, direction, confidence, and a plain "cannot tell" |

## Repository

```
index.html        the page
css/style.css     shared styles; css/<section>.css for each demo
js/engine.js      force recovery: learn the arm, subtract it, solve for force
js/arm.js         the 3D arm (three.js); original drawing, KUKA LBR iiwa 7 joint geometry
js/core.js        shared helpers, smooth scrolling, the frame loop and data loading
js/hero.js, push.js, method.js, proof.js, arms.js, replay.js, log.js
                  one file per section of the page
data/runs.json    the 40 recorded KUKA runs used on the site
data/omx_pushes.json  six held-out pushes on the servo arm
assets/           screenshots, charts and the social preview image
```

Run it locally with any static file server, for example:

```
python3 -m http.server
```

then open http://localhost:8000.

## Data and credits

`data/runs.json` is adapted from [RH20T](https://rh20t.github.io/) (Fang et al.), commercial-use scenes 1–5 of configurations 6 and 7. Joint, force and factory readings were extracted, time-matched and rounded. This adapted data is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

`data/omx_pushes.json` holds six held-out pushes derived from the [NAD dataset](https://huggingface.co/datasets/frankzydou/NAD) (MIT licence), sensor force and Maat's estimate, every third sample. The OpenManipulator-X geometry comes from the ROBOTIS [open_manipulator](https://github.com/ROBOTIS-GIT/open_manipulator) description (Apache-2.0).

The name comes from Ma'at, the Egyptian goddess whose feather was weighed against the heart: a way to measure what cannot be seen. Maat is not affiliated with KUKA, ROBOTIS, or the RH20T or NAD authors.

## Contact

Maat is at the research stage, founded by Qiao Long. To test it on your own robot logs, or to ask a question, [open an issue](https://github.com/Qiao527/Material-Lab/issues).
