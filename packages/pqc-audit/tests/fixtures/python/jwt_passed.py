import jwt

ALG = "not-a-name-this-model-knows"

def issue(payload, key):
    # passed, so the HS256 default does not apply
    return jwt.encode(payload, key, algorithm=ALG)
