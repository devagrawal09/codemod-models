from passlib.context import CryptContext

CryptContext(schemes=['bcrypt']).hash(password)


class Local:
    def hash(self, *args):
        return args


def use_local(obj: Local):
    obj.hash(b"not crypto")
