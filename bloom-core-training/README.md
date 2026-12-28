# Bloom Core 50M — training starter

This is executable training code for a decoder-only Transformer initialized with random weights. It does not use Gemini, OpenAI, Claude, third-party model weights, or remote inference APIs.

## Language foundation

The shared vocabulary in `bloom-core-api/vocab.json` contains explicit Latin A–Z/a–z, Russian А–Я/а–я including Ёё, Kazakh Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі, digits, whitespace, common punctuation, math symbols, currency signs and selected emoji. The API tokenizer and training script read the same file so token IDs stay aligned.

This first version is character-level (205 entries), not a dictionary of all words and not a semantic model. It can represent the listed characters; unknown characters map to `<unk>`. The model learns patterns only from training text.

## Prepare data

Put legally usable UTF-8 `.txt` files into `raw/`. Build a balanced corpus across Russian, Kazakh and English. Only use text whose license/permission allows ML training. Do not include private messages or personal data.

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python prepare_data.py --input raw --output data/corpus.txt
```

## Train from random initialization

```bash
python train.py --data data --steps 1000 --batch-size 8 --block-size 256
```

The script selects CUDA if available, otherwise CPU. It prints parameter count and loss, saves checkpoints every 250 steps, and supports resume with `--resume checkpoints/bloom-core-step-250.pt`.

Architecture: 16 causal Transformer layers, width 512, 8 attention heads, FFN width 2048, learned position embeddings, tied token/output embeddings. With the current 205-token vocabulary and 256-position block, this configuration is approximately 50.64 million parameters; the script prints the exact count at startup. The model is five times larger than the earlier 10M configuration and requires substantially more memory and compute.

## Important limitations

- No training corpus or trained checkpoint is included in Git.
- No training has been run yet.
- CPU on Render Free is not suitable for meaningful pretraining. Use a suitable GPU runtime; genuinely free GPU availability and quotas are not guaranteed.
- A short run only proves the pipeline works; broad language competence needs a large clean corpus, many training steps, held-out evaluation and likely multiple experiments.
- The current character tokenizer is a bootstrap. A learned 8k subword tokenizer can be introduced later, but that requires changing the tokenizer and retraining from the beginning so token IDs and model weights match.
- Do not set the API model to ready until a real checkpoint is evaluated and integrated into inference.
