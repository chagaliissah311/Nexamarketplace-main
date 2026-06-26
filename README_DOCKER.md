# Docker & Load Testing Guide

## Docker setup

A production-like container setup is available with `Dockerfile` and `docker-compose.yml`.

### Build and run locally

```bash
cd c:/Users/MICROAPLE/Desktop/Nexamarketplace-main
docker compose up --build
```

This starts:
- `app` on `http://localhost:3000`
- `db` PostgreSQL on `postgresql://postgres:postgres@localhost:5432/nexamarketplace`
- `redis` on `redis://localhost:6379`

Set secrets in your environment or `.env` before starting.

## k6 load testing

A Docker-based load test is included in `tests/load/k6/docker-compose.yml`.

### Run Docker load test against local containerized app

```bash
cd c:/Users/MICROAPLE/Desktop/Nexamarketplace-main/tests/load/k6
docker compose up --build
```

### Run k6 manually against the app

```bash
docker run --rm --network host -e BASE_URL=http://localhost:3000 -v "$(pwd):/scripts:ro" loadimpact/k6 run /scripts/docker-load.js
```

## Notes

- For production-like validation, use a separate host or a staging server with the same Docker image.
- If using Upstash Redis, set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in `docker-compose.yml` or environment.
- Replace `MPESA_CALLBACK_SECRET` with a strong random secret.
