from aws_encryption_sdk.identifiers import EncryptionKeyType, WrappingAlgorithm
from aws_encryption_sdk.internal.crypto.wrapping_keys import WrappingKey
from aws_encryption_sdk.key_providers.raw import RawMasterKeyProvider
from aws_cryptographic_material_providers.mpl import AwsCryptographicMaterialProviders
from aws_cryptographic_material_providers.mpl.config import MaterialProvidersConfig
from aws_cryptographic_material_providers.mpl.models import CreateAwsKmsRsaKeyringInput, CreateRawRsaKeyringInput, PaddingScheme

class ExampleProvider(RawMasterKeyProvider):
    provider_id = "fixture"

    def _get_raw_key(self, key_id):
        return WrappingKey(WrappingAlgorithm.RSA_OAEP_SHA256_MGF1, rsa_public_key, EncryptionKeyType.PUBLIC)

WrappingKey(WrappingAlgorithm.AES_256_GCM_IV12_TAG16_NO_PADDING, aes_key, EncryptionKeyType.SYMMETRIC)
mpl = AwsCryptographicMaterialProviders(config=MaterialProvidersConfig())
mpl.create_raw_rsa_keyring(CreateRawRsaKeyringInput(key_namespace="test", key_name="fixture", padding_scheme=PaddingScheme.OAEP_SHA512_MGF1, public_key=rsa_public_key))
mpl.create_aws_kms_rsa_keyring(input=CreateAwsKmsRsaKeyringInput(kms_key_id=key_id, encryption_algorithm="RSAES_OAEP_SHA_256", public_key=rsa_public_key))

class Local:
    def create_raw_rsa_keyring(self, request):
        return None
Local().create_raw_rsa_keyring(request)
