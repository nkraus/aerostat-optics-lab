# Aerostat optics lab

[Open the simulator](https://nkraus.github.io/aerostat-optics-lab/) or open index.html locally with the adjacent JavaScript files. No installation or network connection is required.

Try 500 ft, then select a fault. The middle of each test chart shows how fine detail disappears under artificial blur. Inspect the paired output and export the session events before resetting.

## What the demo models

* Two animated height values move at different fictional rates. Each group of three reel indicators follows its platform. The illustration compresses the ground clearance.
* Alignment is a timed state. Pairing requires both platforms at a common nonzero height, settled optics, two frames and simulated timestamps within 5 ms.
* The charts use browser canvas blur where supported. The output averages the two frames equally. It can soften a sharp frame and does not reconstruct lost detail.
* Pause freezes simulated time. Stop blanks the feeds until reset. Reset also clears the local event history.

This educational demo has no hardware interfaces, real camera inputs, navigation, terrain, actual optical feedback or flight dynamics. The 500 ft slider limit is a display range only. It conveys no permission or assessment of safe operation.

## Tests

Run `node --test test.js` with Node.js 22. Tests exercise the simulation state in model.js. The browser UI is in app.js.
