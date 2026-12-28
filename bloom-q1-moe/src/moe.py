"""Top-2 sparse Mixture-of-Experts feed-forward layer."""
import torch
import torch.nn as nn
import torch.nn.functional as F


class SwiGLUExpert(nn.Module):
    def __init__(self, d_model: int, hidden_size: int):
        super().__init__()
        self.gate_proj = nn.Linear(d_model, hidden_size, bias=False)
        self.up_proj = nn.Linear(d_model, hidden_size, bias=False)
        self.down_proj = nn.Linear(hidden_size, d_model, bias=False)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.down_proj(F.silu(self.gate_proj(x)) * self.up_proj(x))


class Top2MoE(nn.Module):
    """Token-choice Top-2 router. All experts are trained; two are active per token."""
    def __init__(self, d_model: int, hidden_size: int, n_experts: int = 8):
        super().__init__()
        if n_experts < 2:
            raise ValueError("Top-2 routing requires at least two experts")
        self.n_experts = n_experts
        self.router = nn.Linear(d_model, n_experts, bias=False)
        self.experts = nn.ModuleList(
            [SwiGLUExpert(d_model, hidden_size) for _ in range(n_experts)]
        )

    def forward(self, x: torch.Tensor):
        # x: [batch, sequence, hidden]
        batch, seq, hidden = x.shape
        flat = x.reshape(-1, hidden)
        logits = self.router(flat).float()
        probs = F.softmax(logits, dim=-1)
        weights, indices = torch.topk(probs, k=2, dim=-1)
        weights = weights / weights.sum(dim=-1, keepdim=True).clamp_min(1e-9)

        output = torch.zeros_like(flat)
        for expert_id, expert in enumerate(self.experts):
            token_slots, top_slots = torch.where(indices == expert_id)
            if token_slots.numel() == 0:
                continue
            expert_input = flat.index_select(0, token_slots)
            expert_output = expert(expert_input)
            contribution = expert_output * weights[token_slots, top_slots].to(expert_output.dtype).unsqueeze(-1)
            output.index_add_(0, token_slots, contribution)

        # Switch-style balancing term: encourages probability and assignment balance.
        assignment = F.one_hot(indices, num_classes=self.n_experts).float().sum(dim=1)
        fraction = assignment.mean(dim=0)
        mean_prob = probs.mean(dim=0)
        aux_loss = self.n_experts * torch.sum(fraction.detach() * mean_prob)
        return output.view(batch, seq, hidden), aux_loss
