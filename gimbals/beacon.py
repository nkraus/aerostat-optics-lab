"""Finds two LEDs fixed either side of the mirror, using a guide camera on the
telescope. Their midpoint is the mirror centre."""


def find_pair(gray, threshold=200, min_area=2, max_area=2000):
    """Midpoint (x, y) of exactly two bright spots, or None if ambiguous."""
    import cv2
    _, mask = cv2.threshold(gray, threshold, 255, cv2.THRESH_BINARY)
    count, _, stats, centres = cv2.connectedComponentsWithStats(mask)
    spots = [centres[i] for i in range(1, count)
             if min_area <= stats[i, cv2.CC_STAT_AREA] <= max_area]
    if len(spots) != 2:
        return None
    return tuple(float(a + b) / 2 for a, b in zip(*spots))


class GuideCamera:
    """to_axes is the 2x2 matrix (deg per pixel) that `calibrate` prints."""

    def __init__(self, device, clock, boresight, to_axes, threshold=200):
        import cv2
        self.cv2, self.clock = cv2, clock
        self.capture = cv2.VideoCapture(device)
        self.capture.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        if not self.capture.isOpened():
            raise RuntimeError(f"cannot open guide camera {device}")
        self.boresight, self.to_axes = boresight, to_axes
        self.threshold = threshold

    def pixel(self):
        ok, frame = self.capture.read()
        if not ok:
            return None
        if frame.ndim == 3:
            frame = self.cv2.cvtColor(frame, self.cv2.COLOR_BGR2GRAY)
        return find_pair(frame, self.threshold)

    def offset(self):
        """(time, axis 1 error, axis 2 error) in degrees, or None."""
        spot = self.pixel()
        if spot is None:
            return None
        x, y = (s - b for s, b in zip(spot, self.boresight))
        (a, b), (c, d) = self.to_axes
        return self.clock(), a * x + b * y, c * x + d * y

    def close(self):
        self.capture.release()


def solve_matrix(move1, move2, degrees_moved):
    """Pixel shifts seen after moving each axis by +degrees_moved."""
    (a, c), (b, d) = [(-x / degrees_moved, -y / degrees_moved) for x, y in (move1, move2)]
    det = a * d - b * c
    if abs(det) < 1:
        raise ValueError("axis moves look parallel or too small; recheck")
    return ((d / det, -b / det), (-c / det, a / det))
