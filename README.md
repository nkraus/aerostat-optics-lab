# Aerostat optics lab

[Open the simulator](https://nkraus.github.io/aerostat-optics-lab/) or open index.html locally with the adjacent JavaScript files. No installation or network connection is required.

## Ground station console

The computer between the telescopes shows either synthetic input or the combined image. Teal connects telescope A and amber connects B. A dashed red cable means that channel is unavailable. Moving dots represent frames traveling to the computer. The display respects reduced motion preferences.

1. Select **Test feed loss**. The computer withholds the combined image and shows why.
2. Select **Telescope A** to inspect the remaining chart.
3. Select **Restore feed B**, then **Combined**. Watch the computer check the two timestamps, height gap, four mount locks and five consecutive frame pairs.

Switch between Console, Terrain and Event log without resetting the session. The log shows up to 100 recent events and exports the full session.

Try 500 ft, then select a fault. The middle of each test chart shows how fine detail disappears under artificial blur. Inspect the paired output and export the session events before resetting.

## What the demo models

* Two animated height values move at different fictional rates. Each group of three reel indicators follows its platform. The illustration compresses the ground clearance.
* Each of the two mirrors and two telescope mounts has its own simulated pan and tilt settling times. The bars and chart offsets are fictional animation values. They do not measure angular error.
* Disturb a mount for a temporary interruption, or choose a persistent fault and return to Normal operation to clear it. Pairing resumes after five consecutive simulated pairs with all four locks, matching nonzero heights, both frames present and timestamps within 5 ms. The opening scene is already settled.
* CSV rows include per-mount lock flags (1 means locked) and the number of consecutive valid pairs, capped at five. The simulated clock advances in 100 ms ticks.
* The charts use browser canvas blur where supported. The output averages the two frames equally. It can soften a sharp frame and does not reconstruct lost detail.
* Pause freezes simulated time. Stop blanks the feeds until reset. Reset also clears the local event history.

This educational demo has no hardware interfaces, real camera inputs, navigation, actual optical feedback or flight dynamics. The 500 ft slider limit is a display range only. It conveys no permission or assessment of safe operation.

## Tests

Run `node --test test.js` with Node.js 22. Tests exercise the simulation state in model.js. The browser UI is in app.js, with its ground station illustration and display messages in station.js.

## Local terrain explorer

Each site accepts a preset, a map click or decimal coordinates inside the displayed Colorado rectangle. Use negative longitudes. The map loads the local catalog automatically and highlights the union of both searches. Each list shows up to three nearest named summits, with approximate horizontal distances and grid elevations. A combined AB marker means the points are close together on the map. Sites near an edge may have neighbors outside the catalog.

Ground estimates interpolate a six-arcsecond grid. The animation adds each platform’s simulated height to its own ground estimate. Geography does not feed the chart renderer, gimbals or camera pairing. Points represent examples only and imply no permission to operate equipment. Reset restores the two example lakes. Coordinates are processed locally and excluded from CSV logs.

### Data credits

* [USGS GNIS Colorado domestic names](https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames_CO_Text.zip) provides 88 Summit records and nine example places.
* [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) via AWS Open Data, [N40W106](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N40/N40W106.hgt.gz), provides the map relief, six-arcsecond site grid and nearest native cell estimates at named summits. [Terrain source credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). These elevations are approximate, not surveyed summit heights.
* The bundled snapshot covers 40.20–40.45° north, −105.85 to −105.45° longitude. No live service or API key is required.
