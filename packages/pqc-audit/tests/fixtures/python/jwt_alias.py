import jwt as j

def issue(payload, key):
    return j.encode(payload, key, algorithm="RS256")
