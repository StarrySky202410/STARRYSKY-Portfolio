"""Import the published portfolio once, then rebuild it from GitHub alone."""

from concurrent.futures import ThreadPoolExecutor, as_completed
from hashlib import sha256
from http.client import HTTPException
from pathlib import Path
from tempfile import TemporaryDirectory
from time import sleep
from urllib.request import Request, urlopen
import os


ROOT = Path("site")
MOVIE = "media/project-videos/tongyou.mp4"
PARTS = [Path("parts/tongyou.mp4.01"), Path("parts/tongyou.mp4.02")]
BLOCK = 2 * 1024 * 1024
VIDEO_SIZES = {
    "aigc-avatar": 2280012, "aigc-half-wall": 25241630, "aigc-jiama": 69707833,
    "eye-research": 7089370, "office-01": 1565215, "office-02": 3380778,
    "office-03": 2050609, "office-04": 2034939, "office-05": 6270503,
    "qingyi": 86467109, "ruyu": 40906583, "tongyou": 189286545, "waterfront": 78457993,
}


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def download(origin, name, dest, start=0, total=None, expected=None):
    url = origin if name == "index.html" else origin + name
    received = bytearray()
    for attempt in range(10):
        headers = {"Accept-Encoding": "identity"}
        if total is not None:
            offset, end = start + len(received), min(total, start + BLOCK) - 1
            headers["Range"] = f"bytes={offset}-{end}"
        else:
            received.clear()
        try:
            with urlopen(Request(url, headers=headers), timeout=60) as response:
                if response.geturl() != url:
                    raise ValueError("Unexpected redirect")
                if total is not None:
                    interval = f"bytes {offset}-{end}/{total}"
                    if response.status != 206 or response.headers.get("Content-Range") != interval:
                        raise ValueError("Bad range")
                while data := response.read(65536):
                    received.extend(data)
                    if len(received) > BLOCK:
                        raise ValueError("Unexpected size")
            if total is not None and len(received) != end - start + 1:
                raise HTTPException("Interrupted transfer")
            if expected and sha256(received).hexdigest() != expected:
                raise ValueError("Unexpected content")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(received)
            return len(received)
        except (OSError, HTTPException, ValueError) as exc:
            if attempt == 9:
                raise RuntimeError(f"Could not verify {name} at {start}: {type(exc).__name__}") from None
            if total and len(received) >= min(total - start, BLOCK):
                received.clear()
            print("Retry", name, start, type(exc).__name__, flush=True)
            sleep(min(15, 1 + attempt * 2))


def import_site(origin, files):
    videos = {}
    with TemporaryDirectory(dir=".") as tmp, ThreadPoolExecutor(max_workers=10) as pool:
        jobs = []
        for checksum, name in files:
            path = ROOT / name
            if path.suffix == ".mp4":
                size = VIDEO_SIZES[path.stem]
                videos[path] = []
                for start in range(0, size, BLOCK):
                    block = Path(tmp) / f"{path.name}.{start}"
                    videos[path].append(block)
                    jobs.append(pool.submit(download, origin, name, block, start, size))
            else:
                jobs.append(pool.submit(download, origin, name, path, expected=checksum))
        done = 0
        for index, job in enumerate(as_completed(jobs), 1):
            done += job.result()
            if index % 5 == 0 or index == len(jobs):
                print(f"Received {done:,} bytes ({index}/{len(jobs)})", flush=True)
        for video, blocks in videos.items():
            video.parent.mkdir(parents=True, exist_ok=True)
            with video.open("xb") as dest:
                for block in blocks:
                    dest.write(block.read_bytes())


def main():
    catalog = Path("snapshot.sha256").read_text(encoding="utf-8")
    files = [line.split("  ", 1) for line in catalog.splitlines()]
    movie = ROOT / MOVIE
    if not (ROOT / "index.html").exists():
        origin = os.environ.get("SOURCE", "").strip().rstrip("/") + "/"
        if sha256(origin.encode()).hexdigest() != "54c12b631b1359914376e601056b057df70d26b3bc88a7d5ebac36a79788932c":
            raise SystemExit("The first import requires the original public site URL.")
        if sha256(catalog.encode()).hexdigest() != "4302a630af0443a6bf1e9989c79cd7b0e54e77971be534d72a2e5b47b9d2ee4a":
            raise SystemExit("Unexpected import manifest.")
        import_site(origin, files)
        PARTS[0].parent.mkdir()
        with movie.open("rb") as src:
            for part in PARTS:
                part.write_bytes(src.read(96 * 1024 * 1024))
            if src.read(1):
                raise ValueError("Unexpected video size")
        movie.unlink()

    if not movie.exists():
        with movie.open("xb") as dest:
            for part in PARTS:
                dest.write(part.read_bytes())
    for expected, name in files:
        if digest(ROOT / name) != expected:
            raise ValueError(f"Checksum mismatch for {name}")
    if {p.relative_to(ROOT).as_posix() for p in ROOT.rglob("*") if p.is_file()} != {n for _, n in files}:
        raise ValueError("Unexpected files in site")
    print(f"Verified {len(files)} files for STARRYSKY")


if __name__ == "__main__":
    main()
