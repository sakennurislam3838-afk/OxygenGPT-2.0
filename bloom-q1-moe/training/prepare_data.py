"""Prepare licensed UTF-8 text corpus and encode it into uint32 token shards."""
import argparse
import hashlib
import json
import re
from pathlib import Path
import numpy as np
from tqdm import tqdm
from src.tokenizer import BloomTokenizer


def normalize(text):
    text = text.replace("\x00", " ")
    text = re.sub(r"\r\n?", "\n", text)
    text = re.sub(r"[\t ]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def prepare_texts(input_dir, output_file):
    seen = set()
    output = Path(output_file)
    output.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with output.open("w", encoding="utf-8") as dst:
        for path in tqdm(sorted(Path(input_dir).rglob("*.txt"))):
            text = normalize(path.read_text(encoding="utf-8", errors="replace"))
            if len(text) < 80:
                continue
            digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
            if digest in seen:
                continue
            seen.add(digest)
            dst.write(text + "\n")
            count += 1
    print(f"Unique documents written: {count}")


def encode_file(text_file, tokenizer_file, output_bin):
    tokenizer = BloomTokenizer(tokenizer_file)
    ids = []
    with open(text_file, encoding="utf-8") as source:
        for line in tqdm(source):
            line = line.strip()
            if line:
                ids.extend(tokenizer.encode(line, add_eos=True))
    arr = np.asarray(ids, dtype=np.uint32)
    Path(output_bin).parent.mkdir(parents=True, exist_ok=True)
    arr.tofile(output_bin)
    print(f"Saved {len(arr):,} tokens to {output_bin}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-dir", default="data/raw")
    parser.add_argument("--clean-text", default="data/processed/corpus.txt")
    parser.add_argument("--tokenizer", default="artifacts/bloom_q1_tokenizer.model")
    parser.add_argument("--output-bin", default="data/processed/train.bin")
    parser.add_argument("--encode", action="store_true")
    args = parser.parse_args()
    prepare_texts(args.input_dir, args.clean_text)
    if args.encode:
        encode_file(args.clean_text, args.tokenizer, args.output_bin)
