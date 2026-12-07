class Ticket:
    def sign(self, data: bytes) -> bytes:
        return data


class Box:
    def encrypt(self, data: bytes) -> bytes:
        return data


def run(key: Ticket, data: bytes) -> bytes:
    return key.sign(data)


def hide(x: Box, data: bytes) -> bytes:
    return x.encrypt(data)


def minted(data: bytes) -> bytes:
    key = Ticket()
    return key.sign(data)
