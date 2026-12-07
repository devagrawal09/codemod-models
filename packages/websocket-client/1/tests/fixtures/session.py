import ssl
import websocket as ws
from websocket import create_connection as dial
from websocket._core import WebSocket
from websocket._app import WebSocketApp

def use_websockets(port, context):
    standard = ws.create_connection("wss://example.invalid/secure")
    custom = dial(
        f"wss://example.invalid:{port}/events",
        sslopt={"cert_reqs": ssl.CERT_NONE},
    )
    standard.send("hello")
    custom.close()

    # Positional sslopt goes on the low-level constructor, not on connect.
    client = WebSocket(None, None, {"check_hostname": False})
    client.connect(url="wss://example.invalid/client")
    client.recv()

    app = WebSocketApp("wss://example.invalid/app")
    app.run_forever(None, {"context": context})
    app.close()

    # ws:// and preconnected sockets must not establish a fixed algorithm.
    ws.create_connection("ws://example.invalid/plain")
    ws.create_connection("wss://example.invalid/wrapped", socket=client.sock)

class Local:
    def connect(self, url):
        pass

Local().connect("wss://example.invalid/looks-similar")
