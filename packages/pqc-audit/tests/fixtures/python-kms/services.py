import boto3 as aws
from boto3.session import Session
from google.cloud import kms_v1 as google_kms
from azure.keyvault.keys import KeyClient, KeyType, KeyCurveName
from azure.keyvault.keys.crypto import CryptographyClient, EncryptionAlgorithm, SignatureAlgorithm

kms = Session().client(service_name="kms")
kms.create_key(KeySpec="ECC_NIST_P256", KeyUsage="SIGN_VERIFY")
kms.create_key(KeySpec="ML_DSA_65", KeyUsage="SIGN_VERIFY")
kms.create_key(KeySpec="ML_KEM_768", KeyUsage="KEY_ENCAPSULATION")
kms.create_key(KeySpec="SYMMETRIC_DEFAULT")
kms.create_key(KeySpec="HMAC_256", KeyUsage="GENERATE_VERIFY_MAC")
kms.create_key()
kms.sign(KeyId=key_id, Message=message, SigningAlgorithm="RSASSA_PSS_SHA_256")
kms.verify(KeyId=key_id, Message=message, Signature=signature, SigningAlgorithm="ML_DSA_SHAKE_256")
kms.get_public_key(KeyId=key_id)
kms.encrypt(KeyId=key_id, Plaintext=message, EncryptionAlgorithm="RSAES_OAEP_SHA_256")
kms.encrypt(KeyId=key_id, Plaintext=message)
kms.encrypt(KeyId=key_id, Plaintext=message, EncryptionAlgorithm="SYMMETRIC_DEFAULT")
kms.decapsulate(KeyId=key_id, SharedSecretCiphertextBlob=ciphertext, EncapsulationAlgorithm="ML_KEM")
kms.create_key(**options)
aws.client("s3").create_key(KeySpec="RSA_2048")
aws.client(service_name=service).create_key(KeySpec="RSA_2048")

google = google_kms.KeyManagementServiceClient()
algorithm = google_kms.CryptoKeyVersion.CryptoKeyVersionAlgorithm
google.create_crypto_key({"parent": parent, "crypto_key_id": "rsa", "crypto_key": {"purpose": "ASYMMETRIC_SIGN", "version_template": {"algorithm": algorithm.RSA_SIGN_PSS_3072_SHA256}}})
google.create_crypto_key(parent=parent, crypto_key_id="ec", crypto_key={"purpose": "ASYMMETRIC_SIGN", "version_template": {"algorithm": 12}})
template = google_kms.CryptoKeyVersionTemplate(algorithm=algorithm.PQ_SIGN_ML_DSA_87)
request = google_kms.CreateCryptoKeyRequest(parent=parent, crypto_key_id="pqc", crypto_key=google_kms.CryptoKey(purpose="ASYMMETRIC_SIGN", version_template=template))
google.create_crypto_key(request=request)
google.create_crypto_key({"parent": parent, "crypto_key_id": "aes", "crypto_key": {"purpose": "ENCRYPT_DECRYPT", "version_template": {"algorithm": "AES_256_GCM"}}})
google.asymmetric_sign(name=version, digest=digest)
google.asymmetric_decrypt(name=version, ciphertext=ciphertext)
google.get_public_key(name=version)
google.encrypt(name=key_id, plaintext=message)

vault = KeyClient(vault_url=vault_url, credential=credential)
vault.create_key("rsa", KeyType.rsa_hsm, size=3072)
vault.create_ec_key("ec", curve=KeyCurveName.p_384)
vault.create_key("symmetric", KeyType.oct_hsm, size=256)
crypto = CryptographyClient(key=key_id, credential=credential)
crypto.sign(SignatureAlgorithm.es256, digest)
crypto.verify(SignatureAlgorithm.ps256, digest, signature)
crypto.encrypt(EncryptionAlgorithm.rsa_oaep_256, message)
crypto.encrypt(EncryptionAlgorithm.a256_gcm, message, iv=iv)

class Local:
    def create_key(self, **kwargs):
        return None
    def encrypt(self, *args):
        return None
    def get_public_key(self, **kwargs):
        return None
Local().create_key(KeySpec="RSA_2048")
Local().encrypt(EncryptionAlgorithm.rsa_oaep_256, message)
Local().get_public_key(name=version)
