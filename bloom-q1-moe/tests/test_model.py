import torch
from src.model import BloomQ1MoE
from src.moe import Top2MoE


def tiny_config():
    return {
        "vocab_size": 128, "max_seq_len": 32, "d_model": 32,
        "n_layers": 2, "n_heads": 4, "n_experts": 4,
        "expert_hidden_size": 48, "router_aux_loss_coef": 0.01,
        "tie_embeddings": True, "rope_theta": 10000.0,
        "rms_norm_eps": 1e-6, "initializer_range": 0.02
    }


def test_top2_moe_shape_and_aux_loss():
    layer = Top2MoE(32, 48, 4)
    x = torch.randn(2, 7, 32)
    y, aux = layer(x)
    assert y.shape == x.shape
    assert aux.ndim == 0
    assert torch.isfinite(aux)


def test_model_forward_and_backward():
    model = BloomQ1MoE(tiny_config())
    x = torch.randint(0, 128, (2, 8))
    y = torch.randint(0, 128, (2, 8))
    result = model(x, y)
    assert result["logits"].shape == (2, 8, 128)
    assert result["loss"].ndim == 0
    result["loss"].backward()
