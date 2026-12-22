import { describe, expect, it } from 'vite-plus/test';
import {
  createBedPlantSchema,
  createBedSchema,
  updateBedPlantSchema,
  updateBedSchema,
  updateLocationSchema,
  updateTreeSchema,
} from './schemas.js';

describe('shared update schemas preserve omitted fields under Zod 4', () => {
  it('updateBedPlantSchema does not inject defaults for omitted fields', () => {
    const parsed = updateBedPlantSchema.parse({ name: 'Sungold' });
    expect(parsed).toEqual({ name: 'Sungold' });
    expect('count' in parsed).toBe(false);
    expect('status' in parsed).toBe(false);
    expect('plantType' in parsed).toBe(false);
  });

  it('createBedPlantSchema still applies defaults on creation', () => {
    const parsed = createBedPlantSchema.parse({ name: 'Sungold' });
    expect(parsed).toEqual({
      name: 'Sungold',
      plantType: 'vegetable',
      count: 1,
      status: 'growing',
    });
  });

  it('updateBedSchema, updateTreeSchema, and updateLocationSchema omit defaults on partial updates', () => {
    expect(updateBedSchema.parse({ name: 'South Raised Bed' })).toEqual({
      name: 'South Raised Bed',
    });
    expect(createBedSchema.parse({ name: 'South Raised Bed', lengthCm: 200, widthCm: 100 })).toMatchObject({
      bedType: 'raised',
      sunExposure: 'full_sun',
    });
    expect(updateTreeSchema.parse({ name: 'Meyer Lemon' })).toEqual({ name: 'Meyer Lemon' });
    expect(updateLocationSchema.parse({ name: 'Backyard' })).toEqual({ name: 'Backyard' });
  });
});
