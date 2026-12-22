import { eq } from 'drizzle-orm';
import type { UpdateBedInput } from '@trelliser/shared';
import { assertLocationAccess, HttpError } from '../auth/middleware.js';
import type { AuthContext } from '../auth/types.js';
import { db } from '../db/index.js';
import { plantBeds } from '../db/schema.js';

export async function updateBed(
  auth: AuthContext,
  bedId: string,
  updates: UpdateBedInput,
): Promise<typeof plantBeds.$inferSelect> {
  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  const [updated] = await db
    .update(plantBeds)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(plantBeds.id, bedId))
    .returning();

  if (!updated) throw new HttpError(404, 'Plant bed not found');
  return updated;
}
