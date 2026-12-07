import jwt

def test_sign(private_key):
    return jwt.encode({}, private_key, algorithm="RS256")
