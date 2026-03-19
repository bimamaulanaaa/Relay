FROM golang:1.21-alpine
WORKDIR /app
COPY go.mod ./
COPY . .
RUN go mod tidy
RUN go build -o main ./cmd/api
EXPOSE 3000
CMD ["./main"]
