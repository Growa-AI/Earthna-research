from __future__ import annotations

from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from .config import CLASS_NAMES
from .water_mask import water_mask_rgb

NUM_CLASSES = len(CLASS_NAMES)


class ConvBlock(nn.Module):
    def __init__(self, cin: int, cout: int):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(cin, cout, 3, padding=1, bias=False),
            nn.BatchNorm2d(cout),
            nn.ReLU(inplace=True),
            nn.Conv2d(cout, cout, 3, padding=1, bias=False),
            nn.BatchNorm2d(cout),
            nn.ReLU(inplace=True),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


class QatarVegUNet(nn.Module):
    """Compact U-Net for RGB vegetation / crop / water segmentation."""

    def __init__(self, in_ch: int = 3, n_classes: int = NUM_CLASSES, base: int = 32):
        super().__init__()
        self.enc1 = ConvBlock(in_ch, base)
        self.enc2 = ConvBlock(base, base * 2)
        self.enc3 = ConvBlock(base * 2, base * 4)
        self.enc4 = ConvBlock(base * 4, base * 8)
        self.pool = nn.MaxPool2d(2)
        self.bottleneck = ConvBlock(base * 8, base * 16)
        self.up4 = nn.ConvTranspose2d(base * 16, base * 8, 2, stride=2)
        self.dec4 = ConvBlock(base * 16, base * 8)
        self.up3 = nn.ConvTranspose2d(base * 8, base * 4, 2, stride=2)
        self.dec3 = ConvBlock(base * 8, base * 4)
        self.up2 = nn.ConvTranspose2d(base * 4, base * 2, 2, stride=2)
        self.dec2 = ConvBlock(base * 4, base * 2)
        self.up1 = nn.ConvTranspose2d(base * 2, base, 2, stride=2)
        self.dec1 = ConvBlock(base * 2, base)
        self.head = nn.Conv2d(base, n_classes, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        e1 = self.enc1(x)
        e2 = self.enc2(self.pool(e1))
        e3 = self.enc3(self.pool(e2))
        e4 = self.enc4(self.pool(e3))
        b = self.bottleneck(self.pool(e4))
        d4 = self.dec4(torch.cat([self.up4(b), e4], dim=1))
        d3 = self.dec3(torch.cat([self.up3(d4), e3], dim=1))
        d2 = self.dec2(torch.cat([self.up2(d3), e2], dim=1))
        d1 = self.dec1(torch.cat([self.up1(d2), e1], dim=1))
        return self.head(d1)


def pick_device(name: str = "auto") -> torch.device:
    if name == "cpu":
        return torch.device("cpu")
    if name == "cuda":
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA requested but not available")
        return torch.device("cuda")
    if name == "mps":
        if not getattr(torch.backends, "mps", None) or not torch.backends.mps.is_available():
            raise RuntimeError("MPS requested but not available")
        return torch.device("mps")
    # auto
    if torch.cuda.is_available():
        return torch.device("cuda")
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def load_model(weights: str | Path | None, device: torch.device) -> QatarVegUNet:
    model = QatarVegUNet()
    if weights:
        state = torch.load(weights, map_location=device)
        model.load_state_dict(state["model"] if isinstance(state, dict) and "model" in state else state)
    model.to(device)
    model.eval()
    return model


def spectral_prior_logits(rgb: np.ndarray) -> np.ndarray:
    """
    Bootstrap class scores from RGB (used when untrained / as auxiliary prior).
    Returns HxWxC float32 logits-like scores.
    """
    r = rgb[..., 0].astype(np.float32)
    g = rgb[..., 1].astype(np.float32)
    b = rgb[..., 2].astype(np.float32)
    mean = (r + g + b) / 3.0
    exg = (2 * g - r - b) / (r + g + b + 1.0)
    darkness = 1.0 - mean / 255.0
    wm = water_mask_rgb(rgb)

    h, w = r.shape
    scores = np.zeros((h, w, NUM_CLASSES), dtype=np.float32)
    # background prior
    scores[..., 0] = 0.15
    # tree canopy: dark olive discs
    scores[..., 1] = (
        0.55 * (mean < 120).astype(np.float32)
        + 0.35 * np.clip(exg + 0.05, 0, 1)
        + 0.45 * darkness
    )
    # lawn / turf: brighter green
    scores[..., 2] = (
        0.65 * np.clip(exg, 0, 1)
        + 0.25 * ((mean > 70) & (mean < 170)).astype(np.float32)
        - 0.25 * (mean < 60).astype(np.float32)
    )
    # crop fields: large homogeneous mild green / yellow-green
    scores[..., 3] = (
        0.45 * np.clip(exg + 0.02, 0, 1)
        + 0.25 * ((g > r - 5) & (g > 50)).astype(np.float32)
        + 0.15 * ((mean > 80) & (mean < 160)).astype(np.float32)
    )
    # scrub
    scores[..., 4] = 0.35 * np.clip(exg, 0, 1) * (mean < 140).astype(np.float32)
    # mangrove-like: dark green near water tones but not water itself
    scores[..., 5] = (
        0.4 * (mean < 100).astype(np.float32)
        + 0.35 * np.clip(exg, 0, 1)
        + 0.2 * (b > 40).astype(np.float32)
    )
    # greenhouse: bright cyan/white rectangular roofs (approx)
    scores[..., 6] = 0.5 * ((mean > 170) & (np.abs(r - g) < 25) & (b > 140)).astype(np.float32)
    # water
    scores[..., 7] = wm.astype(np.float32) * 2.5

    # Kill veg scores on water
    scores[wm, 1:7] = -1.0
    return scores


@torch.no_grad()
def predict_tile(
    model: QatarVegUNet,
    rgb: np.ndarray,
    device: torch.device,
    conf_threshold: float = 0.22,
    blend_prior: float = 0.55,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Returns (class_map HxW uint8, confidence HxW float32).
    Blends neural logits with spectral prior so untrained weights still work,
    and trained weights remain dominant when blend_prior is lowered.
    """
    x = torch.from_numpy(rgb.astype(np.float32) / 255.0).permute(2, 0, 1).unsqueeze(0)
    x = x.to(device)
    logits = model(x)
    # Match spatial size if needed
    if logits.shape[-2:] != x.shape[-2:]:
        logits = F.interpolate(logits, size=x.shape[-2:], mode="bilinear", align_corners=False)
    nn_prob = torch.softmax(logits, dim=1)[0].detach().cpu().numpy()  # C,H,W

    prior = spectral_prior_logits(rgb)  # H,W,C
    prior_t = np.moveaxis(prior, -1, 0)
    # Softmax prior
    prior_t = prior_t - prior_t.max(axis=0, keepdims=True)
    prior_prob = np.exp(prior_t)
    prior_prob = prior_prob / (prior_prob.sum(axis=0, keepdims=True) + 1e-6)

    # If model is randomly initialized, prior carries the map; after training, lower blend_prior.
    mix = (1.0 - blend_prior) * nn_prob + blend_prior * prior_prob
    conf = mix.max(axis=0)
    cls = mix.argmax(axis=0).astype(np.uint8)
    cls[conf < conf_threshold] = 0

    # Hard water exclusion
    wm = water_mask_rgb(rgb)
    cls[wm] = 7
    conf[wm] = 1.0
    return cls, conf.astype(np.float32)
