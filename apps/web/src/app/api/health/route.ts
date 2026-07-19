import { createHealthCheck } from "@ai-quotations/shared";

export async function GET() {
  const health = createHealthCheck();
  return Response.json(health);
}
