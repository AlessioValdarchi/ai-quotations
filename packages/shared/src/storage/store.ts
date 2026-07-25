import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { bucket, getS3Client } from "./client.js";

// Content store per allegati email + PDF preventivi (regola d'oro: mai i byte nel DB, qui solo
// la chiave). Object storage S3-compatibile (MinIO in dev/Docker), non il filesystem dei sorgenti.

let bucketReady = false;

// MinIO non crea il bucket da solo: lo garantiamo una volta per processo (idempotente).
async function ensureBucket(): Promise<void> {
  if (bucketReady) return;
  const client = getS3Client();
  const b = bucket();
  try {
    await client.send(new HeadBucketCommand({ Bucket: b }));
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: b }));
  }
  bucketReady = true;
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<string> {
  await ensureBucket();
  await getS3Client().send(
    new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: contentType }),
  );
  return key;
}

export async function getObject(key: string): Promise<Buffer> {
  const out = await getS3Client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  if (!out.Body) throw new Error(`Oggetto assente: ${key}`);
  const bytes = await out.Body.transformToByteArray();
  return Buffer.from(bytes);
}

export async function deleteObject(key: string): Promise<void> {
  await getS3Client().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
