import { CURRENT_INTRO_VERSION } from '@visual-ai/shared';
import mongoose from 'mongoose';

import { mongoUri } from './legacyUser';

const USERS_COLLECTION = 'users';

/** Applies one Mongo-direct update to the shared E2E user, failing loudly if the user is missing. */
async function updateE2EUser(
  userId: string,
  update: mongoose.mongo.UpdateFilter<mongoose.mongo.Document>,
  caller: string,
): Promise<void> {
  const conn = await mongoose.createConnection(mongoUri()).asPromise();
  try {
    const result = await conn.collection(USERS_COLLECTION).updateOne({ userId }, update);
    if (result.matchedCount !== 1) {
      throw new Error(`[e2e] ${caller}: user ${userId} not found`);
    }
  } finally {
    await conn.close();
  }
}

/**
 * Marks the current intro as seen for the shared E2E user (Mongo-direct).
 * Its modal backdrop otherwise blocks every studio click, and the stored value is
 * shared state that another run can leave unset.
 */
export async function markIntroSeen(userId: string): Promise<void> {
  await updateE2EUser(
    userId,
    { $set: { seenIntroVersion: CURRENT_INTRO_VERSION } },
    'markIntroSeen',
  );
}

/**
 * Puts the shared E2E user back on the free plan with no stored subscription (Mongo-direct).
 * Also marks the intro as seen, for the same reason as markIntroSeen.
 */
export async function resetToFree(userId: string): Promise<void> {
  await updateE2EUser(
    userId,
    {
      $set: { plan: 'free', seenIntroVersion: CURRENT_INTRO_VERSION },
      $unset: { subscription: '' },
    },
    'resetToFree',
  );
}
