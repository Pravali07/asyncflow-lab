import express, { type Response } from "express";
import { emailQueue, emailQueueEvents, redis } from "./queue.js";
import { emailJobSchema } from "./schemas/email-job.schema.js";
import cors from "cors";
import { randomUUID, createHash } from "node:crypto";

const app = express();
const PORT = 4000;

app.use(
  cors({
    origin: "http://localhost:3000",
  }),
);

app.use(express.json());
const clients = new Set<Response>();
type WorkerEventLevel = "info" | "success" | "warning" | "error";

function broadcastEvent(
  event: string,
  jobId: string,
  message: string,
  level: WorkerEventLevel,
) {
  const payload = {
    id: randomUUID(),
    jobId,
    timestamp: new Date().toISOString(),
    event,
    message,
    level,
  };

  for (const client of clients) {
    client.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

type IdempotencyStage =
  | "received"
  | "fingerprint"
  | "redis"
  | "bullmq"
  | "response";

type IdempotencyOutcome =
  | "success"
  | "duplicate"
  | "conflict"
  | "processing"
  | "error";

function broadcastIdempotencyEvent(
  stage: IdempotencyStage,
  message: string,
  level: WorkerEventLevel,
  details?: {
    key?: string;
    fingerprint?: string;
    jobId?: string;
    outcome?: IdempotencyOutcome;
  },
) {
  const payload = {
    id: randomUUID(),
    event: `idempotency.${stage}`,
    stage,
    timestamp: new Date().toISOString(),
    message,
    level,
    ...details,
  };

  for (const client of clients) {
    client.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "asyncflow-api",
  });
});

app.get("/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  res.flushHeaders();

  clients.add(res);

  res.write(
    `data: ${JSON.stringify({
      id: randomUUID(),
      event: "connected",
      message: "Connected to AsyncFlow event stream",
      timestamp: new Date().toISOString(),
      level: "success",
    })}\n\n`,
  );

  const heartbeat = setInterval(() => {
    res.write(": keep-alive\n\n");
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(res);
    console.log("SSE client disconnected");
  });

  console.log("New SSE client connected");
});

