# AsyncFlow Lab

A hands-on project for exploring reliable background job processing with **Node.js, TypeScript, Redis, and BullMQ**.

AsyncFlow Lab is being built incrementally as a learning project. The current implementation demonstrates an API enqueueing an email job and a separate worker processing it asynchronously.

## What it demonstrates

- Separating an HTTP API (producer) from background job execution (worker)
- Using BullMQ to manage jobs in Redis
- Processing jobs asynchronously outside the API request
- Sharing TypeScript configuration and Redis connection settings across workspace packages
- Running local infrastructure with Docker Compose

> **Current scope:** Email sending is simulated with console logs and a short delay. No real email is sent. The dashboard currently uses mock data; connecting it to live job data is planned work.

## Architecture

```text
                   POST /jobs/email
                         |
                         v
                  +-------------+
                  |  Express API|
                  |  (producer) |
                  +-------------+
                         |
                         v
                  +-------------+
                  |   BullMQ    |
                  |    Queue    |
                  +-------------+
                         |
                         v
                  +-------------+
                  |    Redis    |
                  | queue state |
                  +-------------+
                         |
                         v
                  +-------------+
                  | BullMQ Worker|
                  | (processor) |
                  +-------------+
                         |
                         v
                 Simulated email work
```

The API and worker are separate Node.js processes. BullMQ uses Redis to coordinate queue state and job delivery. The worker runs the job's processor function.

## Tech stack

- **Frontend:** Next.js, React, TypeScript
- **API:** Node.js, Express, TypeScript
- **Queue:** BullMQ
- **Queue storage/coordination:** Redis
- **Redis client:** ioredis
- **Shared code:** npm workspaces
- **Local infrastructure:** Docker Compose

## Project structure

```text
asyncflow-lab/
├── apps/
│   ├── api/          # Express API and BullMQ producer
│   ├── worker/       # Background job processor
│   └── web/          # Next.js dashboard
├── packages/
│   └── shared/       # Shared types and Redis configuration
├── docker-compose.yml
├── package.json
└── tsconfig.base.json
```

## Prerequisites

- Node.js and npm
- Docker with Docker Compose, or Colima with a configured Docker context

## Run locally

### 1. Install dependencies

From the repository root:

```bash
npm install
```

### 2. Start Redis

The Compose configuration maps **host port 6380** to Redis container port **6379**.

With Docker:

```bash
docker compose up -d
```

With the personal Colima context used for this project:

```bash
docker --context colima-personal compose up -d
```

Check that Redis is running:

```bash
docker --context colima-personal compose ps
docker --context colima-personal exec asyncflow-redis redis-cli ping
```

Expected Redis response:

```text
PONG
```

The shared Redis connection configuration currently points to `127.0.0.1:6380`.

### 3. Build the shared package

The API and worker import the shared workspace package. Build it before starting those processes:

```bash
npm run build --workspace @asyncflow/shared
```

### 4. Start the API

In a terminal:

```bash
npm run dev --workspace @asyncflow/api
```

The API listens on port **4000**.

Health check:

```bash
curl http://localhost:4000/health
```

### 5. Start the worker

In a second terminal:

```bash
npm run dev --workspace @asyncflow/worker
```

The worker listens for jobs on the `email` queue.

### 6. Start the dashboard

In a third terminal:

```bash
npm run dev --workspace @asyncflow/web
```

Open [http://localhost:3000](http://localhost:3000).

## Try the email job API

With Redis, the API, and the worker running, submit a job:

```bash
curl -X POST http://localhost:4000/jobs/email \
  -H "Content-Type: application/json" \
  -d '{"to":"user@example.com","subject":"Welcome to AsyncFlow"}'
```

The API responds with a job ID. The worker should then log that it picked up and processed the job.

This is a simulated email task: it does not contact an email provider or send an actual message.

## Learning roadmap

Planned areas of exploration include:

- Job lifecycle and queue states
- Worker concurrency and graceful shutdown
- Retries and exponential backoff
- Idempotency and duplicate job execution
- Failed and stalled job recovery
- Database consistency and the transactional outbox pattern
- Live dashboard data, automated tests, and observability

The implementation will evolve as these concepts are added.

## Important notes

- Redis is used by BullMQ for queue coordination; it is not the application's relational database.
- Queue processing should be designed for possible repeated execution. A successful enqueue does not mean the job has completed.
- The current email processor is for local learning and demonstration only.
