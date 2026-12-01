"""Development runner supporting preview hosts that pass Vite-style flags."""
import argparse
import os
import uvicorn

parser = argparse.ArgumentParser()
parser.add_argument("--host", default="127.0.0.1")
parser.add_argument("--port", default=int(os.getenv("PORT", "8000")), type=int)
parser.add_argument("--strictPort", action="store_true")
args = parser.parse_args()
uvicorn.run("app:app", host=args.host, port=args.port, proxy_headers=True)
