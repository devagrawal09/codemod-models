import websocket

websocket.create_connection(url)


class Local:
    def create_connection(self, *args):
        return args


def use_local(obj: Local):
    obj.create_connection(b"not crypto")
