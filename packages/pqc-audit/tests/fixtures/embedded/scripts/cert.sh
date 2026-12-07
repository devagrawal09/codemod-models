#!/bin/sh
openssl genrsa -out key.pem 2048
openssl req -newkey rsa:4096 -nodes -keyout k.pem -out r.pem
"${openssl}" ca -in r.pem -out cert.pem
# openssl genrsa 1024
