FROM golang:1.25-alpine AS builder
RUN apk add --no-cache git ca-certificates
RUN CGO_ENABLED=0 GOBIN=/out go install -trimpath github.com/minio/minio@RELEASE.2025-10-15T17-29-55Z

FROM alpine:3.22
COPY --from=builder /out/minio /usr/local/bin/minio
ENTRYPOINT ["minio"]
