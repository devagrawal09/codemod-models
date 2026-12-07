#!/bin/sh
openssl genrsa -out key.pem 2048
openssl version
"${openssl}" version
openssl rand -hex 16
openssl rand -base64 32
