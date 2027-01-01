"""Sky-Watcher Wave 150i driver, using the published motor controller protocol.

The framing, status bits and speed formula were checked against INDI's
indi-eqmod driver. Only rate mode is used, never GOTO."""
import socket

CENTER = 0x800000
LOW_GEAR_MAX = 0.53  # deg/s; 128x sidereal, the gear change INDI uses
SHORTEST_PERIOD = 6


class MountError(RuntimeError):
    pass


def encode24(n):
    return n.to_bytes(3, "little").hex().upper()


def decode24(text):
    if len(text) != 6:
        raise MountError(f"expected 6 hex digits, got {text!r}")
    return int.from_bytes(bytes.fromhex(text), "little")


class UdpLink:
    """The mount's own Wi-Fi."""

    def __init__(self, host, port=11880, timeout=0.15):
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock.connect((host, port))
        self.timeout = timeout

    def ask(self, command):
        # Drop any reply that arrived after an earlier timeout.
        self.sock.setblocking(False)
        try:
            while True:
                self.sock.recv(64)
        except (BlockingIOError, ConnectionError):
            pass
        self.sock.settimeout(self.timeout)
        self.sock.send(command)
        return self.sock.recv(64)

    def close(self):
        self.sock.close()


class SerialLink:
    """USB or an EQMOD cable. Preferred: no Wi-Fi dropouts."""

    def __init__(self, port, baud=115200, timeout=0.15):
        import serial
        self.port = serial.Serial(port, baud, timeout=timeout)

    def ask(self, command):
        self.port.reset_input_buffer()
        self.port.write(command)
        return self.port.read_until(b"\r")

    def close(self):
        self.port.close()


class Axis:
    def __init__(self, link, number, sign=1, max_rate=8.0):
        self.link, self.number, self.sign = link, number, sign
        self.max_rate = max_rate
        self.cpr = decode24(self.ask("a"))
        self.clock = decode24(self.ask("b"))
        self.ratio = int(self.ask("g"), 16)
        if not (self.cpr and self.clock and self.ratio):
            raise MountError("mount returned zero for a gearing constant")
        self.ask("F")
        self.mode = None
        self.zero = CENTER
        self.stop()

    def ask(self, letter, data=""):
        command = f":{letter}{self.number}{data}\r".encode()
        # Every command used here is safe to repeat.
        for attempt in range(3):
            try:
                reply = self.link.ask(command)
            except OSError:
                continue
            if reply.startswith(b"!"):
                raise MountError(f"{command!r} refused: {reply!r}")
            if reply.startswith(b"=") and reply.endswith(b"\r"):
                return reply[1:-1].decode("ascii")
        raise MountError(f"no valid answer to {command!r}")

    def counts(self):
        return decode24(self.ask("j"))

    def angle(self):
        return self.sign * (self.counts() - self.zero) * 360 / self.cpr

    def running(self):
        return bool(int(self.ask("f")[1], 16) & 1)

    def set_zero(self):
        self.zero = self.counts()

    def stop(self):
        self.ask("K")

    def set_rate(self, rate):
        """Ask for deg/s. Returns at once; call again each control step.

        The controller cannot reverse or change gear while turning. Those
        changes first stop the axis, then start it on a later call."""
        rate = max(-self.max_rate, min(self.max_rate, rate))
        running = self.running()
        speed = abs(rate)
        if speed < 0.0005:
            if running:
                self.stop()
            return
        fast = speed > LOW_GEAR_MAX
        mode = ("3" if fast else "1") + ("0" if rate * self.sign > 0 else "1")
        if running and (fast or mode != self.mode):
            if mode != self.mode or abs(speed - self.speed) > 0.1 * self.speed:
                self.stop()
            return
        period = self.clock * 360 / (self.cpr * speed) * (self.ratio if fast else 1)
        period = max(SHORTEST_PERIOD, min(0xFFFFFF, round(period)))
        if not running:
            self.ask("G", mode)
        self.ask("I", encode24(period))
        if not running:
            self.ask("J")
        self.mode, self.speed = mode, speed


class WaveMount:
    def __init__(self, link, signs=(1, 1), limit=35.0, max_rate=8.0):
        self.link, self.limit = link, limit
        self.axes = [Axis(link, i + 1, signs[i], max_rate) for i in (0, 1)]

    def set_zero(self):
        """Call with the tube exactly vertical."""
        for axis in self.axes:
            axis.set_zero()

    def angles(self):
        return tuple(axis.angle() for axis in self.axes)

    def set_rates(self, rates, angles):
        """Apply rates. Motion further past a soft limit becomes zero."""
        for axis, rate, angle in zip(self.axes, rates, angles):
            if abs(angle) >= self.limit and rate * angle > 0:
                rate = 0
            axis.set_rate(rate)

    def stop(self):
        """Try both axes even if the first fails."""
        failed = None
        for axis in self.axes:
            try:
                axis.stop()
            except Exception as error:
                failed = error
        if failed:
            raise failed
