import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import prisma from "@/lib/db";
import { defaultOptions } from "./fields";

function encryptionKey() {
  const secret = process.env.TRACKER_KEY_ENCRYPTION_SECRET;
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) throw new Error("Missing server key.");
  return Buffer.from(secret, "hex");
}

export function encryptKey(userId: string, value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(userId));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

export function decryptKey(userId: string, value: string) {
  const bytes = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}

export async function getOptions(userId: string) {
  const settings = await prisma.geminiLink.findUnique({
    where: { userId },
    select: { primary: true, fallback: true },
  });
  return settings ? { ...settings, configured: true } : defaultOptions;
}
