import mongoose from 'mongoose';

import { mongoUri } from './legacyUser';

const MEDIA_ASSETS_COLLECTION = 'mediaassets';

export type SeedAudioAssetOptions = {
  userId: string;
  /** Unique per test so parallel or repeated runs never collide on the unique jobId index. */
  token: string;
  durationSec: number;
};

export type SeededAsset = { id: string; title: string };

/** Opens one Mongo connection for the callback and always closes it. */
async function withMediaAssets<T>(fn: (assets: mongoose.mongo.Collection) => Promise<T>) {
  const conn = await mongoose.createConnection(mongoUri()).asPromise();
  try {
    return await fn(conn.collection(MEDIA_ASSETS_COLLECTION));
  } finally {
    await conn.close();
  }
}

/** Inserts one saved audio asset Mongo-direct, shaped like a finished fake music job. */
export async function seedAudioAsset(options: SeedAudioAssetOptions): Promise<SeededAsset> {
  const title = `e2e-media-${options.token}`;
  const doc = {
    userId: options.userId,
    type: 'audio',
    feature: 'music',
    modelKey: 'LYRIA_2',
    title,
    url: `https://res.cloudinary.com/e2e-mock-guard/video/upload/e2e/${title}.mp3`,
    publicId: '',
    resourceType: 'video',
    prompt: title,
    durationSec: options.durationSec,
    jobId: `job-${options.token}`,
    creditsCharged: 0,
    saved: true,
    createdAt: new Date(),
  };
  const { insertedId } = await withMediaAssets((assets) => assets.insertOne(doc));
  return { id: insertedId.toString(), title };
}

export type SeedImageAssetOptions = {
  userId: string;
  token: string;
  /** Where the browser fetches the file from; a stubbed fixture URL in e2e. */
  url: string;
};

/** Inserts one saved image asset Mongo-direct, shaped like a finished image-watermark job. */
export async function seedImageAsset(options: SeedImageAssetOptions): Promise<SeededAsset> {
  const title = `e2e-image-${options.token}`;
  const doc = {
    userId: options.userId,
    type: 'image',
    feature: 'watermark_image',
    modelKey: 'IMAGE_WATERMARK',
    title,
    url: options.url,
    publicId: '',
    resourceType: 'image',
    prompt: title,
    jobId: `job-${options.token}`,
    creditsCharged: 0,
    saved: true,
    createdAt: new Date(),
  };
  const { insertedId } = await withMediaAssets((assets) => assets.insertOne(doc));
  return { id: insertedId.toString(), title };
}

export async function deleteAudioAsset(id: string): Promise<void> {
  await withMediaAssets((assets) => assets.deleteOne({ _id: new mongoose.Types.ObjectId(id) }));
}

/** Type-neutral alias: the same delete works for any seeded media asset. */
export const deleteMediaAsset = deleteAudioAsset;

export type SeedLibraryAssetOptions = {
  userId: string;
  /** Unique per test; lands in the title, prompt and jobId so the unique jobId index never collides. */
  token: string;
  /** Distinguishes rows of one test, e.g. `a` / `b`. */
  label: string;
  feature?: 'music' | 'song' | 'speech';
  favorite?: boolean;
  durationSec?: number;
  createdAt?: Date;
  prompt?: string;
};

/** Inserts one saved library asset Mongo-direct (empty publicId, so no Cloudinary delete is ever made). */
export async function seedLibraryAsset(options: SeedLibraryAssetOptions): Promise<SeededAsset> {
  const title = `e2e-lib-${options.token}-${options.label}`;
  const doc = {
    userId: options.userId,
    type: 'audio',
    feature: options.feature ?? 'music',
    modelKey: 'LYRIA_2',
    title,
    url: `https://res.cloudinary.com/e2e-mock-guard/video/upload/e2e/${title}.mp3`,
    publicId: '',
    resourceType: 'video',
    prompt: options.prompt ?? title,
    durationSec: options.durationSec ?? 1,
    jobId: `job-${title}`,
    creditsCharged: 0,
    saved: true,
    ...(options.favorite ? { favorite: true } : {}),
    createdAt: options.createdAt ?? new Date(),
  };
  const { insertedId } = await withMediaAssets((assets) => assets.insertOne(doc));
  return { id: insertedId.toString(), title };
}

/** Removes every seeded row whose jobId carries the token (cleanup for rows the API did not delete). */
export async function deleteLibraryAssetsByToken(token: string): Promise<void> {
  await withMediaAssets((assets) =>
    assets.deleteMany({ jobId: { $regex: `^job-e2e-lib-${token}-` } }),
  );
}

export async function countMediaAssets(ids: string[]): Promise<number> {
  return withMediaAssets((assets) =>
    assets.countDocuments({ _id: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } }),
  );
}

/** Reads the stored title and favorite flag straight from Mongo, bypassing the API under test. */
export async function readStoredAsset(
  id: string,
): Promise<{ title: string; favorite?: boolean } | null> {
  const doc = await withMediaAssets((assets) =>
    assets.findOne({ _id: new mongoose.Types.ObjectId(id) }),
  );
  return doc ? { title: doc.title as string, favorite: doc.favorite as boolean | undefined } : null;
}
