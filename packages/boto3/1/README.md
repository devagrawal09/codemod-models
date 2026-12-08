# @codemod-models/boto3-1

Boto3 1.44: asymmetric AWS KMS operations on a proven KMS client.

```ts
import { boto3 } from "@codemod-models/boto3-1";
const libraries = boto3().security();
```

Verified against Boto3 1.44.20 (`boto3/__init__.py`, `boto3/session.py`) and botocore 1.44.20 (`botocore/data/kms/2014-11-01/service-2.json.gz`). Only `client("kms")` and `Session().client("kms")` (including keyword form) prove a KMS receiver. Other services and unresolved service names are not KMS. Classifies explicit key specs, signing, encryption and encapsulation algorithms, and public-key retrieval (key family not known from the key ID). Omitted Encrypt/Decrypt algorithm and omitted CreateKey spec are symmetric defaults.
