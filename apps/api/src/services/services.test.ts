import { describe, expect, it } from 'vite-plus/test';
import { createApp } from '../app.js';
import { decryptSecret, encryptSecret, sha256Hex } from '../lib/crypto.js';
import { buildGrowthCalibrationPrompt, extractJsonObject } from './growth-vision.js';
import { mapOpenMeteoPayload } from './weather.js';

describe('crypto helpers', () => {
  it('encrypts and decrypts secrets symmetrically', () => {
    const cipher = encryptSecret('sk-test-secret-1234');
    expect(cipher).not.toContain('sk-test-secret-1234');
    expect(decryptSecret(cipher)).toBe('sk-test-secret-1234');
  });

  it('produces deterministic sha256 hashes', () => {
    expect(sha256Hex('trl_sample')).toHaveLength(64);
    expect(sha256Hex('trl_sample')).toBe(sha256Hex('trl_sample'));
  });
});

describe('weather service mapping', () => {
  it('maps Open-Meteo daily arrays and converts sunshine seconds to hours', () => {
    const mapped = mapOpenMeteoPayload({
      daily: {
        time: ['2026-12-20', '2026-12-21'],
        temperature_2m_min: [12.0, 14.0],
        temperature_2m_max: [24.0, 28.0],
        temperature_2m_mean: [18.2, null],
        precipitation_sum: [5.4, 0.0],
        sunshine_duration: [32400, 39600],
        shortwave_radiation_sum: [21.5, 25.1],
        et0_fao_evapotranspiration: [4.2, 5.1],
        wind_speed_10m_max: [18.5, 14.0],
        weather_code: [61, 0],
      },
    });

    expect(mapped).toHaveLength(2);
    expect(mapped[0]?.sunshineHours).toBe(9);
    expect(mapped[0]?.rainfallMm).toBe(5.4);
    expect(mapped[1]?.tempMeanC).toBe(21); // derived from (14+28)/2
    expect(mapped[1]?.sunshineHours).toBe(11);
  });
});

describe('vision growth calibration helpers', () => {
  it('embeds physical bed dimensions and plants into calibration prompt', () => {
    const prompt = buildGrowthCalibrationPrompt({
      bed: {
        name: 'Raised Bed A',
        bedType: 'raised',
        lengthCm: 240,
        widthCm: 120,
        heightCm: 45,
      },
      plants: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Roma Tomato',
          variety: 'VF',
          plantType: 'vegetable',
          count: 6,
          plantedDate: '2026-10-15',
          status: 'fruiting',
          posXCm: 60,
          posYCm: 50,
        },
      ],
      currentPhotoTakenAt: '2026-12-20T09:00:00Z',
      cameraAngle: 'overhead',
      previousPhotoTakenAt: '2026-12-06T09:00:00Z',
    });

    expect(prompt).toContain('240 cm long × 120 cm wide');
    expect(prompt).toContain('Roma Tomato (VF)');
    expect(prompt).toContain('PREVIOUS comparison photo');
  });

  it('extracts JSON from markdown-fenced LLM output', () => {
    const parsed = extractJsonObject('Here is your result:\n```json\n{"overallCanopyCoveragePct":72}\n```');
    expect(parsed).toEqual({ overallCanopyCoveragePct: 72 });
  });
});

describe('HTTP surface, OpenAPI & MCP RFC 9728 discovery', () => {
  const app = createApp();

  it('serves /healthz and /api/v1/openapi.json', async () => {
    const health = await app.request('/healthz');
    expect(health.status).toBe(200);
    const hJson = (await health.json()) as { status: string };
    expect(hJson.status).toBe('ok');

    const spec = await app.request('/api/v1/openapi.json');
    expect(spec.status).toBe(200);
    const sJson = (await spec.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(sJson.openapi).toBe('3.1.0');
    expect(sJson.paths['/mcp']).toBeDefined();
  });

  it('exposes RFC 9728 OAuth Protected Resource Metadata and challenges unauthenticated /mcp', async () => {
    const metaRes = await app.request('/.well-known/oauth-protected-resource');
    expect(metaRes.status).toBe(200);
    const meta = (await metaRes.json()) as {
      resource: string;
      authorization_servers: string[];
    };
    expect(meta.resource).toContain('/mcp');
    expect(meta.authorization_servers.length).toBeGreaterThan(0);

    const mcpRes = await app.request('/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    });
    expect(mcpRes.status).toBe(401);
    expect(mcpRes.headers.get('WWW-Authenticate')).toContain('resource_metadata=');
  });
});
