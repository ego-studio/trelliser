import { and, eq } from 'drizzle-orm';
import type { UpdateBedPlantInput } from '@trelliser/shared';
import { db } from '../db/index.js';
import { bedPlants, plantGrowthMeasurements } from '../db/schema.js';

export function resolveMeasurementPlantNames<
  T extends { bedPlantId: string | null; plantName: string },
>(plants: Array<{ id: string; name: string }>, measurements: T[]): T[] {
  const plantNameById = new Map(plants.map((p) => [p.id, p.name]));
  return measurements.map((m) => ({
    ...m,
    plantName: (m.bedPlantId && plantNameById.get(m.bedPlantId)) || m.plantName,
  }));
}

export async function updateBedPlant(
  bedId: string,
  plantId: string,
  updates: UpdateBedPlantInput,
): Promise<typeof bedPlants.$inferSelect | null> {
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(bedPlants)
      .set({ ...updates, updatedAt: new Date() })
      .where(and(eq(bedPlants.id, plantId), eq(bedPlants.bedId, bedId)))
      .returning();

    if (!updated) return null;

    // Read endpoints also resolve live names via bedPlantId; keeping plant_name in sync
    // ensures direct SQL queries and exports reflect the renamed plant atomically.
    if (updates.name !== undefined) {
      await tx
        .update(plantGrowthMeasurements)
        .set({ plantName: updated.name })
        .where(eq(plantGrowthMeasurements.bedPlantId, updated.id));
    }

    return updated;
  });
}
