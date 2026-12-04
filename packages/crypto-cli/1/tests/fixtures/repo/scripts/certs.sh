#!/bin/sh
openssl genrsa -out ca.key 4096
openssl req -x509 -new -key ca.key -days 365 -out ca.crt
openssl ecparam -genkey -name prime256v1 -out ec.key
ssh-keygen -t ed25519 -f deploy -N ""
openssl dgst -sha256 -sign unknown.key file.txt
echo openssl is not called here
