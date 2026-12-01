import { DeleteObjectsCommand } from "@aws-sdk/client-s3";
import { r2Client, R2_BUCKET_NAME, R2_PUBLIC_URL } from "./r2.js";
import { removeUploadedFiles } from "../db/uploadedFiles.js";

export async function deleteOwnedFiles(
  urls: string[],
  ownerId: string,
): Promise<void> {
  const prefix = `${ownerId}/`;
  const keys = urls
    .filter((url) => url.startsWith(`${R2_PUBLIC_URL}/`))
    .map((url) => url.slice(R2_PUBLIC_URL.length + 1))
    .filter((key) => key.startsWith(prefix));

  if (keys.length === 0) return;

  await r2Client.send(
    new DeleteObjectsCommand({
      Bucket: R2_BUCKET_NAME,
      Delete: { Objects: keys.map((Key) => ({ Key })) },
    }),
  );

  await removeUploadedFiles(keys);
}
