# Parakeet (NVIDIA Parakeet TDT 0.6B v3, ONNX, int8) for live dictation, on the CPU.
# A tiny local HTTP server: POST /transcribe with raw 16 kHz mono float32 audio, get back
# {"text": ...}; GET /health when it's ready (503 until then). The model downloads once from
# Hugging Face (istupakov/parakeet-tdt-0.6b-v3-onnx) into the usual cache. Started by
# engine/dictate/index.ts:
#   uv run --with "onnx-asr[cpu,hub]" scripts/parakeet_server.py
# It takes the port before it loads the model, so a second one exits without loading anything,
# and stops after MODEL_IDLE_MINUTES (5) with nothing to hear, never in the middle of a request.
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PARAKEET_PORT", "8766"))
IDLE = float(os.environ.get("MODEL_IDLE_MINUTES") or 5) * 60
# Four threads keep up with speech; more only burn power (research/web/lib/dictate).
THREADS = int(os.environ.get("PARAKEET_THREADS", "4"))

model = None
one = threading.Lock()  # one transcription at a time
state = threading.Lock()  # guards the three below
running = 0
stopping = False
used = time.monotonic()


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
            ok = model is not None and not stopping
            return self.reply(200 if ok else 503, {"ok": ok})
        self.reply(404, {"error": "not found"})

    def do_POST(self):
        global running, used
        if self.path != "/transcribe":
            return self.reply(404, {"error": "not found"})
        size = int(self.headers.get("Content-Length") or 0)
        data = self.rfile.read(size)
        with state:
            if model is None or stopping:
                return self.reply(503, {"error": "not ready"})
            running += 1
        try:
            self.transcribe(data)
        finally:
            with state:
                running -= 1
                used = time.monotonic()

    def transcribe(self, data):
        import numpy as np

        audio = np.frombuffer(data, dtype=np.float32)
        if audio.size < 1600:  # under a tenth of a second
            return self.reply(200, {"text": ""})
        t = time.time()
        with one:
            text = model.recognize(audio, sample_rate=16000)
        self.reply(200, {"text": str(text).strip(), "ms": int((time.time() - t) * 1000)})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    # On Windows, reusing the address would let two servers share the port, both loaded.
    allow_reuse_address = os.name != "nt"


def load():
    import onnx_asr
    import onnxruntime as ort

    options = ort.SessionOptions()
    options.intra_op_num_threads = THREADS
    # Waiting threads sleep instead of spinning: less than half the CPU, about as fast.
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")
    return onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v3", quantization="int8", sess_options=options)


if __name__ == "__main__":
    try:
        server = Server(("127.0.0.1", PORT), Handler)
    except OSError as e:
        print(f"[parakeet] {PORT} is taken, one is running already ({e})", flush=True)
        sys.exit(0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print("[parakeet] loading the model (downloads once, about 660 MB)", flush=True)
    began = time.time()
    loaded = load()
    used = time.monotonic()
    model = loaded
    print(f"[parakeet] ready in {time.time() - began:.1f}s, serving on {PORT}", flush=True)
    try:
        while True:
            time.sleep(min(5, IDLE / 4))
            with state:
                stopping = running == 0 and time.monotonic() - used >= IDLE
            if stopping:
                break
    except KeyboardInterrupt:
        pass
    print("[parakeet] stopping", flush=True)
