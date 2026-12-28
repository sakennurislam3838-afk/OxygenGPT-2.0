"""Train and use a SentencePiece tokenizer from project-owned text files."""
from pathlib import Path
import sentencepiece as spm


def train_tokenizer(input_files, model_prefix="artifacts/bloom_q1_tokenizer",
                    vocab_size=65536):
    Path(model_prefix).parent.mkdir(parents=True, exist_ok=True)
    spm.SentencePieceTrainer.train(
        input=",".join(str(p) for p in input_files),
        model_prefix=model_prefix,
        vocab_size=vocab_size,
        model_type="bpe",
        character_coverage=0.9995,
        byte_fallback=True,
        input_sentence_size=0,
        shuffle_input_sentence=True,
        num_threads=8,
        unk_id=0,
        bos_id=1,
        eos_id=2,
        pad_id=3
    )
    return model_prefix + ".model"


class BloomTokenizer:
    def __init__(self, model_path):
        self.processor = spm.SentencePieceProcessor(model_file=str(model_path))

    def encode(self, text, add_bos=False, add_eos=False):
        ids = self.processor.encode(text, out_type=int)
        if add_bos:
            ids.insert(0, self.processor.bos_id())
        if add_eos:
            ids.append(self.processor.eos_id())
        return ids

    def decode(self, ids):
        return self.processor.decode(list(map(int, ids)))
