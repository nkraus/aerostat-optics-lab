# Aerostat optics lab

[Open the simulator](https://nkraus.github.io/aerostat-optics-lab/) or open index.html locally with the adjacent JavaScript files. No installation is required. Automatic map loading uses an internet connection.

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

## Site terrain

On the Console, type or paste a decimal pair for each site and press Enter or the corresponding Apply button. Examples include `40.31319, -105.64824` and `40.31319° N, 105.64824° W`. An invalid submission leaves the last applied site in place. Use the Terrain tab for separate fields, map clicks or presets. Each applied location loads its own north-up relief and west-to-east profile through the center. The Console and Terrain tabs share these views. Public [Mapzen Terrarium tiles](https://github.com/tilezen/joerd/blob/master/docs/formats.md) are requested from AWS by tile ID, revealing the approximate area to the provider. Coordinates near the poles (beyond roughly 85°) may be outside coverage. Each map stretches color across the middle 98% of heights. Graphs and numerical readings retain the original elevation samples, which can include water depths or artifacts. Distances and ground elevations are approximate.

The Colorado preset map includes named summit data. Reloading the page or resetting restores the defaults. The map loads the local catalog automatically and highlights the union of both searches. Each list shows up to three nearest named summits, with approximate horizontal distances and grid elevations. A combined AB marker means the points are close together on the map. Sites near an edge may have neighbors outside the catalog.

If remote tiles fail, a labeled fallback uses the bundled Colorado grid where a surrounding window fits. Otherwise the view reports unavailable and offers a retry. The animation adds each platform’s simulated height to its own ground estimate. Geography does not feed the chart renderer, gimbals or camera pairing. Points represent examples only and imply no permission to operate equipment. Reset restores the two example lakes. The app excludes coordinates from CSV logs and requests only tile IDs, never the typed coordinate string.

### Data credits

* [USGS GNIS Colorado domestic names](https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames_CO_Text.zip) provides 88 Summit records and nine example places.
* [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) via AWS Open Data, [N40W106](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N40/N40W106.hgt.gz), provides the map relief, six-arcsecond site grid and nearest native cell estimates at named summits. [Terrain source credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). These elevations are approximate, not surveyed summit heights.
* The bundled snapshot covers 40.20–40.45° north, −105.85 to −105.45° longitude. No live service or API key is required.

## A to B elevation profile

Choose any two different Colorado presets on the Console or Terrain tab. For a changing example, select **Try Bear Lake → Sprague Lake**, then move the profile slider from 0 to 320 ft and back. It shares the console height command and follows the animated lift at A. The route endpoint at B is a fixed marker 6 ft above the ground, regardless of the second platform animation. A also starts 6 ft above ground.

The solid line represents the current view, with salmon segments inside terrain. The dashed line keeps the original ground reference. Elevation is exaggerated vertically. This idealized comparison includes Earth curvature but omits atmospheric refraction, vegetation, structures and instrument quality. The status describes the sampled model only.

The bundled crossings.js snapshot covers 36 fixed Colorado paths in both directions. It uses the N40W106 height grid cited above, sampled at roughly 24 m intervals and rounded to feet. Records contain distance in miles, midspan curvature in feet, terrain samples and precomputed directional display transitions over the 0–500 ft slider range. The independent local terrain maps may differ slightly due to grid resolution. Custom coordinates display only those separate maps.

## Lens and height comparison

The collapsed optional lens comparison uses independent fictional terrain profiles, never the entered coordinates. The shared height animation moves each viewpoint above a 6 ft baseline. Panels spaced every 3 miles represent 10 ft wide objects centered 10 ft above the profile. The solid arrow ends at the farthest panel with its center clear of intervening terrain and a projected width of at least 20 pixels on a hypothetical 6 µm sensor. The dashed line shows the baseline result.

These examples use ideal angular sampling and drawn apparent elevations. They omit atmospheric degradation, separate curvature corrections, mirror clipping and diffraction. Gaps between qualifying markers can be hidden. This is a comparison of sample points, not a real-world visibility or performance prediction.
