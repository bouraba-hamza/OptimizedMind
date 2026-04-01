# Backend (Node.js + Express)

## Run

1. Install Node.js 20+.
2. Copy `.env.example` to `.env` and fill placeholders.
3. Install dependencies:
   - `npm install`
4. Start API:
   - `npm run dev`

The server exposes:
- `POST /api/glp/upload`
- `GET /api/twins`
- `GET /api/insights`
- `POST /api/simulation/start`
- `POST /api/simulation/stop`
- `GET /health`

WebSocket endpoint:
- `ws://localhost:4000/ws`
