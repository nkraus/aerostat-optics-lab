"""Pointing geometry. Vectors are (east, north, up). Angles are degrees."""
from math import acos, asin, atan2, cos, degrees, hypot, radians, sin, sqrt

EARTH_RADIUS_M = 6371000.0
REFRACTION = 0.13  # usual coefficient for daytime terrestrial sight lines


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def unit(v):
    size = sqrt(dot(v, v))
    if size < 1e-9:
        raise ValueError("zero-length direction")
    return tuple(x / size for x in v)


def separation(a, b):
    return degrees(acos(max(-1.0, min(1.0, dot(unit(a), unit(b))))))


def from_azel(az, el):
    a, e = radians(az), radians(el)
    return (sin(a) * cos(e), cos(a) * cos(e), sin(e))


def to_azel(v):
    e, n, u = unit(v)
    return degrees(atan2(e, n)) % 360, degrees(asin(max(-1.0, min(1.0, u))))


def site_vector(origin, place):
    """Apparent vector between two (lat, lon, elevation m) points.

    Includes earth curvature and average refraction. Good to ~0.1% at 50 km."""
    lat0, lon0, h0 = origin
    lat, lon, h = place
    north = radians(lat - lat0) * EARTH_RADIUS_M
    east = radians(lon - lon0) * EARTH_RADIUS_M * cos(radians((lat + lat0) / 2))
    drop = (east**2 + north**2) * (1 - REFRACTION) / (2 * EARTH_RADIUS_M)
    return (east, north, h - h0 - drop)


def mirror_normal(to_mirror, to_target):
    """Mirror normal that folds the target into the telescope.

    to_mirror points from telescope up to mirror, to_target from mirror out to
    the scene. Light arrives along -to_target and must leave along -to_mirror."""
    d, t = unit(to_mirror), unit(to_target)
    return unit(tuple(x - y for x, y in zip(t, d)))


def seen_direction(to_mirror, normal):
    """What the telescope really looks at for a given mirror normal."""
    d, n = unit(to_mirror), unit(normal)
    k = 2 * dot(d, n)
    return tuple(x - k * y for x, y in zip(d, n))


class CrossAxis:
    """Equatorial mount laid flat (latitude 0), so both axes are horizontal.

    Axis 1 is the polar axis, pointing at compass bearing `bearing`. Axis 2 is
    carried by it. Both read zero with the tube vertical. The singular points
    sit on the horizon. An ordinary alt-az mount has its singularity at the
    zenith, exactly where the balloon is."""

    def __init__(self, bearing):
        b = radians(bearing)
        self.p = (sin(b), cos(b), 0.0)
        self.q = (cos(b), -sin(b), 0.0)  # horizontal, 90 deg clockwise of p

    def direction(self, a1, a2):
        a, b = radians(a1), radians(a2)
        return tuple(cos(b) * (sin(a) * q + cos(a) * z) + sin(b) * p
                     for p, q, z in zip(self.p, self.q, (0, 0, 1)))

    def angles(self, v):
        x, y, z = dot(v, self.q), dot(v, self.p), v[2]
        return degrees(atan2(x, z)), degrees(atan2(y, hypot(x, z)))


def quaternion(pitch, yaw):
    """Roll-free (w, x, y, z) in MAVLink's north-east-down convention."""
    p, y = radians(pitch) / 2, radians(yaw) / 2
    return (cos(p) * cos(y), -sin(p) * sin(y), sin(p) * cos(y), cos(p) * sin(y))


def quaternion_forward(q):
    """Pitch and yaw of the gimbal's forward axis, i.e. the mirror normal."""
    w, x, y, z = q
    size = w * w + x * x + y * y + z * z
    if not 0.9 < size < 1.1:
        raise ValueError("bad quaternion")
    north, east = w * w + x * x - y * y - z * z, 2 * (x * y + w * z)
    down = 2 * (x * z - w * y)
    return degrees(atan2(-down, hypot(north, east))), degrees(atan2(east, north)) % 360
