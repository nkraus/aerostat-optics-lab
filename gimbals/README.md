# Gimbal build: two mirrors, two telescopes

This folder controls the four gimbals shown on the web page, using finished products. It has been tested only against simulated hardware.

## Read this before buying

**The mirror is a keyhole.** From 320 ft below, a 104 mm mirror covers 1.07 mrad. That is 11 m of scene at 10 km, or about 71 pixels across with a 400 mm lens and 6 µm pixels. A longer lens enlarges the same small patch.

**The mirror doubles every pointing error.** The T7 is rated at ±0.02° of vibration, so the view can wander ±0.04°. At 320 ft that is 65% of the keyhole's width.

| Mirror height | Keyhole at 10 km | Width, 400 mm lens | Wander, each way |
|---|---|---|---|
| 100 ft | 34 m | 227 px | 47 px |
| 320 ft | 11 m | 71 px | 47 px |
| 500 ft | 7 m | 45 px | 47 px |

**Alternative:** put the camera on the T7 instead of the mirror. That removes the keyhole, the ground mount and the beacon, and halves the wander. Try one station this way, or one mirror station at 100 ft, before buying two of everything.

Run `python3 -m gimbals budget --help` to try other sizes.

## Parts, per station

| Job | Part | Notes |
|---|---|---|
| Mirror gimbal | Gremsy T7, $2,349 from Gremsy | 1,860 g, carries 3,175 g. Rated 0 to 50 °C. Keep it out of rain |
| Mirror | GSO 104 mm elliptical flat, AD018 | 104 × 145 × 17 mm, 515 g. Needs the T7's taller extension bar. Listed out of stock at Agena |
| Telescope mount | Sky-Watcher Wave 150i, $2,495 list | 15 kg without counterweight, latitude scale goes to 0° |
| Radio link | Pair of 57,600 baud serial telemetry radios | One on T7 COM2, one on the ground computer |
| Beacon | Two bright LEDs on the gimbal's fixed frame | Equal distances either side of the mirror centre |
| Guide camera | Any USB camera OpenCV can open, ~30 mm lens | Bolted to the telescope |
| Computer | Linux computer with Python 3.11 or later | Runs both stations |

Gimbals and mounts alone come to about $9,700 for two stations. Prices were checked on 1 January 2027. Radios, optics, cameras, batteries and balloons are extra.

The mirror holder is the one part that is not off the shelf. It must hold the glass without squeezing it, have a safety tether, and put the mirror face square to the direction a camera would look.

## Why the mount lies flat

The telescope points almost straight up. An altitude-azimuth mount cannot follow a target through that point, because its base would have to spin instantly. Set the Wave to **equatorial mode, latitude 0°**. Both axes are then horizontal and the zenith becomes its easiest direction.

## Set up

1. `pip install -r gimbals/requirements.txt`, then copy `config.example.toml` to `config.toml`.
2. On the T7, select MAVLink gimbal v2 and set COM2 to the radio's baud rate. Balance it with the mirror fitted.
3. `python3 -m gimbals sim` needs no hardware.
4. `python3 -m gimbals check` reads each device. It sends only stop commands to the mounts.
5. `python3 -m gimbals calibrate A` moves the telescope 0.5° on each axis while it looks at two **fixed** lamps. Copy the printed lines into `config.toml`.
6. `python3 -m gimbals run --only A` first, with the mirror on a short mast. Use a landmark to trim yaw and pitch.

The T7 has no compass reference here. Its heading will drift, so expect to trim yaw by eye. Automatic trim from the telescope image is not written.

## What it does

* The T7 steadies the mirror itself. The code sends it the direction halfway between "down to the telescope" and "out to the target".
* The telescope follows the beacon at up to 20 updates a second.
* A station is locked when the beacon is within 0.03° and the mirror within 0.05°.
* `station.Pairing` applies the web page's rule: four locks, equal heights and five frame pairs within 5 ms. Connecting it to your imaging cameras is still to do.

Simulated share of time with both stations paired, for a 12 second sway:

| Peak sway | 100 ft | 320 ft | 490 ft |
|---|---|---|---|
| 0.5 m | 79% | 100% | 100% |
| 1 m | 17% | 100% | 100% |
| 2 m | 1% | 40% | 94% |
| 3 m | 0% | 14% | 41% |

The mount sets this limit. It must stop before it can reverse or pass about 0.53°/s. Motor acceleration (20°/s²), gimbal lag (80 ms) and vibration frequency (5 Hz) are guesses, so measure yours.

## Safety

* **Sun.** The code stops and turns the mirror down if the line of sight comes within 10° of the sun. It cannot close a shutter or move the telescope out of the sun. Never fit an eyepiece. Cap the telescope when it is idle.
* **Emergency stop.** Fit a physical power switch on each mount. If the computer dies, the mount may keep turning at its last speed.
* **Limits.** Software stops each axis at 35° from vertical, measured from the zero you confirm at startup. Check the real clearances first.
* **Falling glass.** Keep people out from under the balloon.
* **Balloon rules in the US.** 14 CFR Part 101 covers moored balloons over 6 ft across or 115 cubic feet. It sets a 500 ft ceiling, requires 24 hours' notice to air traffic control above 150 ft, and requires a device that deflates an escaped balloon. Read the whole of Subpart B. Get the land manager's permission too.

## Tests

`python3 -m unittest gimbals.tests.test_gimbals`

## Protocol sources

* Mount: INDI `indi-eqmod` driver and Sky-Watcher's motor controller command set.
* Mirror: Gremsy gSDK, `gimbal_protocol_v2.cpp`.
