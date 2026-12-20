"""Train the tiny OxygenGPT research model from scratch.

This is a learning prototype, not a competitive assistant. The included corpus is
only a smoke-test seed; meaningful language ability requires a large, licensed,
clean multilingual corpus and substantial compute.
"""
import argparse
import json
import random
from pathlib import Path

import torch

from model import OxygenGPT


def load_bytes(path):
    rows = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        item = json.loads(line)
        rows.append(item["text"].encode("utf-8"))
    if not rows:
        raise ValueError("Training file is empty")
    return torch.tensor([byte for row in rows for byte in row], dtype=torch.long)


def get_batch(data, batch_size, block_size, device):
    if len(data) <= block_size + 1:
        raise ValueError("Dataset must contain more than block_size + 1 bytes")
    starts = torch.randint(0, len(data) - block_size - 1, (batch_size,))
    x = torch.stack([data[i:i + block_size] for i in starts])
    y = torch.stack([data[i + 1:i + block_size + 1] for i in starts])
    return x.to(device), y.to(device)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="training/config.json")
    parser.add_argument("--steps", type=int, default=None)
    args = parser.parse_args()
    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    random.seed(cfg["seed"])
    torch.manual_seed(cfg["seed"])
    device = "cuda" if torch.cuda.is_available() else "cpu"
    data = load_bytes(cfg["train_file"])
    model = OxygenGPT(
        vocab_size=cfg["vocab_size"], block_size=cfg["block_size"],
        n_embd=cfg["n_embd"], n_layer=cfg["n_layer"],
        n_head=cfg["n_head"], dropout=cfg["dropout"]
    ).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=cfg["learning_rate"])
    steps = args.steps or cfg["max_steps"]
    model.train()
    for step in range(steps):
        xb, yb = get_batch(data, cfg["batch_size"], cfg["block_size"], device)
        _, loss = model(xb, yb)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        if step % cfg["eval_interval"] == 0 or step == steps - 1:
            print(f"step {step:>6} | loss {loss.item():.4f} | device {device}")
    out = Path(cfg["output_dir"])
    out.mkdir(parents=True, exist_ok=True)
    torch.save({"model": model.state_dict(), "config": cfg}, out / "oxygen-gpt-small.pt")
    print(f"Saved checkpoint: {out / 'oxygen-gpt-small.pt'}")


if __name__ == "__main__":
    main()
