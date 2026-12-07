from eth_account import Account

Account.sign_message(message, key)


class Local:
    def sign_message(self, *args):
        return args


def use_local(obj: Local):
    obj.sign_message(b"not crypto")
