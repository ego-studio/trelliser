import type {
  BedType,
  CameraAngle,
  CareType,
  MemberRole,
  PlantStatus,
  PlantType,
  PruneType,
  SunExposure,
  TreeStatus,
  TreeType,
  UnitSystem,
  WeatherSource,
} from '@trelliser/shared';

export interface UserProfile {
  id: string;
  oidcSub: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  unitSystem: UnitSystem;
}

export interface AuthStateResponse {
  authenticated: boolean;
  user: UserProfile | null;
  oidc: {
    issuerUrl: string;
    mcpEndpoint: string;
    protectedResourceMetadata: string;
  };
}

export interface LocationItem {
  id: string;
  name: string;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  timezone: string;
  elevationM: number | null;
  hardinessZone: string | null;
  weatherAutoSync: boolean;
  role: MemberRole;
  stats?: {
    treeCount: number;
    bedCount: number;
    seasonHarvestWeightGrams: number;
    seasonHarvestQuantity: number;
    seasonHarvestEntries: number;
  };
}

export interface LocationMember {
  userId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: MemberRole;
}

export interface WeatherDay {
  id: string;
  locationId: string;
  date: string;
  tempMinC: number | null;
  tempMaxC: number | null;
  tempMeanC: number | null;
  rainfallMm: number | null;
  sunshineHours: number | null;
  solarRadiationMj: number | null;
  humidityMeanPct: number | null;
  windMaxKmh: number | null;
  et0Mm: number | null;
  weatherCode: number | null;
  source: WeatherSource;
  notes: string | null;
}

export interface TreeItem {
  id: string;
  locationId: string;
  name: string;
  species: string | null;
  variety: string | null;
  treeType: TreeType;
  rootstock: string | null;
  plantedDate: string | null;
  nurserySource: string | null;
  status: TreeStatus;
  locationNotes: string | null;
  notes: string | null;
  coverPhotoId: string | null;
  stats?: {
    totalWeightGrams: number;
    totalQuantity: number;
    harvestCount: number;
    lastHarvestedAt: string | null;
    photoCount: number;
    lastCare: Record<string, string>;
  };
}

export interface BedPlantItem {
  id: string;
  bedId: string;
  name: string;
  plantType: PlantType;
  variety: string | null;
  count: number;
  plantedDate: string | null;
  expectedHarvestDate: string | null;
  status: PlantStatus;
  posXCm: number | null;
  posYCm: number | null;
  footprintCm: number | null;
  notes: string | null;
}

export interface PlantBedItem {
  id: string;
  locationId: string;
  name: string;
  bedType: BedType;
  lengthCm: number;
  widthCm: number;
  heightCm: number | null;
  soilType: string | null;
  sunExposure: SunExposure;
  notes: string | null;
  coverPhotoId: string | null;
  plants?: BedPlantItem[];
  stats?: {
    plantEntries: number;
    totalPlantCount: number;
    totalWeightGrams: number;
    totalQuantity: number;
    photoCount: number;
    latestCanopyCoveragePct: number | null;
    latestCalibrationConfidence: string | null;
    latestAnalysisAt: string | null;
  };
}

export interface HarvestRecord {
  id: string;
  locationId: string;
  treeId: string | null;
  bedId: string | null;
  bedPlantId: string | null;
  harvestedAt: string;
  quantity: number | null;
  quantityUnit: string;
  weightGrams: number | null;
  qualityRating: number | null;
  notes: string | null;
  photoId: string | null;
  treeName?: string | null;
  bedName?: string | null;
  plantName?: string | null;
}

export interface CareLogRecord {
  id: string;
  locationId: string;
  treeId: string | null;
  bedId: string | null;
  bedPlantId: string | null;
  careType: CareType;
  performedAt: string;
  volumeLiters: number | null;
  durationMinutes: number | null;
  method: string | null;
  productName: string | null;
  npkRatio: string | null;
  amountGrams: number | null;
  pruneType: PruneType | null;
  canopyRemovedPct: number | null;
  notes: string | null;
  photoId: string | null;
  treeName?: string | null;
  bedName?: string | null;
  plantName?: string | null;
}

export interface PhotoRecord {
  id: string;
  locationId: string;
  treeId: string | null;
  bedId: string | null;
  bedPlantId: string | null;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  cameraAngle: CameraAngle;
  takenAt: string;
  caption: string | null;
}

export interface PhotoGrowthAnalysis {
  id: string;
  photoId: string;
  previousPhotoId: string | null;
  bedId: string;
  modelName: string;
  status: string;
  calibrationConfidence: string | null;
  calibrationNotes: string | null;
  overallCanopyCoveragePct: number | null;
  summaryNotes: string | null;
  recommendedActions: string[];
  errorMessage: string | null;
  createdAt: string;
}

export interface PlantGrowthMeasurement {
  id: string;
  analysisId: string | null;
  bedId: string;
  bedPlantId: string | null;
  plantName: string;
  photoId: string | null;
  measuredAt: string;
  estimatedHeightCm: number | null;
  estimatedSpreadCm: number | null;
  canopyAreaCm2: number | null;
  healthScore: number | null;
  growthStage: string | null;
  observations: string | null;
  source: 'llm' | 'manual';
}

export interface LocationSummary {
  location: LocationItem;
  counts: {
    trees: number;
    activeTrees: number;
    beds: number;
    bedPlantEntries: number;
    individualPlants: number;
  };
  weather: {
    latestDay: WeatherDay | null;
    rain7dMm: number;
    sun7dHours: number;
    et07dMm: number;
    rain30dMm: number;
    sun30dHours: number;
    avgTemp30dC: number | null;
    recentDays: WeatherDay[];
  };
  seasonHarvest: {
    year: number;
    weightGrams: number;
    quantity: number;
    entries: number;
  };
  recentCare: CareLogRecord[];
  recentHarvests: HarvestRecord[];
}

export interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  locationIds: string[] | null;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface VisionSettings {
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  source: 'database' | 'env';
}
