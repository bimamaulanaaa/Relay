#!/usr/bin/env bash
# End-to-end smoke test for the AI agent-builder wizard endpoint.
# Registers a throwaway user, then runs a short scripted interview against
# POST /agents/wizard/chat and prints each AI turn + the final draft.
set -euo pipefail

API="${API:-http://localhost:3000}"
EMAIL="wizardtest+$(date +%s)@example.com"

echo "== Registering throwaway user ($EMAIL) =="
TOKEN=$(curl -s -X POST "$API/auth/register" \
  -H 'Content-Type: application/json' \
  -d "{\"workspaceName\":\"Wizard Test Co\",\"name\":\"Tester\",\"email\":\"$EMAIL\",\"password\":\"testpass123\"}" \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["token"])')

if [ -z "${TOKEN:-}" ]; then echo "FAILED to get token"; exit 1; fi
echo "Got JWT (${#TOKEN} chars)"

# Build the message history incrementally. Each turn we POST the whole history
# (endpoint is stateless), append the AI reply, then add the next user line.
HISTORY='[]'

say() {
  local user_text="$1"
  HISTORY=$(python3 -c "
import json,sys
h=json.loads(sys.argv[1]); h.append({'role':'user','content':sys.argv[2]}); print(json.dumps(h))
" "$HISTORY" "$user_text")

  RESP=$(curl -s -X POST "$API/agents/wizard/chat" \
    -H "Authorization: Bearer $TOKEN" \
    -H 'Content-Type: application/json' \
    -d "{\"messages\":$HISTORY}")

  echo ""
  echo ">> USER: $user_text"
  python3 -c "
import json,sys
r=json.loads(sys.argv[1])
print('<< AI  :', r.get('reply','').strip())
if r.get('done'):
    print('--- DRAFT ---')
    print(json.dumps(r.get('draft'), indent=2))
" "$RESP"

  # Append AI reply to history for the next turn.
  HISTORY=$(python3 -c "
import json,sys
h=json.loads(sys.argv[1]); r=json.loads(sys.argv[2]); h.append({'role':'assistant','content':r.get('reply','')}); print(json.dumps(h))
" "$HISTORY" "$RESP")
}

say "Hi, I want to set up an assistant for my business"
say "We're a coffee shop called Kopi Senja in Bandung, open 8am to 10pm daily"
say "Customers mostly ask about our menu, prices, and whether we have wifi and seating"
say "Friendly and casual tone please. We also want it to log new catering requests into a Google Sheet"
say "That's everything, please set it up"

echo ""
echo "== Done =="