app.post("/jobs/email", async (req, res) => {
  try {
    const result = emailJobSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        message: "Invalid email job data",
        errors: result.error.issues,
      });
    }

    const idempotencyKey = req.get("Idempotency-Key");

    if (!idempotencyKey?.trim()) {
      return res.status(400).json({
        message: "Idempotency-Key header is required",
      });
    }

    const token = randomUUID();

    broadcastIdempotencyEvent(
      "received",
      "Request received with idempotency key",
      "info",
      { key: idempotencyKey },
    );

    const { to, subject, textBody } = result.data;

    const fingerprint = createHash("sha256")
      .update(JSON.stringify({ to, subject, textBody }))
      .digest("hex");

    broadcastIdempotencyEvent(
      "fingerprint",
      "SHA-256 request fingerprint generated",
      "success",
      { key: idempotencyKey, fingerprint },
    );

    // Step 1: Try to reserve the idempotency key in Redis.
    const idempotencyResult = await redis.set(
      `idempotency:${idempotencyKey}`,
      JSON.stringify({
        status: "PROCESSING",
        fingerprint,
        token,
      }),
      "EX",
      60,
      "NX",
    );

    if (idempotencyResult) {
      broadcastIdempotencyEvent(
        "redis",
        "Redis reservation acquired. Key did not previously exist.",
        "success",
        { key: idempotencyKey, fingerprint },
      );
    }

    // Step 2: The key already exists. Check the existing request.
    if (!idempotencyResult) {
      const existingRecord = await redis.get(`idempotency:${idempotencyKey}`);

      if (!existingRecord) {
        broadcastIdempotencyEvent(
          "redis",
          "Idempotency record no longer exists.",
          "warning",
          { key: idempotencyKey, fingerprint },
        );

        broadcastIdempotencyEvent(
          "response",
          "Reservation expired. Client must retry.",
          "error",
          { key: idempotencyKey, fingerprint, outcome: "error" },
        );

        return res.status(409).json({
          message: "Idempotency key reservation expired. Please retry.",
        });
      }

      const existingData = JSON.parse(existingRecord);

      // Same key, different payload.
      if (existingData.fingerprint !== fingerprint) {
        broadcastIdempotencyEvent(
          "redis",
          "Idempotency key exists, but the fingerprint does not match.",
          "error",
          {
            key: idempotencyKey,
            fingerprint,
            outcome: "conflict",
          },
        );

        broadcastIdempotencyEvent(
          "response",
          "Request rejected because the payload differs.",
          "error",
          { key: idempotencyKey, fingerprint, outcome: "conflict" },
        );

        return res.status(409).json({
          message: "Idempotency key reused with a different request payload",
        });
      }

      // Same key, same payload.
      broadcastIdempotencyEvent(
        "redis",
        "Existing idempotency key found. Fingerprint matches.",
        "success",
        { key: idempotencyKey, fingerprint },
      );

      // Check whether the original job was already created.
      if (existingData.status === "CREATED" && existingData.jobId) {
        const existingJob = await emailQueue.getJob(existingData.jobId);

        broadcastIdempotencyEvent(
          "bullmq",
          existingJob
            ? "Existing BullMQ job found. Reusing the original job."
            : "Original BullMQ job could not be found.",
          existingJob ? "success" : "warning",
          {
            key: idempotencyKey,
            fingerprint,
            jobId: existingJob?.id ?? existingData.jobId,
          },
        );

        if (existingJob) {
          broadcastIdempotencyEvent(
            "response",
            "Returning the original job. No new job was created.",
            "success",
            {
              key: idempotencyKey,
              fingerprint,
              jobId: existingJob.id ?? undefined,
              outcome: "duplicate",
            },
          );

          return res.status(200).json({
            message: "Returning existing email job",
            id: existingJob.id,
          });
        }

        broadcastIdempotencyEvent(
          "response",
          "Original job could not be found.",
          "error",
          {
            key: idempotencyKey,
            fingerprint,
            jobId: existingData.jobId,
            outcome: "error",
          },
        );

        return res.status(409).json({
          message: "Original job could not be found",
        });
      }

      // The original request has not finished creating its job.
      broadcastIdempotencyEvent(
        "response",
        "Request with this idempotency key is still processing.",
        "info",
        {
          key: idempotencyKey,
          fingerprint,
          outcome: "processing",
        },
      );

      return res.status(409).json({
        message: "Request with this idempotency key is still processing",
      });
    }

    // Step 3: Create a new BullMQ job.
    const job = await emailQueue.add("send-email", { to, subject, textBody });

    broadcastIdempotencyEvent(
      "bullmq",
      "New email job added to BullMQ.",
      "success",
      {
        key: idempotencyKey,
        fingerprint,
        jobId: job.id ?? undefined,
      },
    );

    // Step 4: Update the Redis reservation using the ownership token.
    const updateResult = await redis.eval(
      `
        local existingRecord = redis.call("GET", KEYS[1])

        if not existingRecord then
          return 0
        end

        local data = cjson.decode(existingRecord)

        if data.token ~= ARGV[1] then
          return -1
        end

        data.status = "CREATED"
        data.jobId = ARGV[2]

        redis.call(
          "SET",
          KEYS[1],
          cjson.encode(data),
          "EX",
          60
        )

        return 1
      `,
      1,
      `idempotency:${idempotencyKey}`,
      token,
      job.id!,
    );

    if (updateResult !== 1) {
      broadcastIdempotencyEvent(
        "redis",
        "Failed to update the idempotency record.",
        "error",
        {
          key: idempotencyKey,
          fingerprint,
          jobId: job.id ?? undefined,
        },
      );

      broadcastIdempotencyEvent(
        "response",
        "Job created, but the idempotency record could not be updated.",
        "error",
        {
          key: idempotencyKey,
          fingerprint,
          jobId: job.id ?? undefined,
          outcome: "error",
        },
      );

      console.error("Failed to update idempotency record:", updateResult);

      return res.status(500).json({
        message: "Job created, but failed to update idempotency record",
        jobId: job.id,
      });
    }

    broadcastIdempotencyEvent(
      "redis",
      "Idempotency record updated successfully.",
      "success",
      {
        key: idempotencyKey,
        fingerprint,
        jobId: job.id ?? undefined,
      },
    );

    // Step 5: Return the newly created job.
    broadcastIdempotencyEvent(
      "response",
      "New email job created successfully.",
      "success",
      {
        key: idempotencyKey,
        fingerprint,
        jobId: job.id ?? undefined,
        outcome: "success",
      },
    );

    return res.status(201).json({
      message: "Email job added to queue",
      jobId: job.id,
    });
  } catch (error) {
    console.error("Failed to add email job:", error);

    return res.status(500).json({
      message: "Failed to add email job",
    });
  }
});

