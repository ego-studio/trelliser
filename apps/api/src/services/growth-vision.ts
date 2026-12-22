import OpenAI from 'openai';
import { and, desc, eq, lt } from 'drizzle-orm';
import { llmBedGrowthOutputSchema, type LlmBedGrowthOutput } from '@trelliser/shared';
import { config } from '../config.js';
import { db } from '../db/index.js';
import {
  appSettings,
  bedPlants,
  photoGrowthAnalyses,
  photos,
  plantBeds,
  plantGrowthMeasurements,
} from '../db/schema.js';
import { decryptSecret, encryptSecret } from '../lib/crypto.js';
import { getPhotoObjectBuffer } from './storage.js';

const VISION_SETTINGS_KEY = 'vision_llm_config';

export interface VisionRuntimeConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
  source: 'database' | 'env';
}

export async function getVisionConfig(): Promise<VisionRuntimeConfig> {
  const row = await db.query.appSettings.findFirst({
    where: eq(appSettings.key, VISION_SETTINGS_KEY),
  });

  if (row && typeof row.valueJson === 'object' && row.valueJson !== null) {
    const stored = row.valueJson as {
      baseUrl?: string;
      model?: string;
      encryptedApiKey?: string;
    };
    const decrypted = stored.encryptedApiKey ? decryptSecret(stored.encryptedApiKey) : '';
    return {
      baseUrl: stored.baseUrl || config.vision.baseUrl,
      model: stored.model || config.vision.model,
      apiKey: decrypted || config.vision.apiKey,
      source: 'database',
    };
  }

  return {
    baseUrl: config.vision.baseUrl,
    model: config.vision.model,
    apiKey: config.vision.apiKey,
    source: 'env',
  };
}

export async function saveVisionConfig(input: {
  baseUrl: string;
  model: string;
  apiKey?: string;
}): Promise<void> {
  const current = await getVisionConfig();
  const effectiveKey =
    input.apiKey !== undefined && input.apiKey.trim() !== '' ? input.apiKey.trim() : current.apiKey;

  const valueJson = {
    baseUrl: input.baseUrl.replace(/\/+$/, ''),
    model: input.model.trim(),
    encryptedApiKey: effectiveKey ? encryptSecret(effectiveKey) : '',
  };

  await db
    .insert(appSettings)
    .values({
      key: VISION_SETTINGS_KEY,
      valueJson,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        valueJson,
        updatedAt: new Date(),
      },
    });
}

export function buildGrowthCalibrationPrompt(params: {
  bed: {
    name: string;
    bedType: string;
    lengthCm: number;
    widthCm: number;
    heightCm: number | null;
  };
  plants: Array<{
    id: string;
    name: string;
    variety: string | null;
    plantType: string;
    count: number;
    plantedDate: string | null;
    status: string;
    posXCm: number | null;
    posYCm: number | null;
  }>;
  currentPhotoTakenAt: string;
  cameraAngle: string;
  previousPhotoTakenAt?: string | null;
}): string {
  const plantLines =
    params.plants.length > 0
      ? params.plants
          .map(
            (p) =>
              `- id="${p.id}" | ${p.name}${p.variety ? ` (${p.variety})` : ''} | type=${p.plantType} | count=${p.count} | status=${p.status} | planted=${p.plantedDate ?? 'unknown'} | bed_pos=(${p.posXCm ?? '?'}cm, ${p.posYCm ?? '?'}cm)`,
          )
          .join('\n')
      : '- No individual plants pre-registered; identify visible plants with bedPlantId: null.';

  return [
    'You are an agronomic vision analyst estimating vegetable and herb plant growth from periodical garden bed photos.',
    '',
    'PHYSICAL CALIBRATION BASELINE (use visible bed edges/frame as your spatial ruler):',
    `- Bed name: ${params.bed.name} (${params.bed.bedType})`,
    `- Physical dimensions: ${params.bed.lengthCm} cm long × ${params.bed.widthCm} cm wide${params.bed.heightCm ? ` × ${params.bed.heightCm} cm tall` : ''}`,
    `- Bed surface area: ${Math.round(params.bed.lengthCm * params.bed.widthCm)} cm²`,
    `- Photo timestamp: ${params.currentPhotoTakenAt} | camera angle: ${params.cameraAngle}`,
    params.previousPhotoTakenAt
      ? `- A PREVIOUS comparison photo from ${params.previousPhotoTakenAt} is also attached first; the SECOND image is the CURRENT photo to measure.`
      : '- Only the CURRENT photo is provided.',
    '',
    'REGISTERED PLANTS ON THIS BED:',
    plantLines,
    '',
    'Return ONLY a valid JSON object matching this exact schema (no markdown fences):',
    JSON.stringify(
      {
        calibrationConfidence: 'high | medium | low',
        calibrationNotes: 'Explain how you used the bed dimensions to calibrate scale.',
        overallCanopyCoveragePct: 0,
        summaryNotes: 'Overall bed health, growth delta if previous photo present, crowding/stress.',
        recommendedActions: ['Actionable next step'],
        plants: [
          {
            bedPlantId: 'matching UUID from list above or null',
            plantName: 'Plant name',
            estimatedHeightCm: 35,
            estimatedSpreadCm: 28,
            canopyAreaCm2: 615,
            healthScore: 8,
            growthStage: 'seedling | vegetative | flowering | fruiting | mature | stressed',
            observations: 'Leaf color, vigor, growth change, pests or watering cues.',
          },
        ],
      },
      null,
      2,
    ),
  ].join('\n');
}

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('LLM response did not contain a JSON object');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

