"""Download the pinned quantized MiniLM artefacts at build time."""
from pathlib import Path
import hashlib
import shutil
import time
from urllib.request import urlopen

ROOT = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/"
FILES = {
    "onnx/model_quantized.onnx": "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
    "tokenizer.json": "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
}
for name, sha in FILES.items():
    dest = Path(Path(name).name)
    for attempt in range(3):
        try:
            with urlopen(ROOT + name, timeout=100) as source, dest.open("wb") as out:
                shutil.copyfileobj(source, out)
            with dest.open("rb") as f:
                if hashlib.file_digest(f, "sha256").hexdigest() != sha:
                    raise ValueError("Unexpected checksum for " + name)
            break
        except (OSError, ValueError):
            if attempt == 2:
                raise
            time.sleep(3)
