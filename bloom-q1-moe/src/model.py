"""Decoder-only Transformer with RoPE, RMSNorm, causal attention and Top-2 MoE."""
import math
import torch
import torch.nn as nn
import torch.nn.functional as F
from .moe import Top2MoE


class RMSNorm(nn.Module):
    def __init__(self, dim: int, eps: float = 1e-6):
        super().__init__()
        self.weight = nn.Parameter(torch.ones(dim))
        self.eps = eps

    def forward(self, x):
        norm = x.float().pow(2).mean(-1, keepdim=True)
        return (x * torch.rsqrt(norm + self.eps).to(x.dtype)) * self.weight


def apply_rope(q, k, theta=10000.0):
    # q,k: [B, heads, T, head_dim]
    dim = q.size(-1)
    inv_freq = 1.0 / (theta ** (torch.arange(0, dim, 2, device=q.device).float() / dim))
    positions = torch.arange(q.size(-2), device=q.device).float()
    freqs = torch.outer(positions, inv_freq)
    cos = freqs.cos()[None, None, :, :]
    sin = freqs.sin()[None, None, :, :]

    def rotate(x):
        even, odd = x[..., 0::2], x[..., 1::2]
        rotated = torch.stack((even * cos - odd * sin, even * sin + odd * cos), dim=-1)
        return rotated.flatten(-2).to(x.dtype)

    return rotate(q), rotate(k)


class CausalSelfAttention(nn.Module):
    def __init__(self, d_model: int, n_heads: int, rope_theta: float):
        super().__init__()
        if d_model % n_heads:
            raise ValueError("d_model must be divisible by n_heads")
        self.n_heads = n_heads
        self.head_dim = d_model // n_heads
        self.qkv = nn.Linear(d_model, 3 * d_model, bias=False)
        self.out = nn.Linear(d_model, d_model, bias=False)
        self.rope_theta = rope_theta

    def forward(self, x):
        b, t, c = x.shape
        q, k, v = self.qkv(x).chunk(3, dim=-1)
        q = q.view(b, t, self.n_heads, self.head_dim).transpose(1, 2)
        k = k.view(b, t, self.n_heads, self.head_dim).transpose(1, 2)
        v = v.view(b, t, self.n_heads, self.head_dim).transpose(1, 2)
        q, k = apply_rope(q, k, self.rope_theta)
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        y = y.transpose(1, 2).contiguous().view(b, t, c)
        return self.out(y)


class TransformerMoEBlock(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.attn_norm = RMSNorm(cfg["d_model"], cfg["rms_norm_eps"])
        self.attn = CausalSelfAttention(cfg["d_model"], cfg["n_heads"], cfg["rope_theta"])
        self.moe_norm = RMSNorm(cfg["d_model"], cfg["rms_norm_eps"])
        self.moe = Top2MoE(cfg["d_model"], cfg["expert_hidden_size"], cfg["n_experts"])

    def forward(self, x):
        x = x + self.attn(self.attn_norm(x))
        moe_out, aux = self.moe(self.moe_norm(x))
        return x + moe_out, aux


class BloomQ1MoE(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.token_embedding = nn.Embedding(cfg["vocab_size"], cfg["d_model"])
        self.layers = nn.ModuleList([TransformerMoEBlock(cfg) for _ in range(cfg["n_layers"])])
        self.final_norm = RMSNorm(cfg["d_model"], cfg["rms_norm_eps"])
        self.lm_head = nn.Linear(cfg["d_model"], cfg["vocab_size"], bias=False)
        if cfg.get("tie_embeddings", True):
            self.lm_head.weight = self.token_embedding.weight
        self.apply(self._init_weights)

    def _init_weights(self, module):
        if isinstance(module, nn.Linear):
            nn.init.normal_(module.weight, mean=0.0, std=self.cfg["initializer_range"])
        elif isinstance(module, nn.Embedding):
            nn.init.normal_(module.weight, mean=0.0, std=self.cfg["initializer_range"])

    def forward(self, input_ids, targets=None):
        x = self.token_embedding(input_ids)
        aux_losses = []
        for layer in self.layers:
            x, aux = layer(x)
            aux_losses.append(aux)
        logits = self.lm_head(self.final_norm(x))
        aux_loss = torch.stack(aux_losses).mean() if aux_losses else logits.new_zeros(())
        loss = None
        if targets is not None:
            loss = F.cross_entropy(logits.reshape(-1, logits.size(-1)), targets.reshape(-1))
            loss = loss + self.cfg["router_aux_loss_coef"] * aux_loss
        return {"logits": logits, "loss": loss, "router_aux_loss": aux_loss}

    @torch.no_grad()
    def generate(self, input_ids, max_new_tokens=128, temperature=0.8, top_k=50):
        self.eval()
        for _ in range(max_new_tokens):
            context = input_ids[:, -self.cfg["max_seq_len"]:]
            logits = self(context)["logits"][:, -1, :] / max(temperature, 1e-5)
            if top_k:
                values, _ = torch.topk(logits, min(top_k, logits.size(-1)))
                logits[logits < values[:, [-1]]] = -float("inf")
            probs = F.softmax(logits, dim=-1)
            next_id = torch.multinomial(probs, num_samples=1)
            input_ids = torch.cat((input_ids, next_id), dim=1)
        return input_ids