export async function analyzeBedPhotoGrowth(params: {
  bedId: string;
  photoId: string;
}): Promise<{
  analysis: typeof photoGrowthAnalyses.$inferSelect;
  measurements: Array<typeof plantGrowthMeasurements.$inferSelect>;
}> {
  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, params.bedId) });
  if (!bed) throw new Error('Plant bed not found');

  const photo = await db.query.photos.findFirst({
    where: and(eq(photos.id, params.photoId), eq(photos.bedId, params.bedId)),
  });
  if (!photo) throw new Error('Bed photo not found');

  const visionCfg = await getVisionConfig();
  if (!visionCfg.apiKey && visionCfg.baseUrl.includes('api.openai.com')) {
    throw new Error(
      'Vision LLM API key is not configured. Configure OPENAI_API_KEY or set an OpenAI-compatible endpoint in Settings.',
    );
  }

  const plants = await db.query.bedPlants.findMany({
    where: eq(bedPlants.bedId, params.bedId),
  });

  // Find immediately preceding bed photo for growth delta comparison
  const prevPhoto = await db.query.photos.findFirst({
    where: and(eq(photos.bedId, params.bedId), lt(photos.takenAt, photo.takenAt)),
    orderBy: [desc(photos.takenAt)],
  });

  const currentObj = await getPhotoObjectBuffer(photo.storageKey);
  const currentDataUrl = `data:${currentObj.contentType};base64,${currentObj.buffer.toString('base64')}`;

  const contentParts: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [
    {
      type: 'text',
      text: buildGrowthCalibrationPrompt({
        bed,
        plants,
        currentPhotoTakenAt: photo.takenAt.toISOString(),
        cameraAngle: photo.cameraAngle,
        previousPhotoTakenAt: prevPhoto?.takenAt.toISOString() ?? null,
      }),
    },
  ];

  if (prevPhoto) {
    try {
      const prevObj = await getPhotoObjectBuffer(prevPhoto.storageKey);
      contentParts.push({
        type: 'image_url',
        image_url: {
          url: `data:${prevObj.contentType};base64,${prevObj.buffer.toString('base64')}`,
          detail: 'low',
        },
      });
    } catch {
      // Proceed with current photo only if previous fetch fails
    }
  }

  contentParts.push({
    type: 'image_url',
    image_url: {
      url: currentDataUrl,
      detail: 'high',
    },
  });

  const openai = new OpenAI({
    baseURL: visionCfg.baseUrl,
    apiKey: visionCfg.apiKey || 'ollama',
  });

  try {
    const completion = await openai.chat.completions.create({
      model: visionCfg.model,
      temperature: 0.2,
      max_tokens: 1800,
      messages: [
        {
          role: 'user',
          content: contentParts,
        },
      ],
    });

    const rawText = completion.choices[0]?.message?.content ?? '';
    const parsedJson = extractJsonObject(rawText);
    const validated: LlmBedGrowthOutput = llmBedGrowthOutputSchema.parse(parsedJson);

    const [analysis] = await db
      .insert(photoGrowthAnalyses)
      .values({
        photoId: photo.id,
        previousPhotoId: prevPhoto?.id ?? null,
        bedId: bed.id,
        modelName: visionCfg.model,
        status: 'completed',
        calibrationConfidence: validated.calibrationConfidence,
        calibrationNotes: validated.calibrationNotes,
        overallCanopyCoveragePct: validated.overallCanopyCoveragePct,
        summaryNotes: validated.summaryNotes,
        recommendedActions: validated.recommendedActions,
        rawResponse: validated,
      })
      .returning();

    if (!analysis) throw new Error('Failed to store growth analysis');

    const plantById = new Map(plants.map((p) => [p.id, p]));
    const insertedMeasurements: Array<typeof plantGrowthMeasurements.$inferSelect> = [];

    for (const item of validated.plants) {
      const matchedPlant =
        (item.bedPlantId ? plantById.get(item.bedPlantId) : undefined) ??
        plants.find((p) => p.name.toLowerCase() === item.plantName.toLowerCase());

      const [m] = await db
        .insert(plantGrowthMeasurements)
        .values({
          analysisId: analysis.id,
          bedId: bed.id,
          bedPlantId: matchedPlant?.id ?? null,
          plantName: matchedPlant?.name ?? item.plantName,
          photoId: photo.id,
          measuredAt: photo.takenAt,
          estimatedHeightCm: item.estimatedHeightCm,
          estimatedSpreadCm: item.estimatedSpreadCm,
          canopyAreaCm2: item.canopyAreaCm2 ?? null,
          healthScore: item.healthScore,
          growthStage: item.growthStage,
          observations: item.observations,
          source: 'llm',
        })
        .returning();
      if (m) insertedMeasurements.push(m);
    }

    return { analysis, measurements: insertedMeasurements };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    await db.insert(photoGrowthAnalyses).values({
      photoId: photo.id,
      previousPhotoId: prevPhoto?.id ?? null,
      bedId: bed.id,
      modelName: visionCfg.model,
      status: 'failed',
      errorMessage,
    });
    throw err;
  }
}

export async function testVisionConnection(): Promise<{
  ok: boolean;
  model: string;
  baseUrl: string;
  message: string;
}> {
  const visionCfg = await getVisionConfig();
  const openai = new OpenAI({
    baseURL: visionCfg.baseUrl,
    apiKey: visionCfg.apiKey || 'ollama',
  });
  const res = await openai.chat.completions.create({
    model: visionCfg.model,
    max_tokens: 16,
    messages: [{ role: 'user', content: 'Reply with OK' }],
  });
  return {
    ok: true,
    model: visionCfg.model,
    baseUrl: visionCfg.baseUrl,
    message: res.choices[0]?.message?.content?.trim() || 'Connected',
  };
}
