import http.server, mimetypes, os, sys
from socketserver import ThreadingMixIn

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("audio/wav", ".wav")

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    # local dev: always revalidate, so edited css/js never mix with stale copies
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def send_head(self):
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        if not path.endswith("/") and "." not in os.path.basename(path):
            if os.path.isfile(os.path.join(ROOT, path.strip("/"), "index.html")):
                self.path = path + "/index.html"
            elif path.startswith("/music/"):
                self.path = "/music/index.html"
        return super().send_head()


class Server(ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


if __name__ == "__main__":
    print(f"Serving {ROOT} on http://localhost:{PORT}")
    Server(("", PORT), Handler).serve_forever()
