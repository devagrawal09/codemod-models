#include <openssl/evp.h>

int sign_it(EVP_PKEY *key) { return EVP_PKEY_sign_init(EVP_PKEY_CTX_new(key, 0)); }
