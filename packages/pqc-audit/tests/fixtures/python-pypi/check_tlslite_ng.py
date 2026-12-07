from tlslite.utils.keyfactory import generateRSAKey

generateRSAKey(2048)


class Local:
    def generateRSAKey(self, *args):
        return args


def use_local(obj: Local):
    obj.generateRSAKey(b"not crypto")
