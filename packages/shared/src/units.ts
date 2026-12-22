export type UnitSystem = 'metric' | 'imperial';

export function formatWeight(grams: number | null | undefined, system: UnitSystem = 'metric'): string {
  if (grams == null || Number.isNaN(grams)) return '—';
  if (system === 'imperial') {
    const ounces = grams / 28.349523125;
    if (ounces >= 15.999) {
      return `${(ounces / 16).toFixed(2)} lb`;
    }
    return `${ounces.toFixed(1)} oz`;
  }
  if (grams >= 1000) {
    return `${(grams / 1000).toFixed(2)} kg`;
  }
  return `${Math.round(grams)} g`;
}

export function formatLengthCm(cm: number | null | undefined, system: UnitSystem = 'metric'): string {
  if (cm == null || Number.isNaN(cm)) return '—';
  if (system === 'imperial') {
    const inches = cm / 2.54;
    if (inches >= 36) {
      return `${(inches / 12).toFixed(1)} ft`;
    }
    return `${inches.toFixed(1)} in`;
  }
  if (cm >= 100) {
    return `${(cm / 100).toFixed(2)} m`;
  }
  return `${Math.round(cm)} cm`;
}

export function formatDimensionsCm(
  lengthCm: number,
  widthCm: number,
  system: UnitSystem = 'metric',
): string {
  if (system === 'imperial') {
    const lIn = lengthCm / 2.54;
    const wIn = widthCm / 2.54;
    if (lIn >= 24 && wIn >= 24) {
      return `${(lIn / 12).toFixed(1)} × ${(wIn / 12).toFixed(1)} ft`;
    }
    return `${Math.round(lIn)} × ${Math.round(wIn)} in`;
  }
  return `${Math.round(lengthCm)} × ${Math.round(widthCm)} cm`;
}

export function formatTempC(celsius: number | null | undefined, system: UnitSystem = 'metric'): string {
  if (celsius == null || Number.isNaN(celsius)) return '—';
  if (system === 'imperial') {
    return `${((celsius * 9) / 5 + 32).toFixed(1)}°F`;
  }
  return `${celsius.toFixed(1)}°C`;
}

export function formatRainfallMm(mm: number | null | undefined, system: UnitSystem = 'metric'): string {
  if (mm == null || Number.isNaN(mm)) return '—';
  if (system === 'imperial') {
    return `${(mm / 25.4).toFixed(2)} in`;
  }
  return `${mm.toFixed(1)} mm`;
}

export function formatVolumeLiters(
  liters: number | null | undefined,
  system: UnitSystem = 'metric',
): string {
  if (liters == null || Number.isNaN(liters)) return '—';
  if (system === 'imperial') {
    return `${(liters * 0.264172).toFixed(1)} gal`;
  }
  return `${liters.toFixed(1)} L`;
}
