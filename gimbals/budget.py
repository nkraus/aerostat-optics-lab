"""What the picture will look like, before any money is spent."""
from math import pi


def budget(height_m, focal_mm, aperture_mm, mirror_mm, pixel_um=6.0,
           jitter_deg=0.02, jitter_hz=5.0, exposure_s=1 / 2000):
    pixel = pixel_um / focal_mm * 1e-3                # radians
    window = mirror_mm / height_m * 1e-3              # mirror seen from below
    swing = 2 * jitter_deg * pi / 180                 # a mirror doubles error
    blur = 2 * pi * jitter_hz * swing * exposure_s    # worst case, mid-swing
    return {
        "window_mrad": window * 1e3,
        "window_px": window / pixel,
        "window_at_10km_m": window * 10000,
        "wander_px": swing / pixel,
        "wander_share": swing / window,
        "exposure_blur_px": blur / pixel,
        "diffraction_px": 1.22 * 550e-9 / (min(aperture_mm, mirror_mm) * 1e-3) / pixel,
        "direct_wander_px": swing / 2 / pixel,        # camera on the same gimbal
    }
