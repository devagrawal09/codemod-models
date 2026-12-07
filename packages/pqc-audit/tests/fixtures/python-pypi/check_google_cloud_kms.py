from google.cloud import kms_v1 as kms
client = kms.KeyManagementServiceClient()
client.get_public_key(name="projects/p/locations/l/keyRings/r/cryptoKeys/k/cryptoKeyVersions/1")

class Client:
    def get_public_key(self, name):
        return None
Client().get_public_key(name="test")
