from urllib3 import PoolManager as Pool

Pool(cert_file="client.pem", key_file="client.key")

class PoolManager:
    def __init__(self, **kwargs):
        pass

PoolManager(cert_file="fake.pem", ssl_version=1)
Pool(key_file="only-key.pem")
Pool(ciphers="not a pool option")
Pool()
