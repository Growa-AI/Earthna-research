from __future__ import annotations

import numpy as np


def water_mask_rgb(rgb: np.ndarray) -> np.ndarray:
    """
    Boolean mask True = open water / sea / pool (exclude from vegetation export).
    Qatar coastal turquoise + deep blue + dark marina water.
    """
    r = rgb[..., 0].astype(np.float32)
    g = rgb[..., 1].astype(np.float32)
    b = rgb[..., 2].astype(np.float32)
    mean = (r + g + b) / 3.0

    # Strong blue dominance (open water / gulf).
    blue_dom = (b > g + 12) & (b > r + 18) & (b > 70)
    # Turquoise shallow coastal water.
    turquoise = (b > 90) & (g > 70) & (b >= g - 5) & (b > r + 10) & (mean < 180)
    # Very dark water / shadows over water.
    dark_water = (mean < 55) & (b >= g) & (b >= r - 5)

    return blue_dom | turquoise | dark_water


def apply_water_exclusion(class_map: np.ndarray, rgb: np.ndarray, water_class: int = 7) -> np.ndarray:
    """Force water pixels to water_class and clear veg predictions on water."""
    out = class_map.copy()
    wm = water_mask_rgb(rgb)
    out[wm] = water_class
    return out
