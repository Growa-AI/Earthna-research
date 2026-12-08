from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
from torch.utils.data import DataLoader, Dataset

from .model import NUM_CLASSES, QatarVegUNet, pick_device


class VegMaskDataset(Dataset):
    def __init__(self, images: Path, masks: Path):
        self.images = sorted(
            [p for p in images.iterdir() if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".tif"}]
        )
        self.masks = masks
        if not self.images:
            raise FileNotFoundError(f"No images in {images}")

    def __len__(self) -> int:
        return len(self.images)

    def __getitem__(self, idx: int):
        ip = self.images[idx]
        mp = self.masks / f"{ip.stem}.png"
        if not mp.exists():
            mp = self.masks / ip.name
        rgb = np.asarray(Image.open(ip).convert("RGB"), dtype=np.uint8)
        mask = np.asarray(Image.open(mp).convert("L"), dtype=np.uint8)
        if mask.shape != rgb.shape[:2]:
            mask = np.array(
                Image.fromarray(mask).resize((rgb.shape[1], rgb.shape[0]), Image.NEAREST)
            )
        x = torch.from_numpy(rgb.astype(np.float32) / 255.0).permute(2, 0, 1)
        y = torch.from_numpy(mask.astype(np.int64))
        y = torch.clamp(y, 0, NUM_CLASSES - 1)
        return x, y


def run_train(args: argparse.Namespace) -> int:
    device = pick_device(args.device)
    ds = VegMaskDataset(Path(args.images), Path(args.masks))
    dl = DataLoader(ds, batch_size=4, shuffle=True, num_workers=0)
    model = QatarVegUNet().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr)

    model.train()
    for epoch in range(args.epochs):
        total = 0.0
        n = 0
        for x, y in dl:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            logits = model(x)
            if logits.shape[-2:] != y.shape[-2:]:
                logits = F.interpolate(logits, size=y.shape[-2:], mode="bilinear", align_corners=False)
            loss = F.cross_entropy(logits, y)
            loss.backward()
            opt.step()
            total += float(loss.item())
            n += 1
        print(f"epoch {epoch+1}/{args.epochs} loss={total / max(1, n):.4f}")

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    torch.save({"model": model.state_dict(), "num_classes": NUM_CLASSES}, out)
    print(f"wrote weights → {out}")
    return 0
