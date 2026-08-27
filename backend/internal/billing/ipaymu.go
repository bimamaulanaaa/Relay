package billing

// iPaymu redirect-flow client.
//
// Docs: https://ipaymu.com/api/ — v2 signature algorithm is:
//
//   stringToSign = HTTPMethod + ":" + va + ":" + sha256(body) + ":" + apiKey
//   signature    = hmac_sha256(stringToSign, apiKey) as hex
//
// Sandbox base URL: https://sandbox.ipaymu.com/api/v2
// Production: https://my.ipaymu.com/api/v2
//
// We only implement CreatePayment (POST /payment) because that's the redirect
// flow we picked. For webhooks we verify by matching the reference_id back to
// what we sent, plus (in prod) the signature header iPaymu sends.

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

// Client is a thin wrapper around the iPaymu HTTP API. Cheap to construct;
// no persistent state.
type Client struct {
	VA      string
	APIKey  string
	BaseURL string // "https://sandbox.ipaymu.com/api/v2" for staging
	HTTP    *http.Client
}

// NewClient reads config from env. Returns nil (rather than panicking) if
// misconfigured — callers check for nil and return a 503-like response.
func NewClient() *Client {
	va := os.Getenv("IPAYMU_VA")
	key := os.Getenv("IPAYMU_API_KEY")
	if va == "" || key == "" {
		return nil
	}
	base := os.Getenv("IPAYMU_BASE_URL")
	if base == "" {
		base = "https://sandbox.ipaymu.com/api/v2"
	}
	return &Client{
		VA:      va,
		APIKey:  key,
		BaseURL: strings.TrimRight(base, "/"),
		HTTP:    &http.Client{Timeout: 20 * time.Second},
	}
}

// CreatePaymentReq is what we hand to iPaymu when spinning up a checkout
// session. The API takes parallel arrays for line items, hence the pluralised
// slices — one entry per line, three lines means product len 3.
type CreatePaymentReq struct {
	Product     []string `json:"product"`
	Qty         []int    `json:"qty"`
	Price       []int    `json:"price"`
	ReturnURL   string   `json:"returnUrl"`
	CancelURL   string   `json:"cancelUrl"`
	NotifyURL   string   `json:"notifyUrl"`
	ReferenceID string   `json:"referenceId"`
	BuyerName   string   `json:"buyerName,omitempty"`
	BuyerEmail  string   `json:"buyerEmail,omitempty"`
	BuyerPhone  string   `json:"buyerPhone,omitempty"`
}

// CreatePaymentResp mirrors the fields we care about from iPaymu's response.
// The API also returns the raw session id, which we drop for now.
type CreatePaymentResp struct {
	Status  int    `json:"Status"`
	Success bool   `json:"Success"`
	Message string `json:"Message"`
	Data    struct {
		SessionID string `json:"SessionID"`
		URL       string `json:"Url"`
	} `json:"Data"`
}

// CreatePayment posts a signed checkout request to iPaymu and returns the
// hosted-checkout URL the frontend will redirect the user to.
func (c *Client) CreatePayment(ctx context.Context, req CreatePaymentReq) (*CreatePaymentResp, error) {
	body, err := json.Marshal(req)
	if err != nil {
		return nil, err
	}
	sig := c.sign("POST", body)
	url := c.BaseURL + "/payment"

	httpReq, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("va", c.VA)
	httpReq.Header.Set("signature", sig)
	httpReq.Header.Set("timestamp", time.Now().UTC().Format("20060102150405"))

	resp, err := c.HTTP.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("ipaymu %d: %s", resp.StatusCode, string(raw))
	}

	var out CreatePaymentResp
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("ipaymu response parse: %w (body=%s)", err, string(raw))
	}
	if !out.Success {
		return nil, fmt.Errorf("ipaymu rejected: %s", out.Message)
	}
	return &out, nil
}

// sign builds the v2 signature: HMAC_SHA256(stringToSign, apiKey) hex-lowered,
// where stringToSign is METHOD:va:sha256(body):apiKey.
func (c *Client) sign(method string, body []byte) string {
	bodyHash := sha256.Sum256(body)
	stringToSign := method + ":" + c.VA + ":" + hex.EncodeToString(bodyHash[:]) + ":" + c.APIKey
	mac := hmac.New(sha256.New, []byte(c.APIKey))
	mac.Write([]byte(stringToSign))
	return hex.EncodeToString(mac.Sum(nil))
}

// TransactionStatusResp mirrors the fields we care about from iPaymu's
// POST /transaction (check-status) response. Data.Status is iPaymu's numeric
// payment state (1 = success/berhasil); Data.StatusDesc is its label.
type TransactionStatusResp struct {
	Status  int    `json:"Status"`
	Message string `json:"Message"`
	Data    struct {
		Status     int    `json:"Status"`
		StatusDesc string `json:"StatusDesc"`
	} `json:"Data"`
}

// CheckTransaction asks iPaymu directly for the authoritative status of a
// transaction. We call this from the webhook instead of trusting the notify
// body — a forged POST to our notify URL can claim "success", but it can't make
// iPaymu's own API confirm a payment that never happened.
func (c *Client) CheckTransaction(ctx context.Context, trxID string) (*TransactionStatusResp, error) {
	body, err := json.Marshal(map[string]interface{}{"transactionId": trxID})
	if err != nil {
		return nil, err
	}
	sig := c.sign("POST", body)

	httpReq, err := http.NewRequestWithContext(ctx, "POST", c.BaseURL+"/transaction", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("va", c.VA)
	httpReq.Header.Set("signature", sig)
	httpReq.Header.Set("timestamp", time.Now().UTC().Format("20060102150405"))

	resp, err := c.HTTP.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("ipaymu check %d: %s", resp.StatusCode, string(raw))
	}

	var out TransactionStatusResp
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("ipaymu check parse: %w (body=%s)", err, string(raw))
	}
	return &out, nil
}
