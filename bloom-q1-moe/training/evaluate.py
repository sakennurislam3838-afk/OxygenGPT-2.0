"""Evaluate next-token loss and perplexity on a held-out token stream."""
import argparse
import json
import math
import numpy as np
import torch
from src.model import BloomQ1MoE


@torch.no_grad()
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="config/model.json")
    parser.add_argument("--data", default="data/processed/validation.bin")
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--seq-len", type=int, default=512)
    parser.add_argument("--batches", type=int, default=100)
    parser.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    args = parser.parse_args()
    cfg = json.load(open(args.config, encoding="utf-8"))
    device = torch.device(args.device)
    model = BloomQ1MoE(cfg).to(device)
    state = torch.load(args.checkpoint, map_location=device, weights_only=False)
    model.load_state_dict(state["model"])
    model.eval()
    tokens = np.memmap(args.data, dtype=np.uint32, mode="r")
    losses = []
    stride = args.seq_len + 1
    for i in range(min(args.batches, max(0, len(tokens) // stride))):
        chunk = torch.tensor(np.asarray(tokens[i * stride:(i + 1) * stride], dtype=np.int64), device=device)
        result = model(chunk[:-1].unsqueeze(0), chunk[1:].unsqueeze(0))
        losses.append(float(result["loss"].item()))
    if not losses:
        raise RuntimeError("Validation file is empty or too small")
    mean_loss = sum(losses) / len(losses)
    print(json.dumps({"validation_loss": mean_loss, "perplexity": math.exp(min(mean_loss, 20)), "batches": len(losses)}, indent=2))


if __name__ == "__main__":
    main()
