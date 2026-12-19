FROM golang:1.24.8-bookworm AS build
WORKDIR /src
ARG RELEASE=RELEASE.2025-10-15T17-29-55Z
RUN curl -fsSL --retry 4 "https://codeload.github.com/minio/minio/tar.gz/refs/tags/${RELEASE}" -o /tmp/minio.tar.gz && echo "be6d0bd3696c3a13a35f02d3a0280b64319c67918b4501c5c3d87f96d000085c  /tmp/minio.tar.gz" | sha256sum -c - && tar xzf /tmp/minio.tar.gz --strip-components=1
RUN CGO_ENABLED=0 go build -p 2 -trimpath -o /tmp/minio .
FROM debian:bookworm-slim
COPY --from=build /tmp/minio /usr/local/bin/minio
COPY --from=build /src/LICENSE /usr/share/doc/minio/LICENSE
ENV MINIO_UPDATE=off
ENTRYPOINT ["/usr/local/bin/minio"]
