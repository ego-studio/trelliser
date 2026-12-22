# Trelliser

Self-hosted garden, fruit tree, and vegetable plant bed tracking app built with **TypeScript**, **Vite+ (`vp`)**, **React 19**, **Hono**, **Drizzle ORM**, **PostgreSQL**, and **S3/MinIO** photo storage.

## Key Capabilities

- **Multiple Locations & Multi-User Sharing:** Organize gardens, orchards, or allotments with OIDC authentication and per-location roles (`owner`, `editor`, `viewer`).
- **Historical & Daily Weather:** Automatic Open-Meteo historical backfill and daily sync (rainfall, min/max/mean temperature, sunshine hours, solar radiation, ET0) plus REST API push for local weather stations / Home Assistant (preserving local station readings over Open-Meteo).
- **Fruit Trees:** Track species, variety, rootstock, harvests (quantity + weight), watering, fertilising, trimming/pruning logs, and chronological periodical photos.
- **Plant Beds & Vision AI Growth Tracking:** Map individual plants on a scaled 2D `length × width` bed blueprint, log harvests/watering/fertilising, store periodical photos in S3/MinIO, and estimate per-plant height, spread, health, and canopy coverage using any **OpenAI-compatible Vision LLM** calibrated against physical bed dimensions.
- **REST API & OIDC-Secured MCP:**
  - Scoped API keys (`X-API-Key` / `Bearer trl_...`) + OpenAPI 3.1 docs (`/api/docs`, `/api/v1/openapi.json`) for **Home Assistant** and **n8n**.
  - Streamable HTTP **MCP** server (`/mcp`) with RFC 9728 OAuth Protected Resource Metadata (`/.well-known/oauth-protected-resource`) authenticated via OIDC Bearer JWTs.

## Local Development

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL, MinIO (S3), and the local mock OIDC server:
   ```bash
   pnpm docker:dev:up
   ```
3. Install dependencies and start API + Web dev servers:
   ```bash
   pnpm install
   pnpm dev:api
   pnpm dev:web
   ```
4. Open http://localhost:5173 (proxies `/api`, `/mcp`, and `/.well-known` to `:3000`). Sign in via the local mock OIDC server on `:8080`.

## Self-Hosted Docker Deployment

Configure `.env` with your `APP_SECRET`, `PUBLIC_URL`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, and optional `OPENAI_*` settings, then launch:

```bash
docker compose up -d --build
```

Multi-architecture container images (`linux/amd64`, `linux/arm64`) are published automatically via `.github/workflows/docker-publish.yml` to GitHub Container Registry (`ghcr.io`).
