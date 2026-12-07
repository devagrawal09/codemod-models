from paramiko import Ed25519Key as SigningKey
from cryptography.hazmat.primitives.asymmetric import rsa


def configure(server, path):
    server.add_key(
        SigningKey.from_private_key_file(path),
        alternate={"key": rsa.generate_private_key(public_exponent=65537, key_size=2048)},
    )
    server.log("SigningKey.from_private_key_file(path)")
