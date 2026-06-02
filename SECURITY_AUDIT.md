# WHY — Security & Bug Audit

Scope: full repo (Go backend, Next.js frontend, docker-compose). Findings cite `path:line` where possible. Severity is relative to a multi-tenant SaaS handling WhatsApp PII.

---

## CRITICAL — fix before any production exposure

### C1. Hardcoded production API keys in source
- **[backend/internal/llm/client.go:16](backend/internal/llm/client.go#L16)** — OpenRouter key hardcoded as a literal string: `sk-or-v1-3030c49e...`. The fallback to `OPENAI_API_KEY` env at line 61 is unreachable.
- **[docker-compose.yml:56-57](docker-compose.yml#L56-L57)** — `LLAMACLOUD_API_KEY=llx-x6K6...` and `OPENROUTER_API_KEY=sk-or-v1-36db2c...` committed in plaintext.
- **[docker-compose.yml:10](docker-compose.yml#L10), [:34](docker-compose.yml#L34), [:54](docker-compose.yml#L54)** — `POSTGRES_PASSWORD=why_secret`, `WHATSAPP_WEBHOOK_SECRET=gowa_webhook_secret_change_me`, `JWT_SECRET=jwt_secret_change_me_in_production`.
- **Action:** rotate all four keys at the providers immediately, then move to a `.env`/secret manager and add `.env` + `docker-compose.override.yml` to `.gitignore`. Purge git history with `git filter-repo` once rotated. Three keys are *already burned* by virtue of being in this repo.

### C2. Inbound WhatsApp webhook is unauthenticated
- **[backend/internal/gateway_wa/handler.go:305-318](backend/internal/gateway_wa/handler.go#L305-L318)** — `HandleWebhook` accepts any POST with no signature/HMAC check, then logs the entire raw payload at `[DEBUG GoWA Webhook] RAW PAYLOAD: %s`.
- Anyone on the internet who reaches the API can inject fake inbound messages to any tenant, triggering AI replies, polluting conversation history, and exhausting LLM credits. The debug log also dumps PII (phone numbers + message bodies) into stdout.
- **Action:** require an HMAC over the body using `WHATSAPP_WEBHOOK_SECRET` (already an env var), reject on mismatch, and remove the raw-payload log.

### C3. WebSocket accepts any origin + token-in-query-string
- **[backend/internal/inbox/ws.go:13-14](backend/internal/inbox/ws.go#L13-L14)** — `CheckOrigin: return true` disables same-origin protection.
- **[frontend/src/app/inbox/page.tsx:75](frontend/src/app/inbox/page.tsx#L75)** — token shipped as `?token=...` query param, which lands in proxy/access logs and browser history.
- Combined: any malicious site a logged-in user visits can open a WS to your API and read that tenant's full live message stream (cross-site WebSocket hijacking).
- **Action:** restrict `CheckOrigin` to your allowed frontend origins; move the token out of the URL into the WS subprotocol header or a short-lived ticket fetched via authenticated POST.

### C4. JWT bearer token in `localStorage`
- **[frontend/src/lib/api.ts:9](frontend/src/lib/api.ts#L9), [frontend/src/app/login/page.tsx:25](frontend/src/app/login/page.tsx#L25)** — token persisted to `localStorage`. Any XSS = full account takeover, no `HttpOnly` defense.
- Compounded by C9 (no CSP) and the `dangerouslySetInnerHTML` pattern in [layout.tsx:28](frontend/src/app/layout.tsx#L28).
- **Action:** issue session as `HttpOnly; Secure; SameSite=Lax` cookie, drop `localStorage` usage. If you keep bearer-token mode, add a strict CSP and remove `dangerouslySetInnerHTML`.

### C5. WS auth path uses an empty `tenant_id`
- **[backend/internal/inbox/ws.go:19-22](backend/internal/inbox/ws.go#L19-L22)** — relies on `c.GetString("tenant_id")` set by middleware, but the WS handshake reads the token from the URL (per the frontend), not the `Authorization` header. If the route is wired through `WsMiddleware` and that middleware does `claims.(jwt.MapClaims)` without checking the `ok` value (see H4 below), a malformed token panics or yields a nil tenant_id, and the request can proceed anonymously to subscribe to `ws_broadcast_`.
- **Action:** assert tenant_id non-empty *after* verified token parsing; fail closed.

---

## HIGH

### H1. Schema-name SQL composition is everywhere
The codebase uses `"... " + schema + " ..."` and `fmt.Sprintf("%s.table", schema)` to build queries across [inbox/handler.go](backend/internal/inbox/handler.go), [agents/handler.go](backend/internal/agents/handler.go), [dashboard/handler.go](backend/internal/dashboard/handler.go), [knowledge/handler.go:73](backend/internal/knowledge/handler.go#L73), [broker/broker.go](backend/internal/broker/broker.go).

`schema` is derived from the JWT `tenant_id` via `FormatTenantSchema`, so today it's *not* directly user-controllable — but there is **no allowlist or regex check** at the call sites. A single bug elsewhere (e.g., a future endpoint that takes a tenant from the URL, or a JWT claim parsing change) would turn every one of these into SQL injection.

- **Action:** centralize in a helper that validates `schema` against `^tenant_[a-f0-9]{32}$` before any query is built, and use it everywhere. Or switch to per-request `SET search_path` with a parameterized identifier.

### H2. IDOR on conversations / messages / agents
Many handlers fetch a row by primary key without re-verifying tenant ownership beyond the schema indirection. Examples:
- **[backend/internal/inbox/handler.go:89](backend/internal/inbox/handler.go#L89), [:235](backend/internal/inbox/handler.go#L235)** — `WHERE id=$1` only.
- **[backend/internal/agents/handler.go:123](backend/internal/agents/handler.go#L123)** — `DELETE FROM ... WHERE id = $1`.

The schema-per-tenant model partially saves this (different tenants have different tables), but `agents/handler.go:228` does `WHERE id=$1 AND agent_id=$2` while `:123` does not — inconsistent. Treat schema isolation as defense-in-depth, not the primary check.

- **Action:** every query that takes a UUID from the request must include an explicit tenant/owner predicate or proof-of-ownership join.

### H3. No role/permission check inside a tenant
- **[backend/internal/tenant/tenant.go:55-81](backend/internal/tenant/tenant.go#L55-L81), [:104-110](backend/internal/tenant/tenant.go#L104-L110), [:156-161](backend/internal/tenant/tenant.go#L156-L161)** — `AssignAgent`, `UpdateConfig`, `ToggleOrchestration` only check that the channel belongs to the tenant. The `users.role` column exists but is never consulted.
- Any member of a workspace can re-route messages to a different AI agent, change LLM config, or toggle orchestration.
- **Action:** add role check (owner/admin) to mutations that affect channel routing/config.

### H4. JWT middleware doesn't validate the type assertion
- **[backend/internal/auth/middleware.go:68](backend/internal/auth/middleware.go#L68)** — `claims, _ := token.Claims.(jwt.MapClaims)` discards the `ok`. A malformed or unexpected token causes nil-deref panic on the next access.
- Also no `iat`/`nbf` enforcement and no token expiry sanity-check beyond what the library does by default.
- **Action:** `claims, ok := ...; if !ok { 401 }`. Add `RegisteredClaims` with `ExpiresAt`, `IssuedAt`, and a deny-list for revoked tokens.

### H5. No rate limiting on auth endpoints
- **[backend/internal/auth/auth.go:107-131](backend/internal/auth/auth.go#L107-L131)** (Login) and **[backend/internal/auth/google.go:83-201](backend/internal/auth/google.go#L83-L201)** (Google) accept unlimited attempts. Combined with no account lockout, this is open credential stuffing.
- **Action:** add IP+account-keyed rate limiting (e.g. `golang.org/x/time/rate` + Redis) and exponential backoff.

### H6. Path traversal & arbitrary file read/delete
- **[backend/internal/gateway_wa/handler.go:461](backend/internal/gateway_wa/handler.go#L461)** — `filePath := "." + mediaURL` then served. If `mediaURL` ever contains `../`, escapes the upload root.
- **[backend/internal/knowledge/handler.go:109](backend/internal/knowledge/handler.go#L109)** — `os.Remove(filePath)` where `filePath` is whatever was stored in DB. If an attacker can poison that column (via H1/SQL or another path), arbitrary file deletion.
- **Action:** `filepath.Clean` + verify `strings.HasPrefix(absPath, uploadRoot)` before any open/serve/remove.

### H7. Unrestricted file uploads
- **[backend/internal/inbox/handler.go:115-132](backend/internal/inbox/handler.go#L115-L132), [backend/internal/knowledge/handler.go:26](backend/internal/knowledge/handler.go#L26)** — no size limit, MIME check, or extension allowlist on uploads. A 10 GB upload will cheerfully fill disk; a `.html` upload served from the same origin is stored XSS.
- **Action:** `c.Request.Body = http.MaxBytesReader(...)`, sniff content-type, allowlist extensions, store outside the web root and serve via a controller that sets `Content-Disposition: attachment` and a strict Content-Type.

### H8. SSRF / URL-injection in outbound HTTP
- **[backend/internal/gateway_wa/sync.go:217](backend/internal/gateway_wa/sync.go#L217), [:251](backend/internal/gateway_wa/sync.go#L251)** — phone numbers concatenated into URLs without `url.QueryEscape`.
- **[backend/internal/broker/broker.go:709](backend/internal/broker/broker.go#L709)** — LLM-generated tool args appended into URLs as `fmt.Sprintf("%s%s=%v", ...)` with no escape; a prompt-injected LLM can append `&admin=1`, change paths, etc.
- **Action:** build URLs with `url.URL{}` + `Values.Set(...).Encode()`; reject `&`, `?`, `#`, `/` in raw inputs.

### H9. Unbounded goroutines / hanging clients
- **[backend/internal/gateway_wa/sync.go:103](backend/internal/gateway_wa/sync.go#L103)** — `go syncChatMessages(...)` per chat with no semaphore. A tenant with thousands of chats spawns thousands of goroutines.
- **[backend/internal/llm/client.go:104](backend/internal/llm/client.go#L104), [:229](backend/internal/llm/client.go#L229)** and several gateway_wa clients — `&http.Client{}` with no `Timeout`. A slowloris on the LLM endpoint hangs handler goroutines indefinitely.
- **[backend/internal/knowledge/handler.go:62](backend/internal/knowledge/handler.go#L62)** — `go processDocument(...)` without context/cancellation; LlamaParse hang leaks goroutines + DB connections.
- **Action:** worker pools with bounded concurrency; every `http.Client` gets a `Timeout`; pass `context.WithTimeout` into background work.

### H10. CORS allow-all
- **[backend/cmd/api/main.go:40-45](backend/cmd/api/main.go#L40-L45)** — `AllowAllOrigins: true`. Currently safe-ish only because `AllowCredentials: false` and the frontend uses bearer tokens, but this means *any* page can call your API with the user's token if it leaks (see C4). Once you switch to cookies (recommended), this becomes a fatal misconfig — fix it now.
- **Action:** allowlist the frontend origin(s) explicitly.

### H11. Google ID token sent in URL query string
- **[backend/internal/auth/google.go:42](backend/internal/auth/google.go#L42)** — `GET https://oauth2.googleapis.com/tokeninfo?id_token=...`. Token ends up in any intermediate proxy log. Google recommends verifying the JWT locally with their JWKS, or POSTing.
- **Action:** verify `id_token` locally via `google.golang.org/api/idtoken`.

### H12. Open Postgres/Redis ports + no TLS to DB
- **[docker-compose.yml:13](docker-compose.yml#L13), [:22](docker-compose.yml#L22)** — `5432:5432` and `6379:6379` bound to `0.0.0.0`. Redis has no `requirepass`.
- **[docker-compose.yml:51](docker-compose.yml#L51)** — `DATABASE_URL=...sslmode=disable`.
- **Action:** bind to `127.0.0.1:`; set Redis password; `sslmode=require` for prod.

---

## MEDIUM

### M1. SQL injection via `period` query param
- **[backend/internal/dashboard/handler.go:17](backend/internal/dashboard/handler.go#L17)** — `period` taken from query and interpolated into SQL with no integer parse. Validate with `strconv.Atoi` and bound.

### M2. Predictable filename collision in knowledge upload
- **[backend/internal/knowledge/handler.go:212](backend/internal/knowledge/handler.go#L212)** — `agentID + "_" + filename`. Two uploads with the same name overwrite. Prepend a UUID.

### M3. Recursion depth in specialist agents
- **[backend/internal/broker/broker.go:270, :913](backend/internal/broker/broker.go#L270)** — `executeSpecialistAgent` recurses with a depth param but the guard isn't asserted before the recursive call. A misbehaving LLM plan can blow the stack.

### M4. Swallowed errors on writes
- **[backend/internal/broker/broker.go:79, :100, :465-466, :968](backend/internal/broker/broker.go#L79)**, **[backend/internal/inbox/handler.go:104](backend/internal/inbox/handler.go#L104)** — `_, _ = database.DB.Exec(...)`. A failed `UPDATE unread_count=0` will silently drop forever; counters drift.

### M5. Logging sensitive data
- **[backend/internal/gateway_wa/handler.go:318](backend/internal/gateway_wa/handler.go#L318)** — full webhook payload.
- **[backend/internal/broker/broker.go:452](backend/internal/broker/broker.go#L452)** — full LLM reply (may include user PII echoed back).
- **[backend/internal/inbox/ws.go:37](backend/internal/inbox/ws.go#L37)** — tenant id at info level (low) but combined with payload logs is enough for cross-correlation.

### M6. Image optimizer wildcarded
- **[frontend/next.config.js:4-7](frontend/next.config.js#L4-L7)** — `hostname: '**'` for both protocols. Turns the Next.js image proxy into an open relay; SSRF + cache abuse vector. Restrict to the domains you actually need (Google avatars, your S3 bucket, etc.).

### M7. No CSP / security headers
- **[frontend/src/app/layout.tsx](frontend/src/app/layout.tsx)** — no `Content-Security-Policy`, no `X-Frame-Options`/`frame-ancestors`, no `Referrer-Policy`. Combined with C4 (token in localStorage) and the `dangerouslySetInnerHTML` block at line 28, an XSS = total compromise. Add CSP via `next.config.js` headers().

### M8. No CSRF defense
- All state-changing endpoints rely on Authorization-bearer-from-localStorage. If C4 is fixed by switching to cookies, you must also add a CSRF token (double-submit or `SameSite=Strict`).

### M9. Race: typing indicator + WS reconnect
- **[frontend/src/app/inbox/page.tsx:94-96, :158-165](frontend/src/app/inbox/page.tsx#L94-L96)** — typing-clear `setTimeout` and reconnect timer can fire after conversation switch / unmount. Track refs by current convId; clear in cleanup.

### M10. Frontend stores integration credentials in component state
- **[frontend/src/app/agents/page.tsx:389](frontend/src/app/agents/page.tsx#L389)** — provider OAuth tokens / API keys held in plain React state and shipped through the client. Acceptable only if the backend masks them on read; otherwise an XSS reads them via React DevTools. Verify the GET endpoint returns redacted credentials.

### M11. Docker hygiene
- No `healthcheck:` on any service in [docker-compose.yml](docker-compose.yml) → frontend races backend on cold start.
- No `mem_limit`/`cpus`/`cap_drop: [ALL]`.
- Redis has no AOF/persistence config; sessions vanish on restart.

---

## LOW

- **[backend/internal/auth/auth.go:184](backend/internal/auth/auth.go#L184)** — slug = workspace name + timestamp. Predictable; minor.
- **[backend/internal/inbox/handler.go:150-153](backend/internal/inbox/handler.go#L150-L153)** — contact name unbounded length; trivial DB-error DoS.
- **[backend/internal/gateway_wa/handler.go:769](backend/internal/gateway_wa/handler.go#L769)** — `result[:2000]` byte truncation can split UTF-8.
- **[frontend/src/app/register/page.tsx:108](frontend/src/app/register/page.tsx#L108)** — only `minLength=8`; no zxcvbn or complexity check.
- **[frontend/src/app/channels/page.tsx](frontend/src/app/channels/page.tsx)** — phone number inputs accept any text; should normalize to E.164.
- **[backend/internal/agents/handler.go:30, :150](backend/internal/agents/handler.go#L30)** — `rows.Close()` deferred but no error check on `rows.Err()` after the loop.

---

## Top-10 fix order

1. **Rotate the four leaked secrets** (C1) — they are public the moment this repo is public/cloned.
2. **HMAC the WhatsApp webhook** (C2) and remove raw-payload logging.
3. **Lock down WebSocket origin + move token off URL** (C3, C5).
4. **Move JWT to HttpOnly cookie + add CSP** (C4, M7).
5. **Centralize tenant-schema validation helper** for every dynamic query (H1).
6. **Add tenant predicate / role check** to every mutation in `tenant.go`, `inbox/handler.go`, `agents/handler.go` (H2, H3).
7. **Fix `WsMiddleware` and add JWT exp/iat enforcement** (H4).
8. **Rate-limit auth + add account lockout** (H5).
9. **Validate file uploads + path-traversal guard on serve/delete** (H6, H7).
10. **HTTP timeouts on every outbound client + bounded goroutine pool** (H9).
