import { QueryClient } from '@tanstack/react-query';
import type {
  ApiKeyItem,
  AuthStateResponse,
  BedPlantItem,
  CareLogRecord,
  HarvestRecord,
  LocationItem,
  LocationMember,
  LocationSummary,
  PhotoGrowthAnalysis,
  PhotoRecord,
  PlantBedItem,
  PlantGrowthMeasurement,
  TreeItem,
  VisionSettings,
  WeatherDay,
} from './types';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: 1,
    },
  },
});

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(init?.headers ? (init.headers as Record<string, string>) : undefined),
    },
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) msg = body.error;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(res.status, msg);
  }

  return (await res.json()) as T;
}

export function photoUrl(photoId: string, variant: 'thumb' | 'full' = 'thumb'): string {
  return `/api/v1/photos/${photoId}/file?variant=${variant}`;
}

export const api = {
  // Auth
  getMe: () => request<AuthStateResponse>('/api/auth/me'),
  updateMe: (data: { displayName?: string; unitSystem?: 'metric' | 'imperial' }) =>
    request<{ user: AuthStateResponse['user'] }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Locations
  listLocations: () => request<{ locations: LocationItem[] }>('/api/v1/locations'),
  createLocation: (data: Record<string, unknown>) =>
    request<{ location: LocationItem }>('/api/v1/locations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getLocation: (locationId: string) =>
    request<{ location: LocationItem; members: LocationMember[] }>(
      `/api/v1/locations/${locationId}`,
    ),
  updateLocation: (locationId: string, data: Record<string, unknown>) =>
    request<{ location: LocationItem }>(`/api/v1/locations/${locationId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteLocation: (locationId: string) =>
    request<{ ok: boolean }>(`/api/v1/locations/${locationId}`, { method: 'DELETE' }),
  addLocationMember: (locationId: string, data: { email: string; role: string }) =>
    request<{ member: LocationMember }>(`/api/v1/locations/${locationId}/members`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  removeLocationMember: (locationId: string, userId: string) =>
    request<{ ok: boolean }>(`/api/v1/locations/${locationId}/members/${userId}`, {
      method: 'DELETE',
    }),
  getLocationSummary: (locationId: string) =>
    request<LocationSummary>(`/api/v1/locations/${locationId}/summary`),

  // Weather
  getWeather: (locationId: string, from: string, to: string) =>
    request<{
      locationId: string;
      from: string;
      to: string;
      summary: {
        daysCount: number;
        totalRainfallMm: number;
        totalSunshineHours: number;
        totalEt0Mm: number;
        avgTempC: number | null;
      };
      days: WeatherDay[];
    }>(`/api/v1/locations/${locationId}/weather?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  syncWeather: (locationId: string, body?: { startDate?: string; endDate?: string; forceOverwrite?: boolean }) =>
    request<{ ok: boolean; fetched: number; upserted: number; skippedOverrides: number }>(
      `/api/v1/locations/${locationId}/weather/sync`,
      { method: 'POST', body: JSON.stringify(body ?? {}) },
    ),
  pushWeatherDay: (locationId: string, data: Record<string, unknown>) =>
    request<{ ok: boolean; upserted: number }>(`/api/v1/locations/${locationId}/weather`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Trees
  listTrees: (locationId: string) =>
    request<{ trees: TreeItem[] }>(`/api/v1/locations/${locationId}/trees`),
  createTree: (locationId: string, data: Record<string, unknown>) =>
    request<{ tree: TreeItem }>(`/api/v1/locations/${locationId}/trees`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getTree: (treeId: string) =>
    request<{
      tree: TreeItem;
      stats: {
        totalWeightGrams: number;
        totalQuantity: number;
        harvestCount: number;
        careCount: number;
        photoCount: number;
      };
      harvests: HarvestRecord[];
      careLogs: CareLogRecord[];
      photos: PhotoRecord[];
    }>(`/api/v1/trees/${treeId}`),
  updateTree: (treeId: string, data: Record<string, unknown>) =>
    request<{ tree: TreeItem }>(`/api/v1/trees/${treeId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteTree: (treeId: string) =>
    request<{ ok: boolean }>(`/api/v1/trees/${treeId}`, { method: 'DELETE' }),
  logTreeHarvest: (treeId: string, data: Record<string, unknown>) =>
    request<{ harvest: HarvestRecord }>(`/api/v1/trees/${treeId}/harvests`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  logTreeCare: (treeId: string, data: Record<string, unknown>) =>
    request<{ careLog: CareLogRecord }>(`/api/v1/trees/${treeId}/care`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Plant Beds
  listBeds: (locationId: string) =>
    request<{ beds: PlantBedItem[] }>(`/api/v1/locations/${locationId}/beds`),
  createBed: (locationId: string, data: Record<string, unknown>) =>
    request<{ bed: PlantBedItem }>(`/api/v1/locations/${locationId}/beds`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getBed: (bedId: string) =>
    request<{
      bed: PlantBedItem;
      plants: BedPlantItem[];
      harvests: HarvestRecord[];
      careLogs: CareLogRecord[];
      photos: PhotoRecord[];
      analyses: PhotoGrowthAnalysis[];
      measurements: PlantGrowthMeasurement[];
    }>(`/api/v1/beds/${bedId}`),
  updateBed: (bedId: string, data: Record<string, unknown>) =>
    request<{ bed: PlantBedItem }>(`/api/v1/beds/${bedId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteBed: (bedId: string) =>
    request<{ ok: boolean }>(`/api/v1/beds/${bedId}`, { method: 'DELETE' }),
  addBedPlant: (bedId: string, data: Record<string, unknown>) =>
    request<{ plant: BedPlantItem }>(`/api/v1/beds/${bedId}/plants`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateBedPlant: (bedId: string, plantId: string, data: Record<string, unknown>) =>
    request<{ plant: BedPlantItem }>(`/api/v1/beds/${bedId}/plants/${plantId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteBedPlant: (bedId: string, plantId: string) =>
    request<{ ok: boolean }>(`/api/v1/beds/${bedId}/plants/${plantId}`, { method: 'DELETE' }),
  logBedHarvest: (bedId: string, data: Record<string, unknown>) =>
    request<{ harvest: HarvestRecord }>(`/api/v1/beds/${bedId}/harvests`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  logBedCare: (bedId: string, data: Record<string, unknown>) =>
    request<{ careLog: CareLogRecord }>(`/api/v1/beds/${bedId}/care`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  analyzeBedPhoto: (bedId: string, photoId: string) =>
    request<{
      analysis: PhotoGrowthAnalysis;
      measurements: PlantGrowthMeasurement[];
    }>(`/api/v1/beds/${bedId}/photos/${photoId}/analyze`, { method: 'POST' }),
  addManualGrowthMeasurement: (bedId: string, data: Record<string, unknown>) =>
    request<{ measurement: PlantGrowthMeasurement }>(
      `/api/v1/beds/${bedId}/growth-measurements`,
      { method: 'POST', body: JSON.stringify(data) },
    ),

  // Records & Photos
  listLocationHarvests: (locationId: string) =>
    request<{ harvests: HarvestRecord[] }>(`/api/v1/locations/${locationId}/harvests`),
  deleteHarvest: (harvestId: string) =>
    request<{ ok: boolean }>(`/api/v1/harvests/${harvestId}`, { method: 'DELETE' }),
  listLocationCare: (locationId: string) =>
    request<{ careLogs: CareLogRecord[] }>(`/api/v1/locations/${locationId}/care`),
  deleteCareLog: (careId: string) =>
    request<{ ok: boolean }>(`/api/v1/care/${careId}`, { method: 'DELETE' }),
  uploadPhoto: (formData: FormData) =>
    request<{ photo: PhotoRecord }>('/api/v1/photos', {
      method: 'POST',
      body: formData,
    }),
  deletePhoto: (photoId: string) =>
    request<{ ok: boolean }>(`/api/v1/photos/${photoId}`, { method: 'DELETE' }),

  // Settings & API Keys
  listApiKeys: () => request<{ apiKeys: ApiKeyItem[] }>('/api/v1/api-keys'),
  createApiKey: (data: { name: string; scopes: string[]; locationIds?: string[] | null }) =>
    request<{ apiKey: ApiKeyItem; token: string }>('/api/v1/api-keys', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  revokeApiKey: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/api-keys/${id}`, { method: 'DELETE' }),
  getVisionSettings: () => request<VisionSettings>('/api/v1/settings/vision'),
  updateVisionSettings: (data: { baseUrl: string; model: string; apiKey?: string }) =>
    request<VisionSettings & { ok: boolean }>('/api/v1/settings/vision', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  testVisionSettings: () =>
    request<{ ok: boolean; model: string; baseUrl: string; message: string }>(
      '/api/v1/settings/vision/test',
      { method: 'POST' },
    ),
};
