"""Minimal from-scratch pretraining loop. Run on a CUDA GPU for practical throughput."""
import argparse
import json
import math
import random
from pathlib import Path
import numpy as np
import torch
from torch.utils.data import IterableDataset, DataLoader
from tqdm import tqdm
from src.model import BloomQ1MoE


class TokenStream(IterableDataset):
    def __init__(self, file_path, seq_len):
        self.file_path = str(file_path)
        self.seq_len = seq_len

    def __iter__(self):
        data = np.memmap(self.file_path, dtype=np.uint32, mode="r")
        usable = (len(data) // (self.seq_len + 1)) * (self.seq_len + 1)
        for start in range(0, usable, self.seq_len + 1):
            chunk = np.asarray(data[start:start + self.seq_len + 1], dtype=np.int64)
            if len(chunk) == self.seq_len + 1:
                yield torch.from_numpy(chunk[:-1]), torch.from_numpy(chunk[1:])


def save_checkpoint(path, model, optimizer, step, cfg):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    torch.save({
        "step": step,
        "model": model.state_dict(),
        "optimizer": optimizer.state_dict(),
        "config": cfg,
        "python_rng": random.getstate(),
        "torch_rng": torch.get_rng_state(),
        "numpy_rng": np.random.get_state()
    }, path)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="config/model.json")
    parser.add_argument("--train-bin", default="data/processed/train.bin")
    parser.add_argument("--steps", type=int, default=1000)
    parser.add_argument("--batch-size", type=int, default=1)
    parser.add_argument("--seq-len", type=int, default=512)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--checkpoint-every", type=int, default=250)
    parser.add_argument("--resume", default="")
    parser.add_argument("--out", default="checkpoints/bloom-q1-moe.pt")
    parser.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    args = parser.parse_args()

    with open(args.config, encoding="utf-8") as f:
        cfg = json.load(f)
    cfg["max_seq_len"] = max(cfg["max_seq_len"], args.seq_len)
    device = torch.device(args.device)
    if device.type == "cpu":
        print("WARNING: CPU training is for debugging only; full pretraining will be extremely slow.")
    model = BloomQ1MoE(cfg).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, betas=(0.9, 0.95), weight_decay=0.1)
    start_step = 0
    if args.resume:
        checkpoint = torch.load(args.resume, map_location=device, weights_only=False)
        model.load_state_dict(checkpoint["model"])
        optimizer.load_state_dict(checkpoint["optimizer"])
        start_step = int(checkpoint["step"]) + 1
        if "torch_rng" in checkpoint:
            torch.set_rng_state(checkpoint["torch_rng"].cpu())

    dataset = TokenStream(args.train_bin, args.seq_len)
    loader = iter(DataLoader(dataset, batch_size=args.batch_size))
    model.train()
    progress = tqdm(range(start_step, args.steps), initial=start_step, total=args.steps)
    for step in progress:
        try:
            x, y = next(loader)
        except StopIteration:
            loader = iter(DataLoader(dataset, batch_size=args.batch_size))
            x, y = next(loader)
        x, y = x.to(device), y.to(device)
        optimizer.zero_grad(set_to_none=True)
        with torch.autocast(device_type=device.type, dtype=torch.bfloat16,
                            enabled=(device.type == "cuda" and torch.cuda.is_bf16_supported())):
            result = model(x, y)
            loss = result["loss"]
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        progress.set_postfix(loss=f"{loss.item():.4f}", router=f"{result['router_aux_loss'].item():.3f}")
        if (step + 1) % args.checkpoint_every == 0:
            save_checkpoint(args.out, model, optimizer, step, cfg)
    save_checkpoint(args.out, model, optimizer, args.steps - 1, cfg)
    print(f"Checkpoint saved: {args.out}")


if __name__ == "__main__":
    main()
