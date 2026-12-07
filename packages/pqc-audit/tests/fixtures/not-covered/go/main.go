package main

import (
	"crypto/ed25519"
	"crypto/rand"
)

func signRelease(msg []byte) []byte {
	_, priv, _ := ed25519.GenerateKey(rand.Reader)
	return ed25519.Sign(priv, msg)
}

func main() { _ = signRelease([]byte("x")) }
