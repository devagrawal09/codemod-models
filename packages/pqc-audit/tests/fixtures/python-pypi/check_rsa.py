from rsa import newkeys as make_keys

make_keys(2048)


class Local:
    def newkeys(self, *args):
        return args


def use_local(obj: Local):
    obj.newkeys(b"not crypto")
