from websocket import (
    create_connection,  # the closing ) in this comment isn't syntax
    # not_imported as pretend,
    WebSocket as Socket,
)
from websocket._app import (WebSocketApp as App)
from .websocket import (create_connection as local_connect,)


def open_connections():
    create_connection("wss://example.invalid")
    Socket().connect("wss://example.invalid")
    app = App("wss://example.invalid")
    app.run_forever()
    local_connect("wss://example.invalid")
    pretend()
