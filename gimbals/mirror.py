"""Gremsy T7 driver, MAVLink Gimbal v2, matching Gremsy's gSDK.

The mirror sits where the camera lens would face, so its normal is the gimbal's
forward axis. The T7 holds that axis steady against balloon motion by itself."""
from math import nan

from .geometry import quaternion, quaternion_forward

LOCKS = 4 | 8 | 16  # roll, pitch and yaw lock
YAW_LOCK = 16
COMPONENTS = {154, 171, 172, 173, 174, 175}


class GremsyT7:
    def __init__(self, link, clock, yaw_offset=0.0, pitch_offset=0.0):
        self.link, self.clock = link, clock
        self.yaw_offset, self.pitch_offset = yaw_offset, pitch_offset
        self.address = None
        self.last = None       # (time, pitch, yaw) as reported
        self.fault = 0
        self.beat = -1e9

    @classmethod
    def connect(cls, port, baud, clock, **offsets):
        import os
        os.environ["MAVLINK20"] = "1"
        from pymavlink import mavutil
        link = mavutil.mavlink_connection(port, baud=baud, source_system=1,
                                          source_component=191)
        return cls(link, clock, **offsets)

    def poll(self):
        now = self.clock()
        if now - self.beat >= 1:
            # onboard controller, no autopilot, active
            self.link.mav.heartbeat_send(18, 8, 0, 0, 4)
            self.beat = now
        while (m := self.link.recv_match(blocking=False)) is not None:
            source = (m.get_srcSystem(), m.get_srcComponent())
            if source[1] not in COMPONENTS or self.address not in (None, source):
                continue
            kind = m.get_type()
            if kind == "HEARTBEAT":
                self.address = source
            elif kind == "SYS_STATUS":
                self.fault = m.errors_count2
            elif kind == "GIMBAL_DEVICE_ATTITUDE_STATUS" and m.flags & YAW_LOCK:
                # Without yaw lock the yaw is relative to the swinging balloon.
                try:
                    self.last = (now, *quaternion_forward(m.q))
                except ValueError:
                    pass

    def attitude(self, max_age=0.5):
        """True pitch and compass bearing, or None when stale or faulted."""
        if self.last is None or self.fault or self.clock() - self.last[0] > max_age:
            return None
        return (self.last[1] - self.pitch_offset,
                (self.last[2] - self.yaw_offset) % 360)

    def point(self, pitch, bearing):
        if self.address is None:
            return
        if not -90 <= pitch <= 0:
            raise ValueError("mirror must face down or level")
        q = quaternion(pitch + self.pitch_offset, bearing + self.yaw_offset)
        self.link.mav.gimbal_device_set_attitude_send(
            *self.address, LOCKS, q, nan, nan, nan)

    def close(self):
        self.link.close()
