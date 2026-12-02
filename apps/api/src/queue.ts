import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { redisConnection } from "@asyncflow/shared";
import { QueueEvents } from "bullmq";

export const redis = new Redis(redisConnection);

export const emailQueue = new Queue("email", {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 1000,
    },
  },
});

const queueEventsRedis = new Redis({
  ...redisConnection,
  maxRetriesPerRequest: null,
});

export const emailQueueEvents = new QueueEvents("email", {
  connection: queueEventsRedis,
});
