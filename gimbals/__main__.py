"""python3 -m gimbals sim | budget | check | calibrate | run"""
import argparse
import threading
import time
import tomllib

from .budget import budget
from .mount import SerialLink, UdpLink, WaveMount

HELP = """Commands (A or B first):
  A start | A park        begin tracking, or stop and turn the mirror down
  A yaw 0.1 | A pitch -0.1   trim the mirror, degrees
  A jog 1 0.5             move one mount axis by degrees (only while parked)
  A height 30             metres between telescope and mirror
  status | stop | quit    stop parks both stations"""


def open_mount(cfg):
    where = cfg["mount"]
    link = (UdpLink(where[4:]) if where.startswith("udp:")
            else SerialLink(where, cfg.get("mount_baud", 115200)))
    return WaveMount(link, cfg.get("signs", [1, 1]))


def open_mirror(cfg):
    from .mirror import GremsyT7
    return GremsyT7.connect(cfg["mirror_port"], cfg.get("mirror_baud", 57600),
                            time.monotonic, yaw_offset=cfg["yaw_offset"],
                            pitch_offset=cfg["pitch_offset"])


def open_camera(cfg):
    from .beacon import GuideCamera
    return GuideCamera(cfg["guide_camera"], time.monotonic, cfg["boresight"], cfg["to_axes"])


def place(cfg):
    return cfg["lat"], cfg["lon"], cfg["elevation_m"]


def zero(mount, name):
    answer = input(f"Station {name}: is the tube exactly vertical and clear to move? (yes) ")
    if answer.strip().lower() != "yes":
        raise SystemExit("Stopped. Nothing was moved.")
    mount.set_zero()


def jog(mount, index, degrees_, speed=0.4):
    """Small supervised move that stops itself."""
    if not 0 < abs(degrees_) <= 5:
        raise ValueError("jog is limited to 5 degrees at a time")
    start = mount.angles()[index]
    deadline = time.monotonic() + abs(degrees_) / speed + 3
    try:
        while time.monotonic() < deadline:
            angles = mount.angles()
            left = degrees_ - (angles[index] - start)
            if left * degrees_ <= 0 or abs(left) < 0.005:
                return
            rates = [0, 0]
            rates[index] = max(-speed, min(speed, left * 3))
            mount.set_rates(rates, angles)
            time.sleep(0.03)
        raise RuntimeError("the axis did not reach its target")
    finally:
        mount.stop()


def check(config):
    """Reads every device. Sends no motion (opening a mount stops its axes)."""
    for name, cfg in config["stations"].items():
        for label, test in (("mount", check_mount), ("mirror", check_mirror),
                            ("guide camera", check_camera)):
            try:
                print(f"{name} {label}: {test(cfg)}")
            except Exception as error:
                print(f"{name} {label}: FAILED, {error}")


def check_mount(cfg):
    mount = open_mount(cfg)
    cpr = [a.cpr for a in mount.axes]
    mount.link.close()
    return f"ok, counts per turn {cpr}"


def check_mirror(cfg):
    mirror = open_mirror(cfg)
    try:
        end = time.monotonic() + 5
        while time.monotonic() < end:
            mirror.poll()
            if mirror.attitude():
                return "ok, pitch {:.2f}, bearing {:.2f}".format(*mirror.attitude())
            time.sleep(0.02)
        if mirror.fault:
            raise RuntimeError(f"gimbal reports fault {mirror.fault}")
        raise RuntimeError("heartbeat but no yaw-locked attitude" if mirror.address
                           else "no heartbeat; check baud rate and MAVLink mode")
    finally:
        mirror.close()


def check_camera(cfg):
    camera = open_camera(cfg)
    spot = camera.pixel()
    camera.close()
    return f"ok, beacon at {spot}" if spot else "ok, but two beacon LEDs not found"


def calibrate(config, name, step=0.5):
    """Use two lamps on something FIXED, not the balloon."""
    from .beacon import solve_matrix
    cfg = config["stations"][name]
    mount, camera = open_mount(cfg), open_camera(cfg)

    def look():
        time.sleep(0.5)
        for _ in range(5):
            camera.pixel()  # drop buffered frames
        spot = camera.pixel()
        if spot is None:
            raise SystemExit("Lamps lost. Use a smaller step or adjust threshold.")
        return spot

    try:
        zero(mount, name)
        input("Centre the lamps in the MAIN telescope, then press Enter. ")
        home, moves = look(), []
        for axis in (0, 1):
            jog(mount, axis, step)
            there = look()
            moves.append((there[0] - home[0], there[1] - home[1]))
            jog(mount, axis, -step)
        matrix = solve_matrix(*moves, step)
    finally:
        mount.stop()
        camera.close()
    print("boresight = [{:.1f}, {:.1f}]".format(*home))
    print("to_axes = [[{:.6f}, {:.6f}], [{:.6f}, {:.6f}]]".format(*matrix[0], *matrix[1]))
    print("Signs: axis 1 must have tipped the tube 90 deg clockwise of polar_bearing, and\n"
          "axis 2 toward polar_bearing. If not, flip that sign and calibrate again.")


