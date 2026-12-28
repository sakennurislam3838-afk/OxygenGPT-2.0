#!/usr/bin/env python3
"""Prepare UTF-8 text files: normalize whitespace and remove exact duplicate lines."""
import argparse, hashlib
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument("--input",default="raw")
p.add_argument("--output",default="data/corpus.txt")
a=p.parse_args()
src,dst=Path(a.input),Path(a.output)
dst.parent.mkdir(parents=True,exist_ok=True)
seen=set(); kept=0
with dst.open("w",encoding="utf-8") as out:
    for file in sorted(src.glob("**/*.txt")):
        for line in file.read_text(encoding="utf-8",errors="replace").splitlines():
            line=" ".join(line.split())
            if len(line)<2: continue
            key=hashlib.sha256(line.casefold().encode("utf-8")).digest()
            if key in seen: continue
            seen.add(key); out.write(line+"\n"); kept+=1
print(f"Prepared {kept} unique lines -> {dst}")
