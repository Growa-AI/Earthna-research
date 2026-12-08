from __future__ import annotations

import math
from dataclasses import dataclass
from io import BytesIO
from typing import Iterator

import numpy as np
import requests
from PIL import Image

ESRI_URL = (
    "https://services.arcgisonline.com/ArcGIS/rest/services/"
    "World_Imagery/MapServer/tile/{z}/{y}/{x}"
)


@dataclass(frozen=True)
class TileRef:
    z: int
    x: int
    y: int

    @property
    def west(self) -> float:
        return _tile_x_to_lon(self.x, self.z)

    @property
    def east(self) -> float:
        return _tile_x_to_lon(self.x + 1, self.z)

    @property
    def north(self) -> float:
        return _tile_y_to_lat(self.y, self.z)

    @property
    def south(self) -> float:
        return _tile_y_to_lat(self.y + 1, self.z)


def _tile_x_to_lon(x: int, z: int) -> float:
    return x / (2**z) * 360.0 - 180.0


def _tile_y_to_lat(y: int, z: int) -> float:
    n = math.pi - 2.0 * math.pi * y / (2**z)
    return math.degrees(math.atan(math.sinh(n)))


def lonlat_to_tile(lon: float, lat: float, z: int) -> tuple[int, int]:
    n = 2**z
    x = int((lon + 180.0) / 360.0 * n)
    lat_r = math.radians(lat)
    y = int((1.0 - math.log(math.tan(lat_r) + 1.0 / math.cos(lat_r)) / math.pi) / 2.0 * n)
    return max(0, min(n - 1, x)), max(0, min(n - 1, y))


def iter_tiles(
    west: float,
    south: float,
    east: float,
    north: float,
    zoom: int,
    max_tiles: int | None = None,
) -> Iterator[TileRef]:
    x0, y1 = lonlat_to_tile(west, south, zoom)
    x1, y0 = lonlat_to_tile(east, north, zoom)
    xa, xb = min(x0, x1), max(x0, x1)
    ya, yb = min(y0, y1), max(y0, y1)
    count = 0
    for y in range(ya, yb + 1):
        for x in range(xa, xb + 1):
            yield TileRef(z=zoom, x=x, y=y)
            count += 1
            if max_tiles is not None and count >= max_tiles:
                return


def fetch_tile_rgb(tile: TileRef, session: requests.Session | None = None) -> np.ndarray | None:
    """Return HxWx3 uint8 RGB array, or None on failure."""
    sess = session or requests.Session()
    url = ESRI_URL.format(z=tile.z, x=tile.x, y=tile.y)
    try:
        r = sess.get(url, timeout=20)
        if not r.ok:
            return None
        img = Image.open(BytesIO(r.content)).convert("RGB")
        return np.asarray(img, dtype=np.uint8)
    except Exception:
        return None


def meters_per_pixel(lat: float, zoom: int) -> float:
    return (math.cos(math.radians(lat)) * 2 * math.pi * 6378137) / (256 * (2**zoom))
