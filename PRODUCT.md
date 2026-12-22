# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

TypeScript monorepo managed with Vite+ (`vp`), pnpm workspaces, React 19 + Tailwind CSS v4 frontend (`apps/web`), Hono + Drizzle ORM + PostgreSQL backend (`apps/api`), S3/MinIO-compatible object storage for photos, Open-Meteo + API-push weather ingestion, OpenAI-compatible vision LLM for bed growth estimation, OIDC authentication (web + Streamable HTTP MCP), scoped API keys for REST integrations, and multi-arch Docker deployment (`linux/amd64`, `linux/arm64`).

## Users

- **Primary users:** Self-hosted home gardeners, backyard orchardists, and household collaborators managing one or more garden locations.
- **Operating scenes:**
  - *In the garden (mobile web):* Standing beside a fruit tree or raised bed in daylight with soil on hands, needing 10-second logging for harvests (quantity and weight), watering, fertilising, trimming, and snapping periodical photos directly from the phone camera.
  - *At a desk (desktop web):* Planning plant bed layouts by physical dimensions, reviewing seasonal harvest yields, analyzing multi-month rainfall/temperature/sunshine trends, reviewing AI-estimated plant growth curves from bed photos, and managing Home Assistant / n8n / MCP integrations.

## Product Purpose

Trelliser is a self-hosted garden management application that unifies long-term records across multiple garden locations: fruit trees, vegetable/herb plant beds, harvests (quantity & weight), care logs (watering, fertilising, trimming), historical daily weather, and periodical photography with AI-assisted growth tracking. Success means every garden event is effortless to log in the moment, historical weather and care data turn into clear seasonal insight, and external automations (Home Assistant, n8n, AI agents via MCP) stay seamlessly connected.

## Positioning

Unlike generic note apps or cloud-locked gardening apps, Trelliser is fully self-hosted (Docker + Postgres + S3/MinIO + OIDC), natively combines spatial plant-bed dimensions with vision-LLM growth tracking from periodical photos, pairs orchard/bed logs with automatic + local-station daily weather history, and speaks first-class REST OpenAPI and OIDC-authenticated MCP.

## Operating Context

- Multi-user self-hosted deployment behind OIDC (e.g., Authentik, Pocket ID, Keycloak) with per-location sharing roles (`owner`, `editor`, `viewer`).
- Integrates directly with Home Assistant (REST sensors, watering automations, local weather station push), n8n workflows (OpenAPI / API keys), and AI agents (Streamable HTTP MCP with OAuth 2.1 / OIDC).
- Photos live in S3/MinIO-compatible storage and are captured periodically over months/seasons.
- Runs across both mobile browsers (outdoors, quick capture) and desktop browsers (dense planning, charts, photo comparison).

## Capabilities and Constraints

- **Locations:** Multiple locations with lat/lng, timezone, sharing roles, and daily historical weather (rainfall, min/max/mean temperature, sunshine hours, solar radiation, ET0) auto-synced from Open-Meteo plus local API push overrides.
- **Fruit Trees:** Tree species/variety/rootstock metadata, harvests (quantity & weight), watering, fertilising, trimming/pruning logs, and chronological periodical photos.
- **Plant Beds:** Physical bed dimensions (`length_cm × width_cm`), individual plant tracking (`bed_plants` with type, variety, count, stage, 2D bed position), harvests (quantity & weight), watering/fertilising logs, periodical photos, and OpenAI-compatible vision LLM growth analysis calibrated against bed dimensions.
- **Integrations:** Scoped API keys for `/api/v1/*` REST API + OpenAPI 3.1 docs; OIDC Bearer JWT + RFC 9728 discovery for `/mcp`.
- **Unit systems:** Supports metric (default: cm, g/kg, mm, °C, L) and imperial display preferences while storing canonical metric units.

## Evidence on Hand

Greenfield project. No existing production data, logos, or brand assets yet; seed/demo data used during development and verification must be clearly synthetic.

## Product Principles

1. **Garden-speed logging, desk-grade depth:** Every common action (harvest, water, fertilise, trim, snap photo) takes minimal taps on mobile without losing structured precision for desktop analytics.
2. **Evidence over guesswork:** Harvest weights, daily weather, care timestamps, and bed-calibrated photo measurements stay connected so trends are grounded in recorded facts.
3. **Self-hosted sovereignty:** Clean Docker deployment, standard OIDC, standard S3/MinIO, and pluggable OpenAI-compatible vision endpoints with zero vendor lock-in.
4. **Automation as a first-class citizen:** Everything manageable in the UI is cleanly accessible via REST API keys and OIDC-secured MCP tools.
