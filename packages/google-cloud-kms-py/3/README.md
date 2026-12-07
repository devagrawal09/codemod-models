# @codemod-models/google-cloud-kms-py-3

Google Cloud KMS Python 3.19: key creation and server-side public-key operations.

```ts
import { googleCloudKmsPy } from "@codemod-models/google-cloud-kms-py-3";
const libraries = googleCloudKmsPy().security();
```

Verified against the PyPI `google-cloud-kms` 3.19.0 wheel: `google/cloud/kms_v1/services/key_management_service/{client,async_client}.py` and `google/cloud/kms_v1/types/resources.py`. Models synchronous and asynchronous clients and exact algorithm names and enum numbers in mapping requests or SDK message constructors. Request and key data not visible in source do not prove an algorithm. Google KMS does not have an asymmetric encrypt or verify RPC: these operations use the public key locally.
