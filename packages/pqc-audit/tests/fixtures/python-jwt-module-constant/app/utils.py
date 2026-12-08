import jwt

from app.core import security, signing


def reset_token(email: str, secret: str) -> str:
    return jwt.encode({"sub": email}, secret, algorithm=security.ALGORITHM)


def read_reset_token(token: str, secret: str) -> dict:
    return jwt.decode(token, secret, algorithms=[security.ALGORITHM])


def release_token(claims: dict, private_key: str) -> str:
    return jwt.encode(claims, private_key, algorithm=signing.SIGNING_ALGORITHM)


def read_release_token(token: str, public_key: str) -> dict:
    return jwt.decode(token, public_key, algorithms=[signing.SIGNING_ALGORITHM])
