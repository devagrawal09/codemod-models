from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey as PrivateKey


def apply_signature(receiver, message):
    return receiver.sign(message)


def relay(value, message):
    held = value
    signed = apply_signature(held, message)
    return signed


def conditional(value, message, alternate):
    if alternate:
        return relay(value, message)
    return apply_signature(value, message)


def serialize(receiver):
    return receiver.private_numbers()


def discarded(receiver, message):
    apply_signature(receiver, message)
    return message


def disagrees(receiver, message, use_key):
    if use_key:
        return apply_signature(receiver, message)
    return message


def typed(receiver: PrivateKey, message):
    return receiver.sign(message)


class LocalKey:
    def sign(self, message):
        return message


def lookalike(receiver: LocalKey, message):
    return receiver.sign(message)


def replace_in_branch(receiver, message, replace):
    if replace:
        receiver = LocalKey()
    return receiver.sign(message)


def stored_in_container(receiver, message):
    box = {"item": receiver}
    return apply_signature(box["item"], message)


def conditional_expression(receiver, message, choose):
    return (receiver.sign(message) if choose else apply_signature(receiver, b"other payload"))


def implicit_none(receiver, message, choose):
    if choose:
        return receiver.sign(message)


def attach_signature(receiver, key, algorithm):
    return receiver.add_signature(key, alg=algorithm)


def branch_operations(receiver, message, choose):
    if choose:
        return receiver.sign(message)
    return receiver.private_bytes_raw()
