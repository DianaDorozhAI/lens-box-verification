from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


if __name__ == "__main__":
    SimpleHTTPRequestHandler.extensions_map.update({
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
    })
    handler = partial(SimpleHTTPRequestHandler, directory=Path(__file__).parent)
    with ThreadingHTTPServer(("127.0.0.1", 3117), handler) as server:
        print("http://127.0.0.1:3117", flush=True)
        server.serve_forever()
