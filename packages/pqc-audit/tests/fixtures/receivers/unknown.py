def run(key, data):
    return key.sign(data)


def hide(x, data):
    return x.encrypt(data)
