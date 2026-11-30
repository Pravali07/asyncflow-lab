import express from "express";
import { emailQueue } from "./queue.js";
import { emailJobSchema } from "./schemas/email-job.schema.js";
import cors from "cors";

const app = express();
const PORT = 4000;

app.use(
  cors({
    origin: "http://localhost:3000",
  }),
);

app.use(express.json());

app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "asyncflow-api",
  });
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
      jobId: job.id,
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
    const jobs = await emailQueue.getJobs(
      ["waiting", "active", "completed", "failed"],
      0,
      49,
      true,
    );

    const jobDetails = await Promise.all(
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

    res.json(jobDetails);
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
