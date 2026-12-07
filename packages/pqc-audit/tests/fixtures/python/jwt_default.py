import jwt

def issue(payload, key):
    # omitted algorithm: PyJWT signs HS256
    return jwt.encode(payload, key)
