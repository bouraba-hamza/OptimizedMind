const http = require("http");
const path = require("path");
const express = require("express");
const cors = require("cors");
const fs = require("fs/promises");

const config = require("./config");
const BlobService = require("./services/blobService");
const DigitalTwinService = require("./services/digitalTwinService");
const AIAgentService = require("./services/aiAgentService");
const { parseGLP } = require("./services/glpParser");
const SimulationEngine = require("./sim/simulationEngine");
const WebsocketHub = require("./services/websocketHub");
const buildUploadRoutes = require("./routes/uploadRoutes");

async function bootstrap() {
  await fs.mkdir(config.paths.uploads, { recursive: true });
  await fs.mkdir(config.paths.processed, { recursive: true });

  const app = express();
  const server = http.createServer(app);

  app.use(cors({ origin: "*" }));
  app.use(express.json());

  // Serve the futuristic single-page frontend
  app.use(express.static(path.resolve(__dirname, "..", "public")));

  // Serve uploaded files (GLB models etc.) at /uploads/*
  app.use("/uploads", express.static(config.paths.uploads));

  const hub = new WebsocketHub(server);
  const blobService = new BlobService(config.paths.uploads);
  const twinService = new DigitalTwinService();
  const aiService = new AIAgentService();
  const simulation = new SimulationEngine({ twinService, aiService, hub });

  app.get("/health", (_, res) => {
    res.json({ status: "ok", running: simulation.isRunning() });
  });

  app.use(
    "/api",
    buildUploadRoutes({
      uploadPath: config.paths.uploads,
      blobService,
      parseGLP,
      twinService,
      aiService,
      simulation,
      hub
    })
  );

  server.listen(config.port, () => {
    console.log(`Backend listening on http://localhost:${config.port}`);
  });
}

bootstrap().catch((error) => {
  console.error("Failed to start backend:", error);
  process.exit(1);
});
