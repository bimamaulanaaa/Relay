// Package firebase wraps Firebase Auth Admin so the rest of the app can call
// firebase.Auth.VerifyIDToken without knowing about credentials setup.
//
// Configuration comes from two env vars:
//   FIREBASE_PROJECT_ID        — the project ID from the Firebase console.
//   FIREBASE_SERVICE_ACCOUNT_B64 — base64-encoded JSON of a service account
//                                  key (Project settings → Service accounts →
//                                  Generate new private key). Base64 keeps the
//                                  multi-line JSON safe inside .env values.
//
// If either env var is missing, Auth is left nil and the middleware will
// reject requests — but the app still starts, so a misconfigured box surfaces
// as 401s instead of a crash loop.
package firebase

import (
	"context"
	"encoding/base64"
	"log"
	"os"
	"path/filepath"

	firebase "firebase.google.com/go/v4"
	"firebase.google.com/go/v4/auth"
)

// Auth is the shared Firebase Auth client. Callers should check for nil.
var Auth *auth.Client

// Init should be called once at process startup after env vars are loaded.
func Init() {
	projectID := os.Getenv("FIREBASE_PROJECT_ID")
	credB64 := os.Getenv("FIREBASE_SERVICE_ACCOUNT_B64")
	if projectID == "" || credB64 == "" {
		log.Println("Firebase Auth disabled: FIREBASE_PROJECT_ID or FIREBASE_SERVICE_ACCOUNT_B64 unset")
		return
	}
	credJSON, err := base64.StdEncoding.DecodeString(credB64)
	if err != nil {
		log.Printf("Firebase Auth disabled: failed to base64-decode FIREBASE_SERVICE_ACCOUNT_B64: %v", err)
		return
	}

	// The Google SDK deprecated the explicit credential options in favour of
	// Application Default Credentials — writing to GOOGLE_APPLICATION_CREDENTIALS
	// and letting the SDK pick it up. So we drop the base64 JSON into a
	// private temp file (0600) and point the env var at it before init.
	credPath := filepath.Join(os.TempDir(), "relay-firebase-sa.json")
	if err := os.WriteFile(credPath, credJSON, 0o600); err != nil {
		log.Printf("Firebase Auth disabled: could not write credentials file: %v", err)
		return
	}
	if err := os.Setenv("GOOGLE_APPLICATION_CREDENTIALS", credPath); err != nil {
		log.Printf("Firebase Auth disabled: could not set GOOGLE_APPLICATION_CREDENTIALS: %v", err)
		return
	}

	ctx := context.Background()
	app, err := firebase.NewApp(ctx, &firebase.Config{ProjectID: projectID})
	if err != nil {
		log.Printf("Firebase Auth disabled: app init failed: %v", err)
		return
	}
	client, err := app.Auth(ctx)
	if err != nil {
		log.Printf("Firebase Auth disabled: auth client failed: %v", err)
		return
	}
	Auth = client
	log.Printf("Firebase Auth initialized (project=%s)", projectID)
}
