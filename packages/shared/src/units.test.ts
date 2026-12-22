import { describe, expect, it } from 'vite-plus/test';
import {
  formatDimensionsCm,
  formatLengthCm,
  formatRainfallMm,
  formatTempC,
  formatVolumeLiters,
  formatWeight,
} from './units.js';
import { llmBedGrowthOutputSchema, weatherDayInputSchema } from './schemas.js';

describe('units', () => {
  it('formats metric and imperial weights', () => {
    expect(formatWeight(450, 'metric')).toBe('450 g');
    expect(formatWeight(14800, 'metric')).toBe('14.80 kg');
    expect(formatWeight(453.592, 'imperial')).toBe('1.00 lb');
    expect(formatWeight(100, 'imperial')).toBe('3.5 oz');
  });

  it('formats dimensions, temperature, rainfall, and volume', () => {
    expect(formatDimensionsCm(240, 120, 'metric')).toBe('240 × 120 cm');
    expect(formatDimensionsCm(240, 120, 'imperial')).toBe('7.9 × 3.9 ft');
    expect(formatLengthCm(64, 'metric')).toBe('64 cm');
    expect(formatTempC(25, 'imperial')).toBe('77.0°F');
    expect(formatRainfallMm(25.4, 'imperial')).toBe('1.00 in');
    expect(formatVolumeLiters(10, 'metric')).toBe('10.0 L');
  });
});

describe('schemas', () => {
  it('validates weather day input', () => {
    const parsed = weatherDayInputSchema.parse({
      date: '2026-12-20',
      tempMinC: 12.5,
      tempMaxC: 26.4,
      rainfallMm: 4.2,
      sunshineHours: 9.3,
    });
    expect(parsed.date).toBe('2026-12-20');
  });

  it('validates LLM growth analysis payload', () => {
    const parsed = llmBedGrowthOutputSchema.parse({
      calibrationConfidence: 'high',
      calibrationNotes: 'Timber bed edges clearly visible matching 240x120cm.',
      overallCanopyCoveragePct: 74,
      summaryNotes: 'Healthy vegetative vigor across tomatoes and basil.',
      recommendedActions: ['Prune lower tomato suckers'],
      plants: [
        {
          plantName: 'Roma Tomato',
          estimatedHeightCm: 64,
          estimatedSpreadCm: 48,
          healthScore: 9,
          growthStage: 'fruiting',
          observations: 'First green fruit clusters setting well.',
        },
      ],
    });
    expect(parsed.overallCanopyCoveragePct).toBe(74);
  });
});
