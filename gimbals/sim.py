"""Simulated hardware. The mount answers the real wire protocol, so the real
driver runs unchanged. Motor acceleration, gimbal lag and sway are assumptions."""
import random
from math import pi, sin

from .geometry import CrossAxis, from_azel, separation, to_azel
from .mount import CENTER, WaveMount, decode24, encode24
from .station import Pairing, Station


class Clock:
    def __init__(self):
        self.now, self.parts = 0.0, []

    def __call__(self):
        return self.now

    def advance(self, seconds, step=0.005):
        for _ in range(round(seconds / step)):
            self.now += step
            for part in self.parts:
                part.move(step)


class SimWave:
    CPR, FREQ, RATIO = 9216000, 16000000, 16
    ACCEL = 20.0

    def __init__(self):
        self.axes = [dict(pos=0.0, rate=0.0, goal=0.0, mode="10", period=0xFFFFFF, on=False)
                     for _ in (0, 1)]
        self.alive = True

    def ask(self, command):
        if not self.alive:
            raise TimeoutError
        text = command.decode().rstrip("\r")
        letter, axis, data = text[1], self.axes[int(text[2]) - 1], text[3:]
        reply = ""
        if letter == "a": reply = encode24(self.CPR)
        elif letter == "b": reply = encode24(self.FREQ)
        elif letter == "g": reply = f"{self.RATIO:02X}"
        elif letter == "j": reply = encode24(CENTER + round(axis["pos"] * self.CPR / 360))
        elif letter == "f":
            kind = 1 | (2 if axis["mode"][1] == "1" else 0) | (4 if axis["mode"][0] == "3" else 0)
            reply = f"{kind}{int(axis['on'])}1"
        elif letter == "K": axis["goal"] = 0.0
        elif letter == "F": pass
        elif letter == "G":
            if axis["on"]: return b"!2\r"
            axis["mode"] = data
        elif letter == "I":
            if axis["on"] and axis["mode"][0] == "3": return b"!2\r"
            axis["period"] = decode24(data)
            if axis["on"]: self._go(axis)
        elif letter == "J":
            axis["on"] = True
            self._go(axis)
        else: return b"!0\r"
        return f"={reply}\r".encode()

    def _go(self, axis):
        speed = self.FREQ * 360 / (self.CPR * axis["period"])
        if axis["mode"][0] == "3": speed *= self.RATIO
        axis["goal"] = -speed if axis["mode"][1] == "1" else speed

    def move(self, dt):
        for axis in self.axes:
            change = axis["goal"] - axis["rate"]
            limit = self.ACCEL * dt
            axis["rate"] += max(-limit, min(limit, change))
            axis["pos"] += axis["rate"] * dt
            if axis["goal"] == 0 and axis["rate"] == 0:
                axis["on"] = False

    def close(self):
        pass


class SimMirror:
    """First-order lag plus the T7's rated +/-0.02 deg vibration."""

    def __init__(self, clock, jitter=0.02, lag=0.08):
        self.clock, self.jitter, self.lag = clock, jitter, lag
        self.now = self.goal = (-80.0, 0.0)
        self.stuck = False

    def poll(self): pass

    def point(self, pitch, bearing):
        self.goal = (pitch, bearing)

    def move(self, dt):
        if self.stuck: return
        turn = (self.goal[1] - self.now[1] + 180) % 360 - 180
        self.now = (self.now[0] + (self.goal[0] - self.now[0]) * dt / self.lag,
                    (self.now[1] + turn * dt / self.lag) % 360)

    def attitude(self):
        wobble = self.jitter * sin(2 * pi * 5 * self.clock())
        return self.now[0] + wobble, self.now[1]

    def close(self): pass


class SimBalloon:
    """Steady downwind lean plus slow sway. sway_m is the peak to one side."""

    def __init__(self, clock, height, sway_m, period=12.0, lean_m=8.0):
        self.clock, self.height = clock, height
        self.sway, self.period, self.lean = sway_m, period, lean_m

    def position(self):
        t = 2 * pi * self.clock() / self.period
        return (self.lean + self.sway * sin(t), 0.6 * self.sway * sin(0.83 * t + 1), self.height)


class SimCamera:
    def __init__(self, clock, balloon, wave, frame, zero=(0, 0), noise=0.002):
        self.clock, self.balloon, self.wave = clock, balloon, wave
        self.frame, self.noise, self.blocked = frame, noise, False
        self.random = random.Random(4)

    def truth(self):
        want = self.frame.angles(self.balloon.position())
        return [w - a["pos"] for w, a in zip(want, self.wave.axes)]

    def offset(self):
        error = self.truth()
        if self.blocked or max(map(abs, error)) > 3.5:
            return None
        return (self.clock(), *(e + self.random.gauss(0, self.noise) for e in error))

    def close(self): pass


# The web page's default sites, from rockies.js. Elevations rounded.
LONGS_PEAK = (40.2548614, -105.6162398, 4346.0)
SITES = {"A": (40.31319, -105.64824, 2890.0), "B": (40.2584, -105.60484, 3590.0)}


def build(sway=1.0, height=97.5, period=12.0, start=1782918000.0):
    """start is 2026-07-01 15:00 UTC, 9:00 in Colorado."""
    clock, stations = Clock(), []
    for name, site in SITES.items():
        wave, mirror = SimWave(), SimMirror(clock)
        balloon = SimBalloon(clock, height, sway, period)
        camera = SimCamera(clock, balloon, wave, CrossAxis(0))
        # An operator has already jogged the telescope onto the beacon.
        for axis, angle in zip(wave.axes, CrossAxis(0).angles(balloon.position())):
            axis["pos"] = angle + 1.0
        mount = WaveMount(wave)
        clock.parts += [wave, mirror]
        stations.append(Station(name, mirror, mount, camera, clock,
                                lambda: start + clock(), site, LONGS_PEAK, 0.0, height))
    return clock, stations


def run(seconds=60, settle=15, dt=0.05, **options):
    clock, stations = build(**options)
    pairing = Pairing(*stations)
    for s in stations: s.start()
    errors, locked, paired, steps = [], 0, 0, 0
    while clock() < seconds:
        for s in stations: s.step()
        ready = pairing.frame(clock(), clock() + 0.001)
        if clock() >= settle:
            steps += 1
            errors += [max(map(abs, s.camera.truth())) for s in stations]
            locked += all(all(s.locks.values()) for s in stations)
            paired += ready
        clock.advance(dt)
    errors.sort()
    return {"rms_deg": (sum(e * e for e in errors) / len(errors)) ** 0.5,
            "p95_deg": errors[int(0.95 * len(errors))],
            "locked": locked / steps, "paired": paired / steps,
            "states": [s.state for s in stations]}
