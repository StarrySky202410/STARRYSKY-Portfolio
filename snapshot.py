"""Import the published STARRYSKY snapshot once and restore its original MP4 for Pages."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import os
import subprocess


ROOT = Path("site")
MOVIE = "media/project-videos/tongyou.mp4"
CHUNK = 96 * 1024 * 1024
PARTS = [Path("parts/tongyou.mp4.01"), Path("parts/tongyou.mp4.02")]


def digest(path):
    with path.open("rb") as src:
        return sha256(src.read()).hexdigest()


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

        def download(item):
            expected, name = item
            dest = ROOT / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            for attempt in range(3):
                result = subprocess.run([
                    "curl", "--silent", "--fail", "--proto", "=https",
                    "--connect-timeout", "20", "--max-time", "360",
                    "--retry", "3", "--retry-delay", "2", "--retry-all-errors",
                    "--continue-at", "-", "--output", str(dest),
                    origin if name == "index.html" else origin + name,
                ])
                if dest.is_file() and digest(dest) == expected:
                    print("Verified", name, flush=True)
                    return
                if result.returncode == 0 or result.returncode == 33:
                    dest.unlink(missing_ok=True)
            raise RuntimeError(f"Failed to verify {name} (curl {result.returncode})")

        with ThreadPoolExecutor(max_workers=5) as pool:
            list(pool.map(download, sorted(files, key=lambda item: item[1] != MOVIE)))
        PARTS[0].parent.mkdir()
        with movie.open("rb") as src:
            for part in PARTS:
                part.write_bytes(src.read(CHUNK))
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
