package integrations

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"os"
)

// AES-256-GCM wrap/unwrap for OAuth refresh+access tokens at rest.
//
// Format on disk: [12-byte nonce][ciphertext+tag]
// Key:  OAUTH_ENCRYPTION_KEY env var, base64-encoded 32 bytes (256-bit).
//
// Fail-closed: if the env var is missing or wrong length, encrypt/decrypt
// return an error rather than silently writing plaintext.

const nonceSize = 12

var errKeyMissing = errors.New("OAUTH_ENCRYPTION_KEY is not configured (need base64-encoded 32 bytes)")

func loadKey() ([]byte, error) {
	raw := os.Getenv("OAUTH_ENCRYPTION_KEY")
	if raw == "" {
		return nil, errKeyMissing
	}
	key, err := base64.StdEncoding.DecodeString(raw)
	if err != nil {
		return nil, fmt.Errorf("OAUTH_ENCRYPTION_KEY is not valid base64: %w", err)
	}
	if len(key) != 32 {
		return nil, fmt.Errorf("OAUTH_ENCRYPTION_KEY must decode to 32 bytes, got %d", len(key))
	}
	return key, nil
}

// Encrypt returns nonce || ciphertext||tag.
func Encrypt(plaintext []byte) ([]byte, error) {
	key, err := loadKey()
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, nonceSize)
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	out := make([]byte, 0, nonceSize+len(plaintext)+gcm.Overhead())
	out = append(out, nonce...)
	return gcm.Seal(out, nonce, plaintext, nil), nil
}

// Decrypt undoes Encrypt.
func Decrypt(blob []byte) ([]byte, error) {
	if len(blob) < nonceSize {
		return nil, errors.New("encrypted blob too short")
	}
	key, err := loadKey()
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := blob[:nonceSize]
	ciphertext := blob[nonceSize:]
	return gcm.Open(nil, nonce, ciphertext, nil)
}
