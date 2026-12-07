from key_factory import make_ec, make_local, new_signer as signing_key


def handle(message):
    key = signing_key()
    key.sign(message)

    signing = make_ec()
    signing.private_numbers()

    local = make_local()
    local.sign(message)
