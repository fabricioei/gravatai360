/**
 * Gravação de fotos oficiais no mesmo armazenamento do site (MinIO em produção, pasta local em
 * desenvolvimento). O site serve os arquivos por /api/fotos/<chave>.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { CreateBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export interface PhotoStore {
  put(key: string, body: Buffer): Promise<void>;
}

const KEY = /^representantes\/[a-f0-9]{32}\.webp$/;

export function photoStore(env: NodeJS.ProcessEnv = process.env): PhotoStore {
  if (env.S3_ENDPOINT && env.S3_ACCESS_KEY) {
    const bucket = env.S3_BUCKET || "gravatai360";
    const client = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION || "us-east-1",
      forcePathStyle: true,
      credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY ?? "" },
    });
    return {
      async put(key, body) {
        if (!KEY.test(key)) throw new Error("Chave de arquivo inválida.");
        const send = () =>
          client.send(
            new PutObjectCommand({
              Bucket: bucket,
              Key: key,
              Body: body,
              ContentType: "image/webp",
            }),
          );
        try {
          await send();
        } catch (e) {
          if ((e as { name?: string }).name !== "NoSuchBucket") throw e;
          await client.send(new CreateBucketCommand({ Bucket: bucket }));
          await send();
        }
      },
    };
  }
  // Desenvolvimento: a mesma pasta que o site usa quando roda em apps/web.
  const dir = path.resolve(env.UPLOAD_DIR || "../web/.uploads");
  return {
    async put(key, body) {
      if (!KEY.test(key)) throw new Error("Chave de arquivo inválida.");
      const full = path.join(dir, key);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, body, { mode: 0o640 });
    },
  };
}
