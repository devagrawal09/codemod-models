import bcrypt

bcrypt.hashpw(password, salt)


class Local:
    def hashpw(self, *args):
        return args


def use_local(obj: Local):
    obj.hashpw(b"not crypto")
