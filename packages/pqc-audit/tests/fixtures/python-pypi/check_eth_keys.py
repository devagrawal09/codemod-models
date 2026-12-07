from eth_keys.datatypes import PrivateKey

PrivateKey(key).sign_msg(message)


class Local:
    def sign_msg(self, *args):
        return args


def use_local(obj: Local):
    obj.sign_msg(b"not crypto")
