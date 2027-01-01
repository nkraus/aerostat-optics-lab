"""Sun position, accurate to about 0.02 deg. Used only to keep optics off the sun."""
from math import asin, atan2, cos, degrees, radians, sin

from .geometry import from_azel


def sun_direction(unix_time, lat, lon):
    days = unix_time / 86400 + 2440587.5 - 2451545.0
    mean_lon = 280.460 + 0.9856474 * days
    g = radians(357.528 + 0.9856003 * days)
    ecl = radians(mean_lon + 1.915 * sin(g) + 0.020 * sin(2 * g))
    tilt = radians(23.439 - 4e-7 * days)
    dec = asin(sin(tilt) * sin(ecl))
    ra = atan2(cos(tilt) * sin(ecl), cos(ecl))
    hour = radians(280.46061837 + 360.98564736629 * days + lon) - ra
    phi = radians(lat)
    el = asin(sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(hour))
    az = atan2(-sin(hour) * cos(dec),
               sin(dec) * cos(phi) - cos(dec) * cos(hour) * sin(phi))
    return from_azel(degrees(az), degrees(el))
