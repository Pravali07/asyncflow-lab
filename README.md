# AsyncFlow Lab

AsyncFlow Lab is a hands-on backend reliability project for learning how to enqueue, process, observe, retry, and recover background jobs using **Node.js, TypeScript, Redis, and BullMQ**.

It currently models an asynchronous email-processing workflow. The email operation is simulated locally; no real email is sent.

## Current capabilities

- Separate Express API (producer) and BullMQ worker (consumer)
- Redis-backed BullMQ queue with job lifecycle states
- Retry configuration with 3 attempts and exponential backoff (1-second base delay)
- Test scenarios for transient failures and permanent failures
- Queue lifecycle events using BullMQ `QueueEvents`
- Server-Sent Events (SSE) endpoint for streaming queue events to the dashboard
- Next.js dashboard showing live job states, job details, and a worker event terminal
- Docker Compose setup for local Redis

## Architecture

```text
                         Browser
                    Next.js dashboard
                      |          ^
             GET /jobs|          | SSE /events
                      v          |
                 Express API ----+
                 (producer and event gateway)
                      |
                BullMQ Queue
                      |
                    Redis
                      |
                BullMQ Worker
                  (consumer)
                      |
              Simulated email work
```

The API adds jobs to BullMQ. Redis stores and coordinates queue state; it does not execute the application code. The separately running worker claims jobs and executes the processor.

The API uses BullMQ `QueueEvents` to observe lifecycle events and forwards them to connected browsers over SSE. The dashboard fetches the current job lists through `GET /jobs` and refreshes them every 1.5 seconds; the worker terminal receives live event updates through SSE.

## Tech stack

- **Frontend:** Next.js, React, TypeScript
- **API:** Node.js, Express, TypeScript
- **Background jobs:** BullMQ
- **Queue coordination:** Redis 7
- **Redis client:** ioredis
- **Validation:** Zod
- **Workspace management:** npm workspaces
- **Local infrastructure:** Docker Compose

## Project structure

```text
asyncflow-lab/
├── apps/
│   ├── api/          # Express API, BullMQ producer, QueueEvents and SSE
│   ├── worker/       # Background job processor
│   └── web/          # Next.js monitoring dashboard
├── packages/
│   └── shared/       # Shared TypeScript configuration and Redis settings
├── docker-compose.yml
├── package.json
└── tsconfig.base.json
```

## Prerequisites

- Node.js and npm
- Docker with Docker Compose, or Colima with a configured Docker context

## Run locally

Run each application in a separate terminal.

### 1. Install dependencies

From the repository root:

```bash
npm install
```

### 2. Start Redis

The Compose configuration maps host port **6380** to Redis container port **6379**.

With Docker:

```bash
docker compose up -d
```

With the `colima-personal` context:

```bash
docker --context colima-personal compose up -d
```

Check Redis:

```bash
docker --context colima-personal compose ps
docker --context colima-personal exec asyncflow-redis redis-cli ping
```

Expected response:

```text
PONG
```

The shared Redis connection configuration currently uses `127.0.0.1:6380`.

### 3. Build the shared package

```bash
npm run build --workspace @asyncflow/shared
```

### 4. Start the API

```bash
npm run dev --workspace @asyncflow/api
```

The API listens on port **4000**. Check its health:

```bash
curl http://localhost:4000/health
```

### 5. Start the worker

In another terminal:

```bash
npm run dev --workspace @asyncflow/worker
```

The worker listens for jobs on the `email` queue. Keep this process running while testing job processing.

### 6. Start the dashboard

In a third terminal:

```bash
npm run dev --workspace @asyncflow/web
```

The web app expects the API URL to be configured in `apps/web/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

Open [http://localhost:3000](http://localhost:3000).

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | API health check |
| POST | `/jobs/email` | Validate and enqueue an email job |
| GET | `/jobs` | Retrieve jobs grouped by queue state |
| GET | `/events` | Open an SSE connection for queue lifecycle events |

### Create an email job

With Redis, the API, and the worker running:

```bash
curl -X POST http://localhost:4000/jobs/email \
  -H "Content-Type: application/json" \
  -d '{"to":"user@example.com","subject":"Welcome to AsyncFlow"}'
```

The API returns the created job ID. The worker then picks up and processes the job asynchronously.

### Exercise failure and retry scenarios

The worker includes deterministic test cases:

| Recipient | Expected behavior |
| --- | --- |
| `user@example.com` | Successful simulated processing |
| `retry-test@example.com` | Fails temporarily on the first two attempts, then succeeds |
| `failure-test@example.com` | Fails on every attempt and ends in the failed state |

The queue is configured for 3 attempts with exponential backoff starting at 1 second. These scenarios are for local learning and demonstration, not real email delivery.

## Dashboard

The dashboard currently provides:

- Job columns for waiting, active, completed, and failed states
- Job creation through the API
- Job inspection, including recipient, subject, attempts, and timestamps
- Queue state refresh through the jobs API
- A Live Worker Terminal displaying lifecycle events streamed from the API over SSE
- Connection status for the SSE stream
- A visual overview of the API, Redis/BullMQ queue, and worker architecture

The dashboard is a monitoring interface for this learning project; it is not intended to be a production operations console.

## Reliability learning roadmap

The next areas to implement and verify are:

1. Queue-wide metrics and accurate counts independent of the dashboard's recent-job lists
2. Failure handling, job retention, and controlled manual retry
3. Idempotency and duplicate enqueue protection
4. Worker concurrency and throughput experiments
5. Graceful shutdown, stalled-job detection, and worker crash recovery
6. Automated tests for queue behavior, retries, and API contracts
7. Structured logging, improved observability, and architecture documentation

After the core reliability workflow is complete, the project may be extended with a local SMTP testing service, persistent order data, and payment-provider test workflows.

## Important notes

- Redis is used by BullMQ for queue coordination; it is not the application's relational database.
- The API and worker are separate long-running processes. Starting the API alone does not execute queued jobs; the worker must also be running.
- Background jobs may be attempted more than once. The current project is intended to explore how to make processing safe under retries and recovery.
- Email processing is simulated. No email provider, SMTP server, payment provider, or production service is contacted.
