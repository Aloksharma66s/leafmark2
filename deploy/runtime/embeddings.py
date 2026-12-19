"""One quantized MiniLM worker for small catalogues. No remote text inference."""
import os
import threading
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer


def unit(vector):
    return vector / max(float(np.linalg.norm(vector)), 1e-10)


class Encoder:
    def __init__(self):
        root = Path(os.getenv("MODEL_DIR", "/models"))
        self.tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=256)
        settings = ort.SessionOptions()
        settings.intra_op_num_threads = 1
        settings.inter_op_num_threads = 1
        settings.enable_cpu_mem_arena = False
        settings.enable_mem_pattern = False
        self.model = ort.InferenceSession(str(root / "model_quantized.onnx"),
                                          sess_options=settings, providers=["CPUExecutionProvider"])
        self.lock = threading.Lock()

    def encode(self, text):
        with self.lock:
            tok = self.tokenizer.encode(text)
            inputs = {k: np.array([v], dtype=np.int64) for k, v in
                      [('input_ids',tok.ids), ('attention_mask',tok.attention_mask),
                       ('token_type_ids',tok.type_ids)]}
            hidden = self.model.run(None, inputs)[0][0]
            return unit(hidden.mean(axis=0))

    def book(self, book, body):
        metadata = self.encode(" ".join(book[k] for k in ("title", "genre", "summary")))
        passages = [self.encode(body[i:i+700]) for i in range(0, len(body), 700)]
        return unit(metadata + np.mean(passages, axis=0)).tolist()


def similarities(rows, mine, query):
    if not rows:
        return {}
    vectors = np.array([r['embedding'] for r in rows], dtype=np.float32)
    if query is None:
        weights = {r["book"]: 1 if r["saved"] else 0.35 for r in mine}
        query = np.array([weights.get(r["id"], 0) for r in rows],dtype=np.float32) @ vectors
    scores = vectors @ unit(np.asarray(query,dtype=np.float32))
    return {r['id']:float(s) for r,s in zip(rows,scores)}
