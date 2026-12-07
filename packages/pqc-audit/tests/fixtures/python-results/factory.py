import sys as runtime
from cryptography.hazmat.primitives import serialization as pem

def parse_key(data, password=None):
    try:
        return pem.load_pem_private_key(data, password=password)
    except TypeError:
        return parse_key(data, password=ask_password())

def read_key(data):
    return parse_key(data)

def mixed(data, choice):
    if choice:
        return pem.load_pem_private_key(data, password=None)
    return Pretender()

def maybe(data, choice):
    if choice:
        return pem.load_pem_private_key(data, password=None)

def stop(message):
    log(message)
    runtime.exit(1)

class Pretender:
    def public_key(self):
        return self
    def public_numbers(self):
        return (1, 2)
    def private_numbers(self):
        return (3, 4)
