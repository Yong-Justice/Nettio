import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type HeadObjectCommandOutput
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const BUCKET = process.env.NETTIO_PRIVATE_DOCUMENTS_BUCKET ?? "nettio-private-documents";

function client(): S3Client {
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const region = process.env.AWS_REGION;
  if (!accessKeyId || !secretAccessKey || !endpoint || !region) {
    throw new Error("Private document storage is not configured for this deployment.");
  }
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".storage.c-9.eu-central-1.aws.neon.tech")) {
    throw new Error("Private document storage endpoint is not an approved HTTPS Neon endpoint.");
  }
  return new S3Client({
    region,
    endpoint: url.toString(),
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId, secretAccessKey }
  });
}

export async function createPrivateUploadUrl(input: {
  key: string;
  mimeType: string;
  size: number;
  expiresIn?: number;
}): Promise<string> {
  const s3 = client();
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: input.key,
    ContentType: input.mimeType,
    ContentLength: input.size,
  });
  return getSignedUrl(s3, command, { expiresIn: input.expiresIn ?? 300 });
}

export async function inspectPrivateObject(key: string): Promise<HeadObjectCommandOutput> {
  return client().send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
}

export async function readPrivateObjectPrefix(key: string, bytes = 16): Promise<Buffer> {
  const result = await client().send(new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Range: "bytes=0-" + Math.max(0, Math.min(bytes, 64) - 1)
  }));
  if (!result.Body) throw new Error("The uploaded document has no readable body.");
  return Buffer.from(await result.Body.transformToByteArray());
}

export async function createPrivateDownloadUrl(key: string, expiresIn = 120): Promise<string> {
  const command = new HeadObjectCommand({ Bucket: BUCKET, Key: key });
  // Validate object exists before issuing a short-lived download URL.
  await client().send(command);
  const getCommand = new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ResponseContentDisposition: 'attachment; filename="nettio-document"',
    ResponseCacheControl: "private, no-store"
  });
  return getSignedUrl(client(), getCommand, { expiresIn });
}

export async function deletePrivateObject(key: string): Promise<void> {
  await client().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}
