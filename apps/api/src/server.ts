import express, { type Response } from "express";
import { emailQueue, emailQueueEvents } from "./queue.js";
import { emailJobSchema } from "./schemas/email-job.schema.js";
import cors from "cors";
import { randomUUID } from "node:crypto";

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

    const { to, subject } = result.data;

    const job = await emailQueue.add("send-email", {
      to,
      subject,
    });

    res.status(201).json({
      message: "Email job added successfully",
      id: job.id,
    });
  } catch (error) {
    console.error("Failed to add email job:", error);

    res.status(500).json({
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
