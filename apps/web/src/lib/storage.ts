import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

/**
 * Armazenamento de arquivos enviados por moradores.
 * Produção (VPS): MinIO do próprio docker-compose (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY).
 * Desenvolvimento e testes: pasta local (UPLOAD_DIR, padrão ./.uploads).
 * Os arquivos nunca são públicos diretamente: são servidos por /api/fotos/[chave], que confere a permissão.
 */
interface Storage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}

const KEY = /^[a-z]+\/[a-f0-9]{32}\.webp$/;
function checkKey(key: string) {
  if (!KEY.test(key)) throw new Error("Chave de arquivo inválida.");
  return key;
}

function localStorage(dir: string): Storage {
  const full = (key: string) => path.join(dir, checkKey(key));
  return {
    async put(key, body) {
      await mkdir(path.dirname(full(key)), { recursive: true });
      await writeFile(full(key), body, { mode: 0o640 });
    },
    async get(key) {
      try {
        return await readFile(full(key));
      } catch {
        return null;
      }
    },
    async remove(key) {
      await rm(full(key), { force: true });
    },
  };
}

function s3Storage(): Storage {
  const bucket = process.env.S3_BUCKET || "gravatai360";
  const client = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION || "us-east-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? "",
      secretAccessKey: process.env.S3_SECRET_KEY ?? "",
    },
  });
  let bucketReady = false;
  return {
    async put(key, body, contentType) {
      const cmd = () =>
        client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: checkKey(key),
            Body: body,
            ContentType: contentType,
          }),
        );
      try {
        await cmd();
      } catch (e) {
        if (bucketReady || (e as { name?: string }).name !== "NoSuchBucket") throw e;
        await client.send(new CreateBucketCommand({ Bucket: bucket }));
        bucketReady = true;
        await cmd();
      }
    },
    async get(key) {
      try {
        const r = await client.send(new GetObjectCommand({ Bucket: bucket, Key: checkKey(key) }));
        return r.Body ? Buffer.from(await r.Body.transformToByteArray()) : null;
      } catch (e) {
        if ((e as { name?: string }).name === "NoSuchKey") return null;
        throw e;
      }
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: checkKey(key) }));
    },
  };
}

let instance: Storage | null = null;
export function storage(): Storage {
  if (!instance) {
    instance =
      process.env.S3_ENDPOINT && process.env.S3_ACCESS_KEY
        ? s3Storage()
        : localStorage(path.resolve(process.env.UPLOAD_DIR || ".uploads"));
  }
  return instance;
}
