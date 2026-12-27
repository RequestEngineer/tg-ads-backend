# MiniAds · Telegram ad analytics

A NestJS API for measuring video ads. It tells you how many times an ad was viewed, how far viewers got through the video, and which placements generated those events.

**TypeScript · NestJS · Redis · BullMQ · ClickHouse**

## Two paths through the API

| | Ad statistics | Video playback |
| --- | --- | --- |
| Input | `POST /stats` with a JSON event | `GET /tracking/:adid/:userid/:action` with a `Referer` header |
| Processing | Increment a Redis counter immediately. Write `view` events to ClickHouse. | Buffer events in Redis. At five events, enqueue a batch for a BullMQ worker. |
| Read | `GET /stats/numbers` for counters, `GET /stats/ad/:id` for stored events | `GET /tracking/numbers` for all ads or `GET /tracking/numbers/ad/:ad` for one ad |

The two paths have different retention rules. A Redis counter can include actions that never reach ClickHouse. The playback worker currently writes only to Redis.

## Run locally

Use Node.js 20 or later, npm, Docker and a Bash shell. Start in a fresh checkout. The commands below create a local `.env` file and two disposable containers bound to loopback.

```bash
npm ci
npm run build

export CLICKHOUSE_PASSWORD=$(node -p "require('node:crypto').randomBytes(24).toString('hex')")
( set -C; cat > .env <<ENV
CLICKHOUSE_PASSWORD=$CLICKHOUSE_PASSWORD
CLICKHOUSE_HOST=http://127.0.0.1:18123
CLICKHOUSE_USER=default
CLICKHOUSE_DB=default
REDIS_HOST=127.0.0.1
REDIS_PORT=16379
REDIS_STATS=redis://127.0.0.1:16379/1
REDIS_TRACKING=redis://127.0.0.1:16379/2
REDIS_GEO=redis://127.0.0.1:16379/3
REDIS_CHCACHE=redis://127.0.0.1:16379/4
REDIS_CREATIVE=redis://127.0.0.1:16379/5
ENV
)

docker run --rm -d --name miniads-docs-redis -p 127.0.0.1:16379:6379 redis:7-alpine
docker run --rm -d --name miniads-docs-ch -p 127.0.0.1:18123:8123 \
  -e CLICKHOUSE_PASSWORD clickhouse/clickhouse-server
curl -fsS --retry 10 --retry-connrefused --retry-delay 1 http://127.0.0.1:18123/ping
npm run start:prod
```

Open [Swagger UI](http://localhost:3000/api-docs) to explore the routes. Keep this instance on a trusted development machine. The HTTP routes have no authentication.

**Use a dedicated Redis database for `REDIS_CHCACHE`.** The batch buffer clears that entire database with `FLUSHDB`. BullMQ uses database 0. Never point the buffer at a shared database.

## Record a view

In another terminal, send one event and compare the counter with the stored record.

```bash
curl -sS http://localhost:3000/stats -H 'Content-Type: application/json' \
  -d '{"ad":"demo","userid":"42","platform":"web.telegram.org","action":"view","time":"4","userdata":"{}"}'
curl -sS http://localhost:3000/stats/numbers
curl -sS http://localhost:3000/stats/ad/demo
```

On a fresh instance, the counter returns `{"demo":{"view":"1"}}`. Repeating the request increments the count.

## Track a complete playback

```bash
for action in start firstQuartile midpoint thirdQuartile complete; do
  curl -sS -H 'Referer: web.telegram.org' "http://localhost:3000/tracking/demo/42/$action"
done
curl -sS http://localhost:3000/tracking/numbers/ad/demo
```

The endpoint acknowledges each event before the worker runs. If the result is empty, repeat the last read. A complete batch produces one count per action. Smaller batches wait for more events. Clearing the buffer and enqueueing a job are separate operations, so delivery is best effort.

## Explore the implementation

- [Tracking controller](src/repositories/tracking/tracking.controller.ts) maps player actions to the timeline of a 15-second video.
- [Queue worker](src/bullmq/bullmq.service.ts) processes batches and handles filtered reads.
- [Stats service](src/repositories/stats/stats.service.ts) separates counters from ClickHouse reports.

Run `npm test -- --runInBand` for unit tests. To finish the demo, stop the API with Ctrl+C and run `docker stop miniads-docs-redis miniads-docs-ch`. This discards the demo data.