def run(config, names):
    from .station import Station
    stations, locks, halt = {}, {}, threading.Event()
    threads = []

    def loop(station, lock):
        try:
            while not halt.is_set():
                began = time.monotonic()
                with lock:
                    station.step()
                halt.wait(max(0.0, 0.05 - (time.monotonic() - began)))
        except Exception as error:
            print(f"\n{station.name}: {error}. Parking everything.")
            halt.set()
        finally:
            with lock:
                try:
                    station.park()
                except Exception as error:
                    print(f"\n{station.name}: PARK FAILED ({error}). CUT MOUNT POWER NOW.")

    try:
        for name in names:
            cfg = config["stations"][name]
            mount = open_mount(cfg)
            zero(mount, name)
            stations[name] = Station(
                name, open_mirror(cfg), mount, open_camera(cfg), time.monotonic, time.time,
                place(cfg), place(config["target"]), cfg["polar_bearing"], cfg["height_m"])
            locks[name] = threading.Lock()
        threads = [threading.Thread(target=loop, args=(stations[n], locks[n])) for n in names]
        for t in threads:
            t.start()
        print(HELP)
        while not halt.is_set():
            words = input("> ").split()
            try:
                if not words:
                    continue
                if words[0] == "quit":
                    break
                if words[0] in ("stop", "status"):
                    for n, s in stations.items():
                        with locks[n]:
                            if words[0] == "stop":
                                s.park()
                            error = "-" if s.error is None else f"{s.error:.3f} deg"
                            print(n, s.state, s.locks, "telescope error", error)
                    continue
                name, action, *rest = words
                s, v = stations[name.upper()], [float(x) for x in rest]
                with locks[name.upper()]:
                    if action == "start": s.start()
                    elif action == "park": s.park()
                    elif action == "yaw": s.mirror.yaw_offset += v[0]
                    elif action == "pitch": s.mirror.pitch_offset += v[0]
                    elif action == "height": s.set_height(v[0])
                    elif action == "jog":
                        if s.active or int(v[0]) not in (1, 2):
                            raise ValueError("park first, then jog axis 1 or 2")
                        jog(s.mount, int(v[0]) - 1, v[1])
                    else: raise ValueError("unknown command")
                    if action in ("yaw", "pitch"):
                        print(f"yaw_offset = {s.mirror.yaw_offset:.3f}  "
                              f"pitch_offset = {s.mirror.pitch_offset:.3f}")
            except (ValueError, KeyError, IndexError, RuntimeError) as error:
                print("Not done:", error)
                print(HELP)
    except (KeyboardInterrupt, EOFError):
        pass
    finally:
        halt.set()
        for t in threads:
            t.join()


def main():
    parser = argparse.ArgumentParser(prog="python3 -m gimbals")
    sub = parser.add_subparsers(dest="job", required=True)
    p = sub.add_parser("sim", help="fly all four simulated gimbals")
    p.add_argument("--sway", type=float, default=1.0, help="peak balloon sway, metres")
    p.add_argument("--height", type=float, default=97.5, help="metres")
    p = sub.add_parser("budget", help="predict the image")
    p.add_argument("--height", type=float, default=97.5)
    p.add_argument("--focal", type=float, default=400)
    p.add_argument("--aperture", type=float, default=80)
    p.add_argument("--mirror", type=float, default=104)
    for job in ("check", "calibrate", "run"):
        p = sub.add_parser(job)
        p.add_argument("--config", default="config.toml")
        if job == "calibrate":
            p.add_argument("station", choices=["A", "B"])
        if job == "run":
            p.add_argument("--only", choices=["A", "B"], help="one station")
    args = parser.parse_args()
    if args.job == "sim":
        from .sim import run as simulate
        for key, value in simulate(sway=args.sway, height=args.height).items():
            print(f"{key:8} {value:.4f}" if isinstance(value, float) else f"{key:8} {value}")
    elif args.job == "budget":
        for key, value in budget(args.height, args.focal, args.aperture, args.mirror).items():
            print(f"{key:18} {value:8.2f}")
    else:
        with open(args.config, "rb") as f:
            config = tomllib.load(f)
        if args.job == "check": check(config)
        elif args.job == "calibrate": calibrate(config, args.station)
        else: run(config, [args.only] if args.only else list(config["stations"]))


if __name__ == "__main__":
    main()
