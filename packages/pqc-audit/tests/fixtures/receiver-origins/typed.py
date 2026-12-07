from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey as Key

Signer = Key
Alias = Signer

class Ticket:
    def sign(self, msg):
        return msg

    def verify(self, msg):
        return bool(msg)

Local = Ticket

def typed(key: Alias, ticket: Local, msg):
    key.sign(msg)
    ticket.verify(msg)

def factory() -> Key:
    return Key.generate()

def use(msg):
    key = factory()
    key.sign(msg)
    Ticket().sign(msg)
