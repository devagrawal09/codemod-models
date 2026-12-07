import hvac as vault
from requests import post as send
import requests

def configure(base, engine, opts):
    send(f"{base}/v1/{engine}/config/ca", json={"generate_signing_key": True, "key_type": "ed25519"})
    requests.post("https://vault.example/v1/custom-ssh/config/ca", json={"generate_signing_key": True, "key_type": "rsa"})
    requests.post(url="https://vault.example/v1/custom-ssh/config/ca", json={"generate_signing_key": True, "key_type": "ec"})
    send(f"{base}/v1/{engine}/roles/ca", json={"generate_signing_key": True, "key_type": "ed25519"})
    send(f"{base}/v1/{engine}/config/ca", json={"generate_signing_key": False, "key_type": "ed25519"})
    send(f"{base}/v1/{engine}/config/ca", json={"key_type": "ed25519"})
    send(f"{base}/v1/{engine}/config/ca", json={"generate_signing_key": "True", "key_type": "ed25519"})
    send(f"{base}/v1/{engine}/config/ca", json={"generate_signing_key": True, **opts})
    send(f"{base}/v1/{engine}/config/ca", json={"generate_signing_key": True, "managed_key_name": "managed"})
    send(f"{base}/v1/{engine}/config/ca", json={"generate_signing_key": True, "public_key": "public", "private_key": "private"})
    requests.get(f"{base}/v1/{engine}/config/ca", json={"generate_signing_key": True})
    client = vault.Client(url=base)
    client.secrets.ssh.submit_ca_information(generate_signing_key=True, key_type="ssh-ed25519")
    client.secrets.ssh.submit_ca_information()
    client.secrets.ssh.submit_ca_information(generate_signing_key=False)
    opts.secrets.ssh.submit_ca_information(generate_signing_key=True)

def shadowed(requests, send, vault):
    requests.post("https://vault.example/v1/ssh/config/ca", json={"generate_signing_key": True})
    send("https://vault.example/v1/ssh/config/ca", json={"generate_signing_key": True})
    client = vault.Client()
    client.secrets.ssh.submit_ca_information()
