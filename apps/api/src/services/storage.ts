import crypto from 'node:crypto';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import exifr from 'exifr';
import sharp from 'sharp';
import { config } from '../config.js';

export const s3Client = new S3Client({
  region: config.s3.region,
  endpoint: config.s3.endpoint,
  forcePathStyle: config.s3.forcePathStyle,
  credentials: {
    accessKeyId: config.s3.accessKeyId,
    secretAccessKey: config.s3.secretAccessKey,
  },
});

let bucketReady = false;

export async function ensurePhotoBucket(): Promise<void> {
  if (bucketReady) return;
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: config.s3.bucket }));
    bucketReady = true;
  } catch {
    try {
      await s3Client.send(new CreateBucketCommand({ Bucket: config.s3.bucket }));
      bucketReady = true;
    } catch (err) {
      console.warn('Could not auto-create S3 bucket (may already exist or lack perms):', err);
    }
  }
}

export interface StoredPhotoResult {
  storageKey: string;
  thumbKey: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  takenAt: Date;
}

export async function processAndUploadPhoto(params: {
  buffer: Buffer;
  locationId: string;
  entityFolder: string;
  takenAtOverride?: Date;
}): Promise<StoredPhotoResult> {
  await ensurePhotoBucket();

  let exifDate: Date | undefined;
  try {
    const parsed = await exifr.parse(params.buffer, ['DateTimeOriginal', 'CreateDate']);
    const candidate = parsed?.DateTimeOriginal ?? parsed?.CreateDate;
    if (candidate instanceof Date && !Number.isNaN(candidate.getTime())) {
      exifDate = candidate;
    }
  } catch {
    // EXIF optional
  }

  const fullImage = sharp(params.buffer)
    .rotate()
    .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84 });

  const { data: fullBuffer, info: fullInfo } = await fullImage.toBuffer({
    resolveWithObject: true,
  });

  const thumbBuffer = await sharp(params.buffer)
    .rotate()
    .resize({ width: 480, height: 480, fit: 'cover', position: 'centre' })
    .webp({ quality: 76 })
    .toBuffer();

  const photoId = crypto.randomUUID();
  const baseKey = `photos/${params.locationId}/${params.entityFolder}/${photoId}`;
  const storageKey = `${baseKey}.webp`;
  const thumbKey = `${baseKey}_thumb.webp`;

  await Promise.all([
    s3Client.send(
      new PutObjectCommand({
        Bucket: config.s3.bucket,
        Key: storageKey,
        Body: fullBuffer,
        ContentType: 'image/webp',
      }),
    ),
    s3Client.send(
      new PutObjectCommand({
        Bucket: config.s3.bucket,
        Key: thumbKey,
        Body: thumbBuffer,
        ContentType: 'image/webp',
      }),
    ),
  ]);

  return {
    storageKey,
    thumbKey,
    mimeType: 'image/webp',
    sizeBytes: fullBuffer.byteLength,
    width: fullInfo.width,
    height: fullInfo.height,
    takenAt: params.takenAtOverride ?? exifDate ?? new Date(),
  };
}

export async function getPhotoObjectBuffer(
  key: string,
): Promise<{ buffer: Buffer; contentType: string }> {
  const res = await s3Client.send(
    new GetObjectCommand({
      Bucket: config.s3.bucket,
      Key: key,
    }),
  );
  const bytes = await res.Body?.transformToByteArray();
  if (!bytes) {
    throw new Error(`Empty S3 object for key ${key}`);
  }
  return {
    buffer: Buffer.from(bytes),
    contentType: res.ContentType || 'image/webp',
  };
}

export async function getPhotoPresignedUrl(key: string, expiresInSeconds = 900): Promise<string> {
  return getSignedUrl(
    s3Client,
    new GetObjectCommand({
      Bucket: config.s3.bucket,
      Key: key,
    }),
    { expiresIn: expiresInSeconds },
  );
}

export async function deletePhotoObjects(storageKey: string, thumbKey: string): Promise<void> {
  await Promise.allSettled([
    s3Client.send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: storageKey })),
    s3Client.send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: thumbKey })),
  ]);
}
