from webauthn import verify_authentication_response

verify_authentication_response(credential=credential, expected_challenge=challenge)


class Local:
    def verify_authentication_response(self, *args):
        return args


def use_local(obj: Local):
    obj.verify_authentication_response(b"not crypto")
