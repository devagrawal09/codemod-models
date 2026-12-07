from jwt import encode as sign_jwt

def issue(payload, key):
    return sign_jwt(payload, key, headers={"alg": "ES256"})
