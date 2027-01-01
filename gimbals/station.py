"""One station is one telescope plus the mirror above it."""
from .geometry import (CrossAxis, from_azel, mirror_normal, seen_direction,
                       separation, site_vector, to_azel)
from .sun import sun_direction

MAX_HEIGHT_M = 152.4  # 500 ft, same ceiling as the simulator page
PARK_PITCH = -80.0    # the telescope then sees the ground, never the sky


class Tracker:
    """Alpha-beta filter: smooths beacon positions and predicts ahead."""

    def __init__(self, alpha=0.6, beta=0.25):
        self.alpha, self.beta = alpha, beta
        self.time = None

    def update(self, time, value):
        if self.time is None or time - self.time > 0.5:
            self.value, self.rate = value, 0.0
        elif time > self.time:
            dt = time - self.time
            guess = self.value + self.rate * dt
            self.value = guess + self.alpha * (value - guess)
            self.rate += self.beta * (value - guess) / dt
        self.time = time

    def at(self, time):
        return self.value + self.rate * (time - self.time)


class Station:
    def __init__(self, name, mirror, mount, camera, clock, wall, site, target,
                 polar_bearing, height=97.5, gain=2.0, mount_tol=0.03,
                 mirror_tol=0.05, sun_margin=10.0):
        self.name, self.mirror, self.mount, self.camera = name, mirror, mount, camera
        self.clock, self.wall = clock, wall
        self.site, self.target = site, target
        self.frame = CrossAxis(polar_bearing)
        self.gain, self.sun_margin = gain, sun_margin
        self.mount_tol, self.mirror_tol = mount_tol, mirror_tol
        self.trackers = Tracker(), Tracker()
        self.seen = None
        self.active = False
        self.state = "Parked"
        self.locks = {"mirror": False, "telescope": False}
        self.error = None
        self.set_height(height)

    def set_height(self, metres):
        if not 0 < metres <= MAX_HEIGHT_M:
            raise ValueError("height must be above 0 and at most 152.4 m (500 ft)")
        self.height = metres

    def start(self):
        if self.state == "Sun stop":
            self.state = "Parked"
        self.active = True

    def _target_from_mirror(self, pointing):
        up = tuple(x * self.height / pointing[2] for x in pointing)
        out = site_vector(self.site, self.target)
        return up, tuple(a - b for a, b in zip(out, up))

    def _park(self, state):
        self.active, self.state = False, state
        try:
            self.mount.stop()
        finally:
            _, out = self._target_from_mirror((0, 0, 1))
            self.mirror.point(PARK_PITCH, to_azel(out)[0])

    def park(self):
        self.locks = dict.fromkeys(self.locks, False)
        self._park("Parked")

    def _sun_risk(self, pointing, normal, wanted):
        """Check the real line of sight, the requested one and the tube."""
        sun = sun_direction(self.wall(), *self.site[:2])
        if sun[2] < -0.05:
            return False
        looks = [pointing, wanted]
        if normal:
            looks.append(seen_direction(pointing, normal))
        return any(separation(v, sun) < self.sun_margin for v in looks)

    def step(self):
        self.locks = dict.fromkeys(self.locks, False)
        self.mirror.poll()
        angles = self.mount.angles()
        pointing = self.frame.direction(*angles)
        up, out = self._target_from_mirror(pointing)
        attitude = self.mirror.attitude()
        normal = from_azel(attitude[1], attitude[0]) if attitude else None

        if self._sun_risk(pointing, normal, out):
            self._park("Sun stop")
            return
        if not self.active:
            self.mount.set_rates((0, 0), angles)
            self.mirror.point(PARK_PITCH, to_azel(out)[0])
            return

        bearing, pitch = to_azel(mirror_normal(up, out))
        self.mirror.point(pitch, bearing)
        aimed = normal and separation(normal, from_azel(bearing, pitch)) < self.mirror_tol

        sight = self.camera.offset()
        now = self.clock()
        if sight:
            self.seen, offsets = sight[0], sight[1:]
            self.error = max(map(abs, offsets))
            for tracker, angle, offset in zip(self.trackers, angles, offsets):
                tracker.update(sight[0], angle + offset)
        if self.seen is None or now - self.seen > 0.3:
            self.mount.set_rates((0, 0), angles)
            self.state, self.error = "Searching", None
            return
        rates = [t.rate + self.gain * (t.at(now) - a)
                 for t, a in zip(self.trackers, angles)]
        self.mount.set_rates(rates, angles)
        self.locks = {"mirror": bool(aimed),
                      "telescope": bool(sight) and self.error < self.mount_tol}
        self.state = "Locked" if all(self.locks.values()) else "Aligning"


class Pairing:
    """The web demo's rule: four locks, equal heights, both frames present,
    timestamps within 5 ms, for five pairs in a row."""

    def __init__(self, a, b, needed=5, max_skew=0.005, max_gap=0.5):
        self.stations = a, b
        self.needed, self.max_skew, self.max_gap = needed, max_skew, max_gap
        self.streak = 0

    def frame(self, time_a, time_b):
        a, b = self.stations
        good = (time_a is not None and time_b is not None
                and abs(time_a - time_b) <= self.max_skew
                and abs(a.height - b.height) <= self.max_gap
                and all(a.locks.values()) and all(b.locks.values()))
        self.streak = min(self.needed, self.streak + 1) if good else 0
        return self.streak == self.needed
