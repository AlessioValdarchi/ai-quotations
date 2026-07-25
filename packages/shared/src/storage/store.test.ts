import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";

const send = vi.fn();

vi.mock("./client.js", () => ({
  getS3Client: () => ({ send }),
  bucket: () => "test-bucket",
}));

// Modulo con stato (bucketReady) resettato per test: import dinamico dopo resetModules.
async function loadStore() {
  vi.resetModules();
  return import("./store.js");
}

beforeEach(() => {
  send.mockReset();
});

describe("putObject", () => {
  it("crea il bucket se manca, poi carica l'oggetto con chiave/body/content-type", async () => {
    send
      .mockRejectedValueOnce(new Error("NotFound")) // HeadBucket → bucket assente
      .mockResolvedValueOnce({}) // CreateBucket
      .mockResolvedValueOnce({}); // PutObject
    const { putObject } = await loadStore();

    const key = await putObject("allegati/1/2/foto.jpg", Buffer.from("bytes"), "image/jpeg");

    expect(key).toBe("allegati/1/2/foto.jpg");
    expect(send).toHaveBeenNthCalledWith(1, expect.any(HeadBucketCommand));
    expect(send).toHaveBeenNthCalledWith(2, expect.any(CreateBucketCommand));
    const put = send.mock.calls[2][0] as PutObjectCommand;
    expect(put).toBeInstanceOf(PutObjectCommand);
    expect(put.input).toMatchObject({
      Bucket: "test-bucket",
      Key: "allegati/1/2/foto.jpg",
      ContentType: "image/jpeg",
    });
  });

  it("non ricrea il bucket se esiste già (HeadBucket ok, una volta per processo)", async () => {
    send.mockResolvedValue({}); // HeadBucket ok, poi Put per ogni chiamata
    const { putObject } = await loadStore();

    await putObject("a/1.pdf", Buffer.from("x"), "application/pdf");
    await putObject("a/2.pdf", Buffer.from("y"), "application/pdf");

    // 1 HeadBucket + 2 Put (nessun CreateBucket, nessun secondo Head)
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls[0][0]).toBeInstanceOf(HeadBucketCommand);
    expect(send.mock.calls[1][0]).toBeInstanceOf(PutObjectCommand);
    expect(send.mock.calls[2][0]).toBeInstanceOf(PutObjectCommand);
  });
});

describe("getObject", () => {
  it("restituisce il contenuto come Buffer", async () => {
    send.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
    });
    const { getObject } = await loadStore();

    const buf = await getObject("allegati/1/2/foto.jpg");

    expect(send.mock.calls[0][0]).toBeInstanceOf(GetObjectCommand);
    expect(Buffer.isBuffer(buf)).toBe(true);
    expect([...buf]).toEqual([1, 2, 3]);
  });
});
