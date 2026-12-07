from onelogin.saml2.utils import OneLogin_Saml2_Utils

OneLogin_Saml2_Utils.sign_binary(message, key)


class Local:
    def sign_binary(self, *args):
        return args


def use_local(obj: Local):
    obj.sign_binary(b"not crypto")
