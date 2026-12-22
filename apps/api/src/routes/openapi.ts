import { Hono } from 'hono';
import { config } from '../config.js';

export const openApiRoutes = new Hono();

export function buildOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Trelliser Garden & Orchard API',
      version: '0.1.0',
      description:
        'Self-hosted REST API for locations, daily weather history, fruit trees, plant beds, harvests, care logs, periodical photos, and Vision AI plant growth tracking. Designed for Home Assistant, n8n, and custom automations.',
    },
    servers: [{ url: config.publicUrl }],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'Scoped Trelliser API key (trl_...) generated in Settings.',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Trelliser API key (trl_...) or OIDC JWT Bearer token.',
        },
      },
    },
    security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
    paths: {
      '/api/v1/locations': {
        get: { summary: 'List accessible locations with summary stats' },
        post: { summary: 'Create a garden location (auto-syncs Open-Meteo when lat/lng set)' },
      },
      '/api/v1/locations/{locationId}/summary': {
        get: {
          summary: 'Location telemetry summary for Home Assistant & n8n sensors',
        },
      },
      '/api/v1/locations/{locationId}/weather': {
        get: { summary: 'Query historical daily weather (?from=YYYY-MM-DD&to=YYYY-MM-DD)' },
        post: {
          summary:
            'Push daily weather readings from Home Assistant / local weather station (single day or { days: [...] })',
        },
      },
      '/api/v1/locations/{locationId}/weather/sync': {
        post: { summary: 'Trigger Open-Meteo historical/daily weather backfill' },
      },
      '/api/v1/locations/{locationId}/trees': {
        get: { summary: 'List fruit trees with yield & last-care stats' },
        post: { summary: 'Add a fruit tree' },
      },
      '/api/v1/trees/{treeId}/harvests': {
        post: { summary: 'Log a tree harvest (quantity and weightGrams)' },
      },
      '/api/v1/trees/{treeId}/care': {
        post: { summary: 'Log tree watering, fertilising, or trimming' },
      },
      '/api/v1/locations/{locationId}/beds': {
        get: { summary: 'List plant beds with dimensions, plants, and latest AI canopy %' },
        post: { summary: 'Create a plant bed with physical dimensions' },
      },
      '/api/v1/beds/{bedId}': {
        get: { summary: 'Get a plant bed with plants, harvests, care logs, photos, and AI growth history' },
        patch: { summary: 'Update a plant bed (name, dimensions, type, sun exposure, soil, or notes)' },
        delete: { summary: 'Delete a plant bed and its associated records' },
      },
      '/api/v1/beds/{bedId}/plants': {
        post: { summary: 'Add an individual plant/planting onto a bed' },
      },
      '/api/v1/beds/{bedId}/plants/{plantId}': {
        patch: { summary: 'Update an individual plant/planting on a bed' },
        delete: { summary: 'Remove an individual plant/planting from a bed' },
      },
      '/api/v1/beds/{bedId}/harvests': {
        post: { summary: 'Log a bed/plant harvest (quantity and weightGrams)' },
      },
      '/api/v1/beds/{bedId}/care': {
        post: { summary: 'Log bed watering or fertilising' },
      },
      '/api/v1/beds/{bedId}/photos/{photoId}/analyze': {
        post: {
          summary:
            'Run OpenAI-compatible Vision LLM growth analysis using physical bed dimensions as calibration scale',
        },
      },
      '/api/v1/photos': {
        post: { summary: 'Upload a periodical photo (multipart form: file, treeId/bedId, cameraAngle)' },
      },
      '/mcp': {
        post: {
          summary: 'OIDC-authenticated Streamable HTTP MCP endpoint for AI agents',
        },
      },
    },
  };
}

openApiRoutes.get('/api/v1/openapi.json', (c) => c.json(buildOpenApiSpec()));

openApiRoutes.get('/api/docs', (c) => {
  const spec = buildOpenApiSpec();
  const rows = Object.entries(spec.paths)
    .flatMap(([path, methods]) =>
      Object.entries(methods).map(
        ([method, def]) =>
          `<tr><td><span class="m ${method}">${method.toUpperCase()}</span></td><td><code>${path}</code></td><td>${def.summary}</td></tr>`,
      ),
    )
    .join('');

  return c.html(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Trelliser API Reference</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 960px; margin: 40px auto; padding: 0 20px; background: #F6F7F4; color: #1C2B26; }
  h1 { margin-bottom: 6px; }
  p { color: #4A5E56; margin-bottom: 24px; }
  table { width: 100%; border-collapse: collapse; background: #FFF; border: 1px solid #D5DDD7; border-radius: 8px; overflow: hidden; }
  th, td { text-align: left; padding: 12px 14px; border-bottom: 1px solid #E7ECE8; font-size: 14px; }
  th { background: #1C2B26; color: #FFF; font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; }
  code { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 13px; }
  .m { display: inline-block; padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 11px; }
  .get { background: #EAF4EE; color: #1D6F42; }
  .post { background: #FBECE7; color: #C2522B; }
</style>
</head>
<body>
  <h1>Trelliser REST API &amp; MCP</h1>
  <p>OpenAPI 3.1 spec: <a href="/api/v1/openapi.json">/api/v1/openapi.json</a> · MCP OIDC Metadata: <a href="/.well-known/oauth-protected-resource">/.well-known/oauth-protected-resource</a></p>
  <table>
    <thead><tr><th>Method</th><th>Endpoint</th><th>Summary</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`);
});
