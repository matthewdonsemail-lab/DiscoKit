# Parakeet (NVIDIA Parakeet TDT 0.6B v3, ONNX, int8) for live dictation, on the CPU.
# A tiny local HTTP server: POST /transcribe with raw 16 kHz mono float32 audio, get back
# {"text": ...}; GET /health when it's ready. The model downloads once from Hugging Face
# (istupakov/parakeet-tdt-0.6b-v3-onnx) into the usual cache. Started by scripts/parakeetServe.ts:
#   uv run --with "onnx-asr[cpu,hub]" scripts/parakeet_server.py
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import onnx_asr

PORT = int(os.environ.get("PARAKEET_PORT", "8766"))
print(f"[parakeet] loading the model (downloads once, about 660 MB)", flush=True)
began = time.time()
model = onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v3", quantization="int8")
print(f"[parakeet] ready in {time.time() - began:.1f}s, serving on {PORT}", flush=True)
lock = threading.Lock()  # one transcription at a time


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/health":
            return self.reply(200, {"ok": True})
        self.reply(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/transcribe":
            return self.reply(404, {"error": "not found"})
        size = int(self.headers.get("Content-Length") or 0)
        audio = np.frombuffer(self.rfile.read(size), dtype=np.float32)
        if audio.size < 1600:  # under a tenth of a second
            return self.reply(200, {"text": ""})
        t = time.time()
        with lock:
            text = model.recognize(audio, sample_rate=16000)
        self.reply(200, {"text": str(text).strip(), "ms": int((time.time() - t) * 1000)})


if __name__ == "__main__":
    try:
        ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        sys.exit(0)
