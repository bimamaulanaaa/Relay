package gateway_wa

import "testing"

func TestParseSendMessageID(t *testing.T) {
	cases := []struct {
		name string
		body string
		want string
	}{
		{
			"text send",
			`{"status":200,"code":"SUCCESS","message":"Message sent to 628123@s.whatsapp.net","results":{"message_id":"3EB0AADE5EA170F40912C5","status":"Message sent to 628123@s.whatsapp.net (server timestamp: 2026-10-13 02:51:57)"}}`,
			"3EB0AADE5EA170F40912C5",
		},
		{
			"image send",
			`{"code":"SUCCESS","message":"ok","results":{"message_id":"3EB0FF4BB60DF8527C839E","status":"ok"}}`,
			"3EB0FF4BB60DF8527C839E",
		},
		{"padded id", `{"results":{"message_id":"  3EB0578D23301203BCB55F \n"}}`, "3EB0578D23301203BCB55F"},
		{"older build without message_id", `{"code":"SUCCESS","message":"Success","results":{"status":"sent"}}`, ""},
		{"results null", `{"code":"SUCCESS","results":null}`, ""},
		{"results as string", `{"code":"SUCCESS","results":"sent"}`, ""},
		{"message_id not a string", `{"results":{"message_id":12345}}`, ""},
		{"not json", `OK`, ""},
		{"empty body", ``, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := parseSendMessageID([]byte(tc.body)); got != tc.want {
				t.Errorf("parseSendMessageID(%s) = %q, want %q", tc.body, got, tc.want)
			}
		})
	}
}
