FROM node:22.22.2-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    cmake libcurl4-openssl-dev libbz2-dev liblzma-dev zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*
