"""Train the project tokenizer from text files in the prepared corpus."""
import argparse
from pathlib import Path
from src.tokenizer import train_tokenizer

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", nargs="+", default=["data/processed/corpus.txt"])
    parser.add_argument("--prefix", default="artifacts/bloom_q1_tokenizer")
    parser.add_argument("--vocab-size", type=int, default=65536)
    args = parser.parse_args()
    missing = [p for p in args.input if not Path(p).is_file()]
    if missing:
        raise FileNotFoundError("Missing tokenizer input files: " + ", ".join(missing))
    print("Tokenizer model:", train_tokenizer(args.input, args.prefix, args.vocab_size))
