import { Worker } from "bullmq";
import { Redis } from "ioredis";
import { redisConnection } from "@asyncflow/shared";
import { sendEmail } from "./services/email.service.js";

const redis = new Redis({
  ...redisConnection,
  maxRetriesPerRequest: null,
});

const emailWorker = new Worker(
  "email",
  async (job) => {
    console.log("Processing email job:", job.id);

    const { to, subject, textBody } = job.data;

    console.log(`Sending email to: ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(`Text body: ${textBody}`);

    if (to === "retry-test@example.com" && job.attemptsMade < 2) {
      console.log(`Simulated failure on attempt ${job.attemptsMade + 1}`);
      throw new Error("Temporary email service unavailable");
    }

    if (to === "failure-test@example.com") {
      throw new Error("Failed to send email");
    }

    // Simulate email processing
    await sendEmail(to, subject, textBody);

    console.log(`Email successfully processed: ${job.id}`);

    return {
      success: true,
      recipient: to,
    };
  },
  {
    connection: redis,
  },
);

emailWorker.on("completed", (job) => {
  console.log(`Job ${job.id} completed successfully`);
});

emailWorker.on("failed", (job, error) => {
  console.error(`Job ${job?.id} failed:`, error);
});

console.log("Email worker is listening for jobs...");
