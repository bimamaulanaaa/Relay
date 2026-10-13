package broker

import (
	"errors"
	"fmt"
	"testing"

	"github.com/lib/pq"
)

func TestIsEchoCandidate(t *testing.T) {
	cases := []struct {
		name string
		msg  UnifiedMessage
		want bool
	}{
		{"from-me with id", UnifiedMessage{Direction: "OUTBOUND", ExternalID: "3EB0AADE5EA170F40912C5"}, true},
		{"from-me without id", UnifiedMessage{Direction: "OUTBOUND"}, false},
		{"from-me with blank id", UnifiedMessage{Direction: "OUTBOUND", ExternalID: "  "}, false},
		{"customer message", UnifiedMessage{Direction: "INBOUND", ExternalID: "ABCDEF"}, false},
	}
	for _, tc := range cases {
		if got := isEchoCandidate(tc.msg); got != tc.want {
			t.Errorf("%s: isEchoCandidate = %v, want %v", tc.name, got, tc.want)
		}
	}
}

func TestNormalizeMsgType(t *testing.T) {
	cases := map[string]string{
		"":        "TEXT",
		"  ":      "TEXT",
		"text":    "TEXT",
		"TEXT":    "TEXT",
		"image":   "IMAGE",
		" Video ": "VIDEO",
	}
	for in, want := range cases {
		if got := normalizeMsgType(in); got != want {
			t.Errorf("normalizeMsgType(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestIsUniqueViolation(t *testing.T) {
	dup := &pq.Error{Code: "23505"}
	if !isUniqueViolation(dup) {
		t.Error("23505 should be a unique violation")
	}
	if !isUniqueViolation(fmt.Errorf("claim: %w", dup)) {
		t.Error("a wrapped 23505 should be a unique violation")
	}
	if isUniqueViolation(&pq.Error{Code: "23503"}) {
		t.Error("a foreign key violation is not a unique violation")
	}
	if isUniqueViolation(errors.New("boom")) {
		t.Error("a plain error is not a unique violation")
	}
}

func TestOutboundPreview(t *testing.T) {
	cases := []struct {
		name string
		m    OutboundMessage
		want string
	}{
		{"text", OutboundMessage{Content: "tes"}, "tes"},
		{"photo with caption", OutboundMessage{MsgType: "IMAGE", Content: "Ini fotonya"}, "Ini fotonya"},
		// The inbox turns "[image]" into its localized "Photo".
		{"photo without caption", OutboundMessage{MsgType: "IMAGE"}, "[image]"},
		{"photo with blank caption", OutboundMessage{MsgType: "image", Content: "  "}, "[image]"},
		// Left empty for the inbox's localized attachment label.
		{"video without caption", OutboundMessage{MsgType: "VIDEO"}, ""},
	}
	for _, tc := range cases {
		if got := outboundPreview(tc.m); got != tc.want {
			t.Errorf("%s: outboundPreview = %q, want %q", tc.name, got, tc.want)
		}
	}
}
