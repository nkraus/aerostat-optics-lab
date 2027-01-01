# Aerostat optics lab

[Open the simulator](https://nkraus.github.io/aerostat-optics-lab/) or open index.html locally with the adjacent JavaScript files. No installation or network connection is required.

Try 500 ft, then select a fault. The middle of each test chart shows how fine detail disappears under artificial blur. Inspect the paired output and export the session events before resetting.

## What the demo models

* Two animated height values move at different fictional rates. Each group of three reel indicators follows its platform. The illustration compresses the ground clearance.
* Each of the two mirrors and two telescope mounts has its own simulated pan and tilt settling times. The bars and chart offsets are fictional animation values. They do not measure angular error.
* Disturb a mount for a temporary interruption, or choose a persistent fault and return to Normal operation to clear it. Pairing resumes after five consecutive simulated pairs with all four locks, matching nonzero heights, both frames present and timestamps within 5 ms. The opening scene is already settled.
* CSV rows include per-mount lock flags (1 means locked) and the number of consecutive valid pairs, capped at five. The simulated clock advances in 100 ms ticks.
* The charts use browser canvas blur where supported. The output averages the two frames equally. It can soften a sharp frame and does not reconstruct lost detail.
* Pause freezes simulated time. Stop blanks the feeds until reset. Reset also clears the local event history.

This educational demo has no hardware interfaces, real camera inputs, navigation, terrain, actual optical feedback or flight dynamics. The 500 ft slider limit is a display range only. It conveys no permission or assessment of safe operation.

## Tests

Run `node --test test.js` with Node.js 22. Tests exercise the simulation state in model.js. The browser UI is in app.js.
