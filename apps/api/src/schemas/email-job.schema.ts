import { z } from "zod";

export const emailJobSchema = z.object({
  to: z.email(),
  subject: z.string().min(1),
  textBody: z.string().min(1),
});
