import unittest
from types import SimpleNamespace

from gimbals.beacon import solve_matrix
from gimbals.budget import budget
from gimbals.geometry import (CrossAxis, from_azel, mirror_normal, quaternion,
                              quaternion_forward, seen_direction, separation, to_azel)
from gimbals.mirror import LOCKS, GremsyT7
from gimbals.mount import MountError, WaveMount, decode24, encode24
from gimbals.sim import Clock, SimWave, build, run
from gimbals.station import Pairing
from gimbals.sun import sun_direction


class Geometry(unittest.TestCase):
    def test_level_target_needs_a_45_degree_mirror(self):
        az, el = to_azel(mirror_normal((0, 0, 1), from_azel(120, 0)))
        self.assertAlmostEqual(az, 120)
        self.assertAlmostEqual(el, -45)

    def test_mirror_folds_target_onto_telescope(self):
        up, target = from_azel(70, 82), from_azel(200, 3)
        self.assertLess(separation(seen_direction(up, mirror_normal(up, target)), target), 1e-4)

    def test_mirror_error_doubles(self):
        up = (0, 0, 1)
        az, el = to_azel(mirror_normal(up, from_azel(0, 0)))
        self.assertAlmostEqual(
            separation(seen_direction(up, from_azel(az, el + 0.1)), from_azel(0, 0)), 0.2, 4)

    def test_cross_axis_round_trip_and_signs(self):
        frame = CrossAxis(30)
        for a in (-30, 0, 12):
            for b in (-25, 0, 7):
                got = frame.angles(frame.direction(a, b))
                self.assertAlmostEqual(got[0], a)
                self.assertAlmostEqual(got[1], b)
        self.assertAlmostEqual(to_azel(frame.direction(0, 5))[0], 30)
        self.assertAlmostEqual(to_azel(frame.direction(5, 0))[0], 120)

    def test_quaternion_matches_reference(self):
        pitch, yaw = quaternion_forward(quaternion(-45, 250))
        self.assertAlmostEqual(pitch, -45)
        self.assertAlmostEqual(yaw, 250)
        try:
            from pymavlink.quaternion import QuaternionBase
        except ImportError:
            self.skipTest("pymavlink not installed")
        from math import radians
        for a, b in zip(QuaternionBase([0, radians(-45), radians(100)]).q, quaternion(-45, 100)):
            self.assertAlmostEqual(a, b)

    def test_sun(self):
        # Equinox noon at 0,0 is overhead. Solstice noon at 40N is 73.4 deg up.
        self.assertGreater(to_azel(sun_direction(1774008000, 0, 0))[1], 87)
        best = max(to_azel(sun_direction(1782000000 + 600 * i, 40, -105))[1] for i in range(144))
        self.assertAlmostEqual(best, 73.4, 1)


class Mount(unittest.TestCase):
    def setUp(self):
        self.wave, self.clock = SimWave(), Clock()
        self.clock.parts.append(self.wave)
        self.mount = WaveMount(self.wave)

    def drive(self, rates, seconds):
        for _ in range(round(seconds / 0.05)):
            self.mount.set_rates(rates, self.mount.angles())
            self.clock.advance(0.05)

    def test_published_byte_order(self):
        self.assertEqual(encode24(0x123456), "563412")
        self.assertEqual(decode24("563412"), 0x123456)

    def test_rates_directions_and_gears(self):
        for rate in (0.3, -0.3, 3.0, -3.0):
            self.drive((rate, 0), 2)
            self.assertAlmostEqual(self.wave.axes[0]["rate"], rate, delta=0.01)
        self.drive((0, 0), 1)
        self.assertFalse(self.wave.axes[0]["on"])

    def test_sign_flip(self):
        self.mount.axes[1].sign = -1
        self.drive((0, 0.4), 2)
        self.assertLess(self.wave.axes[1]["rate"], 0)
        self.assertGreater(self.mount.angles()[1], 0)

    def test_soft_limit_blocks_outward_only(self):
        self.wave.axes[0]["pos"] = 34
        self.drive((3, 0), 3)
        self.assertLess(self.wave.axes[0]["pos"], 36)
        self.drive((-3, 0), 1)
        self.assertLess(self.wave.axes[0]["pos"], 34)

    def test_dead_link_raises(self):
        self.wave.alive = False
        with self.assertRaises(MountError):
            self.mount.angles()


