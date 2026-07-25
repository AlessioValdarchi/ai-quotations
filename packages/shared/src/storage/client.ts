import { S3Client } from "@aws-sdk/client-s3";

// Client S3 lazy singleton. Punta a MinIO (S3_ENDPOINT=http://minio:9000, path-style) in
// sviluppo/Docker; se S3_ENDPOINT è assente usa AWS S3 reale (produzione via config).
let client: S3Client | null = null;

export function getS3Client(): S3Client {
  if (client) return client;
  client = new S3Client({
    endpoint: process.env.S3_ENDPOINT, // undefined = AWS reale
    region: process.env.S3_REGION ?? "us-east-1",
    forcePathStyle: true, // MinIO richiede path-style (no virtual-host bucket)
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? "",
      secretAccessKey: process.env.S3_SECRET_KEY ?? "",
    },
  });
  return client;
}

export function bucket(): string {
  return process.env.S3_BUCKET ?? "attachments";
}
