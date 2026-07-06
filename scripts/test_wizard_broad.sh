#!/usr/bin/env bash
# Verifies the loosened wizard: a single detailed, non-customer-service request
# should let the AI draft immediately instead of running a fixed questionnaire.
set -euo pipefail
API="${API:-http://localhost:3000}"
EMAIL="wizardbroad+$(date +%s)@example.com"

TOKEN=$(curl -s -X POST "$API/auth/register" -H 'Content-Type: application/json' \
  -d "{\"workspaceName\":\"Broad Test\",\"name\":\"B\",\"email\":\"$EMAIL\",\"password\":\"testpass123\"}" \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["token"])')

MSG="I want a personal language-tutor agent that chats with my students in Spanish, corrects their grammar gently, replies only in Spanish, and keeps a casual encouraging tone. It is not a business, just for my tutoring side-gig called HolaClass."

curl -s -X POST "$API/agents/wizard/chat" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"messages\":[{\"role\":\"user\",\"content\":\"$MSG\"}]}" \
  | python3 -c '
import sys,json
r=json.load(sys.stdin)
print("REPLY:", r.get("reply","").strip())
print("DONE:", r.get("done"))
d=r.get("draft")
if d:
    print("--- DRAFT ---")
    print(json.dumps(d, indent=2, ensure_ascii=False))
'
