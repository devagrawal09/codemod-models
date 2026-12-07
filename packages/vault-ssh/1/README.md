# Vault SSH CA

Operation facts for Vault 1.x [SSH secrets engine](https://developer.hashicorp.com/vault/api-docs/secret/ssh#create-ca-key)
and [hvac 2.x `Ssh.submit_ca_information`](https://github.com/hvac/hvac/blob/v2.4.0/hvac/api/secrets_engines/ssh.py).
The Python client exposes the method as `client.secrets.ssh.submit_ca_information(...)`.

`POST /v1/<mount>/config/ca` with a JSON `generate_signing_key: true` requests a remote SSH keygen, unless a
key pair or managed key is supplied. The `key_type` field names the SSH key algorithm. The REST matcher
requires explicit generation evidence, even though Vault defaults to generating. The SDK serializes
its documented `True` and `ssh-rsa` defaults itself. Neither generic POSTs nor the non-generating form
of the SDK call are crypto matches.
