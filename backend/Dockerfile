# syntax=docker/dockerfile:1.6

# ---- Build stage: compile the Go binary ----
# 1.25 required by Firebase Admin SDK's transitive deps (google-cloud-go bumped).
FROM golang:1.25-alpine AS build
WORKDIR /src

# Pre-fetch modules so subsequent builds cache the download layer.
COPY go.mod go.sum ./
RUN go mod download

COPY . .

# Static binary so the runtime image can be minimal.
ENV CGO_ENABLED=0 GOOS=linux
RUN go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

# ---- Runtime stage: just the binary + CA certs ----
FROM alpine:3.19 AS runtime
RUN apk add --no-cache ca-certificates tzdata && update-ca-certificates
WORKDIR /app
COPY --from=build /out/api /app/api
# Uploads land here; docker-compose mounts /mnt/data/uploads on top in prod.
RUN mkdir -p /app/uploads
EXPOSE 3000
ENTRYPOINT ["/app/api"]
