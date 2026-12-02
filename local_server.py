"""
Run the site locally WITHOUT the Vercel CLI:
    python local_server.py      ->  http://localhost:3000
(Or use `vercel dev` if you have the Vercel CLI installed.)
"""
import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ROOT, "api"))
import predict as api  # noqa: E402


class Local(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=os.path.join(ROOT, "public"), **kw)

    def _json(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if self.path.split("?")[0] != "/api/predict":
            return self._json(404, {"error": "Not found"})
        try:
            n = int(self.headers.get("Content-Length", 0))
            self._json(200, api.predict(json.loads(self.rfile.read(n) or b"{}")))
        except api.ValidationError as e:
            self._json(400, {"error": str(e)})
        except Exception as e:
            self._json(500, {"error": str(e)})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 3000))
    print(f"Open http://localhost:{port}")
    ThreadingHTTPServer(("", port), Local).serve_forever()
