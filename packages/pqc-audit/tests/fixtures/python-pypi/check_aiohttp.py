from aiohttp import TCPConnector as Connector

Connector(ssl=False)

class ClientSession:
    def get(self, url, **kwargs):
        return None

ClientSession().get(url, ssl=False)
Connector()
