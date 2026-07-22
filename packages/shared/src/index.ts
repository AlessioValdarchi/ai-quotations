import { z } from "zod";

export * from "./retry.js";

// Placeholder: minimal Zod schema to validate project structure
export const HealthCheckSchema = z.object({
  status: z.enum(["ok", "error"]),
});

export type HealthCheck = z.infer<typeof HealthCheckSchema>;

export function createHealthCheck(): HealthCheck {
  return { status: "ok" };
}
