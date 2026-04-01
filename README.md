# OptimizedMind — TwinForge Digital Twin MVP

> A Deloitte demonstration platform for Industrial IoT Digital Twins, built with Node.js, Three.js, and Azure Digital Twins.

---

## Overview

TwinForge is a zero-install, single-page application served directly by the Express backend. It connects to a live **Azure Digital Twins** instance and provides five integrated screens:

| Screen | Description |
|---|---|
| **Upload** | Drag-and-drop `.glp` (twin blueprint) or `.glb`/`.gltf` (3D model) files |
| **Dashboard** | Live stats and twin cards updated via WebSocket |
| **3D View** | Three.js immersive viewer with OrbitControls + GLB model loading |
| **AI Insights** | Severity-ranked alerts and anomaly feed per twin |
| **ADT Explorer** | Live graph of Azure Digital Twins with inline query panel |

---

## Folder structure

```
backend/          Express API, WebSocket engine, Azure integration
  src/
    index.js      Entry point (port from .env, default 3000)
    config.js     Path and env configuration
    routes/       uploadRoutes, twinRoutes, insightRoutes
    services/     digitalTwinService, blobService, insightService
  public/
    index.html    Full SPA frontend (zero-build)
  storage/
    uploads/      GLB/GLTF model files (git-ignored)
    twins.json    Persisted twin state (git-ignored)
frontend/         Angular + Ionic app (optional alternative UI)
shared/           Sample .glp files
docs/             Unity WebGL integration notes
```

---

## Quick start

### Prerequisites
- Node.js 20+

### Setup

```bash
cd backend
copy .env.example .env    # Windows
# cp .env.example .env    # macOS/Linux
```

Edit `.env` and fill in your Azure credentials (see below).

```bash
npm install
node src/index.js
```

Open **http://localhost:3000** in your browser.

---

## Environment variables

Create `backend/.env` from `backend/.env.example`:

```
PORT=3000

# Azure Digital Twins
AZURE_DIGITAL_TWINS_URL=https://<your-instance>.api.<region>.digitaltwins.azure.net
AZURE_ACCESS_TOKEN=<bearer-token-from-az-account-get-access-token>

# Azure Blob Storage
AZURE_STORAGE_ACCOUNT_URL=https://<account>.blob.core.windows.net/
AZURE_STORAGE_CONTAINER=<container-name>
AZURE_STORAGE_TOKEN=<bearer-token>

# Azure tenant (used for token refresh guidance)
AZURE_TENANT_ID=<tenant-id>
```

> **Never commit `.env`** — it is listed in `.gitignore`. Tokens expire; refresh with:
> ```bash
> az account get-access-token --resource https://digitaltwins.azure.net --query accessToken -o tsv
> ```

---

## API endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/twins` | List all digital twins |
| `GET` | `/api/twins/:id` | Get a single twin |
| `PATCH` | `/api/twins/:id` | Update twin properties |
| `GET` | `/api/insights` | Get AI insight alerts |
| `POST` | `/api/glp/upload` | Upload and parse a `.glp` file |
| `POST` | `/api/model/upload` | Upload a `.glb`/`.gltf` 3D model |
| `GET` | `/uploads/<file>` | Serve uploaded 3D model |
| `WS` | `ws://localhost:3000/ws` | Real-time twin state stream |

---

## Demo flow

1. Open **http://localhost:3000** → Upload screen
2. Drag in `shared/sample.glp` → twins are created in Azure Digital Twins and simulation starts
3. Switch to **Dashboard** — stats and twin cards update every 2 s via WebSocket
4. Switch to **3D View** — procedural Three.js scene; upload a `.glb` to replace it
5. Switch to **AI Insights** — severity-ranked alert cards
6. Switch to **ADT Explorer** — click nodes, run inline queries, or open the full Azure ADT Explorer

---

## Azure integration

Live connections are implemented in:

- `backend/src/services/digitalTwinService.js` — Azure Digital Twins SDK, disk-persisted cache
- `backend/src/services/blobService.js` — Azure Blob Storage SDK

Twins are persisted to `backend/storage/twins.json` on every write so state survives server restarts.
