from azure.keyvault.keys import KeyClient as Vault
client = Vault(vault_url=vault_url, credential=credential)
client.create_rsa_key("rsa", size=2048)

class Client:
    def create_rsa_key(self, name, size):
        return None
Client().create_rsa_key("rsa", size=2048)