class Mirror(unittest.TestCase):
    def setUp(self):
        self.sent, self.inbox, self.time = [], [], 0.0
        mav = SimpleNamespace(
            heartbeat_send=lambda *a: None,
            gimbal_device_set_attitude_send=lambda *a: self.sent.append(a))
        link = SimpleNamespace(
            mav=mav, recv_match=lambda blocking: self.inbox.pop(0) if self.inbox else None)
        self.mirror = GremsyT7(link, lambda: self.time, yaw_offset=10)

    def message(self, kind, component=154, **fields):
        self.inbox.append(SimpleNamespace(
            get_type=lambda: kind, get_srcSystem=lambda: 1,
            get_srcComponent=lambda: component, **fields))

    def test_silent_until_gimbal_appears_then_locked(self):
        self.mirror.point(-45, 90)
        self.assertEqual(self.sent, [])
        self.message("HEARTBEAT", component=1)
        self.message("HEARTBEAT")
        self.mirror.poll()
        self.mirror.point(-45, 90)
        self.assertEqual(self.sent[0][:3], (1, 154, LOCKS))
        self.assertAlmostEqual(quaternion_forward(self.sent[0][3])[1], 100)

    def test_attitude_needs_yaw_lock_freshness_and_no_fault(self):
        q = quaternion(-45, 100)
        self.message("GIMBAL_DEVICE_ATTITUDE_STATUS", flags=12, q=q)
        self.mirror.poll()
        self.assertIsNone(self.mirror.attitude())
        self.message("GIMBAL_DEVICE_ATTITUDE_STATUS", flags=LOCKS, q=q)
        self.mirror.poll()
        self.assertAlmostEqual(self.mirror.attitude()[1], 90)
        self.time = 1
        self.assertIsNone(self.mirror.attitude())

    def test_real_mavlink_encoding(self):
        try:
            from pymavlink.dialects.v20 import common
        except ImportError:
            self.skipTest("pymavlink not installed")
        raw = bytearray()
        mav = common.MAVLink(SimpleNamespace(write=raw.extend), 1, 191)
        self.mirror.link.mav, self.mirror.address = mav, (1, 154)
        self.mirror.poll()
        self.mirror.point(-45, 90)
        kinds = [m.get_type() for m in common.MAVLink(None).parse_buffer(raw)]
        self.assertEqual(kinds, ["HEARTBEAT", "GIMBAL_DEVICE_SET_ATTITUDE"])


class System(unittest.TestCase):
    def test_calm_air_pairs_and_strong_sway_does_not(self):
        calm = run(sway=1.0)
        self.assertGreater(calm["paired"], 0.95)
        self.assertLess(calm["rms_deg"], 0.015)
        self.assertLess(run(sway=4.0)["paired"], 0.3)

    def test_one_stuck_mirror_blocks_pairing(self):
        clock, stations = build(sway=0.5)
        pair = Pairing(*stations)
        for s in stations: s.start()

        def go(seconds):
            for _ in range(round(seconds / 0.05)):
                for s in stations: s.step()
                ready = pair.frame(clock(), clock() + 0.001)
                clock.advance(0.05)
            return ready
        self.assertTrue(go(15))
        self.assertFalse(pair.frame(0, 0.03))
        self.assertFalse(pair.frame(0, None))
        stations[1].mirror.stuck = True
        stations[1].mirror.now = (-40, 0)
        self.assertFalse(go(1))
        stations[1].mirror.stuck = False
        self.assertTrue(go(5))

    def test_lost_beacon_stops_the_telescope(self):
        clock, (a, _) = build()
        a.start()
        for blocked in (False, True):
            a.camera.blocked = blocked
            for _ in range(60):
                a.step()
                clock.advance(0.05)
        self.assertEqual(a.state, "Searching")
        self.assertFalse(any(x["on"] for x in a.mount.link.axes))

    def test_sun_stop_latches(self):
        clock, (a, _) = build()
        sun = to_azel(sun_direction(a.wall(), *a.site[:2]))
        a.target = (a.site[0] + 0.1, a.site[1], a.site[2])
        a.start()
        a.step()
        self.assertNotEqual(a.state, "Sun stop")
        # Put the scene where the sun is.
        a._target_from_mirror = lambda p: ((0, 0, 97.5), from_azel(*sun))
        a.step()
        self.assertEqual(a.state, "Sun stop")
        self.assertFalse(a.active)
        self.assertEqual(a.mirror.goal[0], -80.0)

    def test_height_limit(self):
        _, (a, _) = build()
        for h in (0, -1, 153, float("nan")):
            with self.assertRaises(ValueError):
                a.set_height(h)

    def test_calibration_recovers_a_rotated_camera(self):
        # Camera sees beacon move by C * offset; moving the mount reverses it.
        c = ((90, -50), (50, 90))
        moves = [(-c[0][i] * 0.5, -c[1][i] * 0.5) for i in (0, 1)]
        m = solve_matrix(*moves, 0.5)
        x, y = c[0][0] * 0.2 + c[0][1] * 0.1, c[1][0] * 0.2 + c[1][1] * 0.1
        self.assertAlmostEqual(m[0][0] * x + m[0][1] * y, 0.2)
        self.assertAlmostEqual(m[1][0] * x + m[1][1] * y, 0.1)

    def test_lower_balloon_shows_more(self):
        self.assertAlmostEqual(budget(97.5, 400, 80, 104)["window_px"], 71.1, 1)
        self.assertGreater(budget(30, 400, 80, 104)["window_px"], 200)


if __name__ == "__main__":
    unittest.main()
