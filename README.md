# ToWin — Personal Agent Dashboard

**TODO:**
- Ping your phone when streak in trouble
- Make mobile app + web app
- At least 2 hours a day

---

Full-stack Next.js dashboard tracking coding activity across GitHub, Codeforces, and LeetCode. Built with MongoDB, Redis, BullMQ, and TypeScript.

## Prerequisites

- Docker + `docker-compose` (v2+)
- Node.js 22+
- npm

## First-Time Setup

1. **Clone and install dependencies:**

   ```bash
   git clone <repo-url>
   cd ToWin
   npm install
   ```

2. **Configure environment variables:**

   ```bash
   cp .env.example .env.local
   ```

   Edit `.env.local` and fill in:
   - `MONGODB_URI` — should be `mongodb://localhost:27017/towin`
   - `REDIS_URL` — should be `redis://localhost:6379`
   - `AUTH_SECRET` — generate with `openssl rand -base64 32`
   - `ENCRYPTION_KEY` — generate with `openssl rand -base64 32`
   - Bootstrap credentials (see `.env.example` for field names)

3. **Start databases (MongoDB + Redis):**

   ```bash
   docker-compose up -d
   ```

   **Important:** Use `docker-compose` (hyphen), NOT `docker compose` (space). The standalone binary is required on this system.

   On first run, Mongo initializes as a single-node replica set via `docker/mongo-init-replica.sh`. This enables transactions and change streams required by the outbox pattern.

4. **Start the dev server:**

   ```bash
   npm run dev
   ```

5. **Open the dashboard:**

   Navigate to `http://localhost:3000` and sign in with your bootstrap credentials.

## Daily Startup

```bash
cd ~/Desktop/Projects/ToWin
docker-compose up -d
npm run dev
```

Then open `http://localhost:3000`.

## Login Credentials (Dev)

**Test user:**
- **Email:** `test@towin.local`
- **Password:** `test`

**To create or reset this user:**

```bash
npm run seed:test
```

This script is idempotent — it creates the user if it doesn't exist, or updates the password if it does.

**Original bootstrap user:**
- Email: `owner@towin.local`
- Password: *(set during initial seed, hash stored in `.env.local`)*

**To reset the bootstrap user password:**

```bash
npm exec tsx scripts/seed-bootstrap-user.ts owner@towin.local <new-password>
```

## Shutdown

```bash
# Stop dev server
Ctrl+C  # in the terminal running npm run dev

# Stop databases
docker-compose down
```

## Troubleshooting

### `MongooseServerSelectionError: Server selection timed out`

**Cause:** MongoDB container is running, but the replica set isn't initialized or is advertising the wrong hostname.

**Fix:**

1. Check if the replica set exists:

   ```bash
   docker exec towin-mongodb-1 mongosh --quiet --eval "rs.status()"
   ```

2. If you see `MongoServerError: no replset config has been received`, initialize it:

   ```bash
   docker exec towin-mongodb-1 mongosh --quiet --eval "rs.initiate({_id: 'rs0', members: [{_id: 0, host: 'localhost:27017'}]})"
   ```

3. If the replica set exists but shows `host: "mongodb:27017"` (Docker-internal hostname), fix it:

   ```bash
   docker exec towin-mongodb-1 mongosh --quiet --eval "cfg = rs.conf(); cfg.members[0].host = 'localhost:27017'; rs.reconfig(cfg, {force: true})"
   ```

4. Restart the dev server:

   ```bash
   lsof -ti:3000 | xargs kill
   npm run dev
   ```

### `docker: unknown command: docker compose`

**Cause:** The `docker compose` plugin (with space) isn't loaded on this system.

**Fix:** Use `docker-compose` (with hyphen) instead. The standalone binary is at `/usr/bin/docker-compose`.

### Port 3000 already in use

**Cause:** A stale Next.js dev server is still running.

**Fix:**

```bash
lsof -ti:3000 | xargs kill
npm run dev
```

### Container starts but Mongo is unreachable from host

**Cause:** The Mongo data volume was created before the replica set hostname was fixed in `docker/mongo-init-replica.sh`.

**Fix:** See the `MongooseServerSelectionError` section above. The init script only runs on first container creation; if your volume predates the fix, you must manually reconfigure the replica set.

## Project Structure

- `src/app/` — Next.js app router pages and API routes
- `src/components/` — React components
- `src/connectors/` — External platform integrations (GitHub, Codeforces, LeetCode)
- `src/models/` — Mongoose schemas
- `src/lib/` — Shared utilities (DB connection, auth helpers)
- `docker/` — Docker init scripts
- `compose.yaml` — Docker Compose config for MongoDB + Redis

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TailwindCSS
- **Backend:** Next.js API routes, Mongoose, BullMQ
- **Databases:** MongoDB 8.0 (replica set), Redis 7.4
- **Auth:** NextAuth v5 (Edge-compatible)
- **Testing:** Vitest (unit), Playwright (E2E), integration tests with real DB

## License

Private — All rights reserved.
