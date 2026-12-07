from requests import get as fetch

fetch(url, cert=("client.pem", "client.key"))

class Session:
    def get(self, url, **kwargs):
        return None

Session().get(url, cert="local.pem")
fetch(url)
fetch(url, cert=None)
fetch(url, verify="ca.pem")
