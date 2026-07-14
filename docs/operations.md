# ToWin Local Operations

## Prerequisites

- Node.js 22+ (USB runtime at `/home/ec/.USB_files/Node_Linux/bin/node`)
- Docker daemon (run via `sudo systemctl start docker` or your distribution's equivalent)
- `docker-compose`

## First-time setup

```sh
cp .env.example .env.local
# Fill in real values for AUTH_SECRET and ENCRYPTION_KEY:
#   openssl rand -hex 32  # for AUTH_SECRET
#   openssl rand -base64 32 # for ENCRYPTION_KEY
```

## Start infrastructure

```sh
docker-compose up -d
# Verify:
docker-compose exec mongodb mongosh --quiet --eval 'db.hello().setName'   # -> rs0
docker-compose exec redis redis-cli ping                                    # -> PONG
```

## Bootstrap owner

```sh
npm run seed -- owner@example.com change-me
```

## Run the application and worker

```sh
npm run dev     # Next.js on :3000
npm run worker  # BullMQ outbox worker
```

## Tests

```sh
npm run test:run                                       # all Vitest (unit + integration)
npm run test:run -- --dir tests/unit                   # unit only (no infrastructure)
npm run test:e2e                                       # Playwright (requires dev server + seeded user)
```

## Security checklist

- `.env.local` is `.gitignore`d; never commit secrets.
- `ENCRYPTION_KEY` must decode to exactly 32 bytes (AES-256-GCM key).
- `AUTH_SECRET` must be at least 32 characters; rotate periodically.
- Tenant isolation is enforced via `tenantId` leading every compound index; cross-tenant queries are not exposed via API.
- Integration secrets are stored as `EncryptedSecret` envelopes (ciphertext + iv + auth tag); plaintext is never persisted.
- Workers write derived state (attention items, notifications) scoped by the tenant that produced the outbox event. They never read or write cross-tenant data.
- The BullMQ Redis connection uses `maxRetriesPerRequest: null` to play well with BullMQ's retry semantics.
- Next.js middleware protects everything except `_next/static`, `_next/image`, `favicon.ico`, and `api/auth/*`.

## Sean doing Sean

- Do NOT run `docker-compose up -d` as root without understanding the daemon's socket permissions.
- The local dev DB is **replica-set MongoDB** because MongoDB transactions require a replica set. Running `mongod` single-node without `--replSet` will cause `inTransaction()` to throw.
- If the replica set isn't initiated, `docker/mongo-init-replica.sh` runs on first container boot and calls `rs.initiate()`.
- Integration tests use the `towin-test` database (see `vitest.config.ts`) on the same Mongo instance, but they share infrastructure with dev data. Do not run them against a database you care about without changing the URI.