app.get("/jobs", async (req, res) => {
  try {
    const [waiting, active, completed, failed] = await Promise.all([
      emailQueue.getJobs(["waiting", "delayed"], 0, 49, true),
      emailQueue.getJobs(["active"], 0, 49, true),
      emailQueue.getJobs(["completed"], 0, 49, true),
      emailQueue.getJobs(["failed"], 0, 49, true),
    ]);

    const serializeJobs = async (jobs: typeof waiting) =>
      Promise.all(
        jobs.map(async (job) => ({
          id: job.id,
          name: job.name,
          data: job.data,
          status: await job.getState(),
          attemptsMade: job.attemptsMade,
          createdAt: job.timestamp,
          processedAt: job.processedOn,
          finishedAt: job.finishedOn,
          failedReason: job.failedReason,
        })),
      );

    const [waitingJobs, activeJobs, completedJobs, failedJobs] =
      await Promise.all([
        serializeJobs(waiting),
        serializeJobs(active),
        serializeJobs(completed),
        serializeJobs(failed),
      ]);

    res.json({
      waiting: waitingJobs,
      active: activeJobs,
      completed: completedJobs,
      failed: failedJobs,
    });
  } catch (error) {
    console.error("Failed to fetch jobs:", error);

    res.status(500).json({
      message: "Failed to fetch jobs",
    });
  }
});

app.listen(PORT, () => {
  console.log(`API server running on http://localhost:${PORT}`);
});

emailQueueEvents.on("waiting", ({ jobId }) => {
  console.log(`Job ${jobId} is now waiting`);

  broadcastEvent("waiting", jobId, `Job ${jobId} added to queue`, "info");
});

emailQueueEvents.on("active", ({ jobId }) => {
  console.log(`Job ${jobId} is now active`);

  broadcastEvent("active", jobId, `Job ${jobId} is being processed`, "info");
});

emailQueueEvents.on("completed", ({ jobId }) => {
  console.log(`Job ${jobId} has been completed`);

  broadcastEvent(
    "completed",
    jobId,
    `Job ${jobId} completed successfully`,
    "success",
  );
});

emailQueueEvents.on("failed", ({ jobId, failedReason }) => {
  console.log(`Job ${jobId} has failed with reason: ${failedReason}`);

  broadcastEvent(
    "failed",
    jobId,
    `Job ${jobId} failed: ${failedReason}`,
    "error",
  );
});

emailQueueEvents.on("delayed", ({ jobId }) => {
  console.log(`Job ${jobId} is now delayed`);

  broadcastEvent("delayed", jobId, `Job ${jobId} retry scheduled`, "warning");
});

emailQueueEvents.on("stalled", ({ jobId }) => {
  console.log(`Job ${jobId} has stalled`);

  broadcastEvent("stalled", jobId, `Job ${jobId} stalled`, "warning");
});

emailQueueEvents.on("error", (error) => {
  console.error("Queue event error:", error);
});
