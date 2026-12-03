"""下载 Natural Earth 10m 矢量（GeoJSON 版，公有领域）。

用法：python fetch_vectors.py [--out DIR]
"""

import argparse
from pathlib import Path

import requests

BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson"
LAYERS = [
    "ne_10m_land",
    "ne_10m_coastline",
    "ne_10m_rivers_lake_centerlines",
    "ne_10m_lakes",
]
DEFAULT_OUT = Path(__file__).resolve().parents[2] / "shared" / "geodata" / "raw" / "naturalearth"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    for layer in LAYERS:
        path = args.out / f"{layer}.geojson"
        if path.exists():
            print(f"{layer}: cached")
            continue
        r = requests.get(f"{BASE}/{layer}.geojson", timeout=300)
        r.raise_for_status()
        path.write_bytes(r.content)
        print(f"{layer}: {len(r.content) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
