from httpx import AsyncClient

AsyncClient(cert=("client.pem", "client.key"))

class Client:
    def get(self, url, **kwargs):
        return None

Client().get(url, verify=False)
AsyncClient().get(url, verify=False)
AsyncClient(cert=None)
