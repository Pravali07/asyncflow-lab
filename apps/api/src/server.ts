import express from "express";
import { emailQueue } from "./queue.js";

const app = express();
const PORT = 4000;

app.use(express.json());

app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "asyncflow-api",
  });
});

app.post("/jobs/email", async (req, res) => {
  try {
    const { to, subject } = req.body;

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

app.listen(PORT, () => {
  console.log(`API server running on http://localhost:${PORT}`);
});
