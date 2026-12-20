# OxygenGPT 2.0 — scratch-training lab

This folder is the first research scaffold for a decoder-only Transformer initialized with random weights. It does **not** start from a pretrained model.

## What is implemented

- UTF-8 byte tokenizer (256 possible byte values), so the representation can encode Russian, Kazakh, English, Turkish, Arabic, Chinese, and other scripts without a language-specific vocabulary.
- Small causal Transformer with learned positional embeddings.
- Next-byte prediction objective and a simple training loop.
- Checkpoint saving.

## Important limits

The tiny JSONL file is only a smoke-test corpus to verify the pipeline. It is far too small to teach useful language ability. A model trained only on it will mostly memorize fragments and produce poor text. Do not present it as a finished assistant.

Training a useful multilingual model from random initialization requires a large, legally usable and carefully filtered dataset, extensive compute, evaluation, and repeated experiments. A phone can help collect/review data and run tiny experiments, but it is not a realistic device for training a capable general-purpose LLM from scratch. Android Python/PyTorch availability also varies; this script is intended for a standard Python environment first. We must benchmark a phone-specific runtime separately rather than claim it works there.

## Run a smoke test

From the repository root, in an environment with Python and PyTorch installed:

```sh
python -m pip install -r training/requirements.txt
python training/train.py --steps 10
```

The output checkpoint is a research artifact, not an app-ready model. No external API is called.

## Data format

One JSON object per line:

```json
{"text":"<|user|>Hi<|assistant|>Hello"}
```

Only add text that we have permission to use. Avoid private conversations, personal data, copyrighted book dumps, and unverified scraped corpora. Keep evaluation examples separate from training data as the corpus grows.
