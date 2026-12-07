from asyncssh import generate_private_key

generate_private_key('ssh-ed25519')


class Local:
    def generate_private_key(self, *args):
        return args


def use_local(obj: Local):
    obj.generate_private_key(b"not crypto")
