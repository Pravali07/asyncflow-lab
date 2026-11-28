import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { redisConnection } from "@asyncflow/shared";

const redis = new Redis(redisConnection);

export const emailQueue = new Queue("email", {
  connection: redis,
});
