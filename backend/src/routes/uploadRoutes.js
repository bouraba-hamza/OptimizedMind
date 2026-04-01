const express = require("express");
const multer = require("multer");
const path = require("path");

function buildUploadRoutes({ uploadPath, blobService, parseGLP, twinService, aiService, simulation, hub }) {
  const router = express.Router();

  const storage = multer.diskStorage({
    destination: (_, __, cb) => cb(null, uploadPath),
    filename: (_, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
  });

  const upload = multer({
    storage,
    fileFilter: (_, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (ext !== ".glp" && ext !== ".json") {
        // multer 2.x: pass false to reject; handle 400 in route
        return cb(null, false);
      }
      cb(null, true);
    }
  });

  router.post("/glp/upload", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const fs = require("fs/promises");
      const raw = await fs.readFile(req.file.path, "utf-8");
      const glp = parseGLP(raw);

      const blobMeta = await blobService.uploadToAzurePlaceholder(req.file);
      const models = await twinService.createModelsFromGLP(glp);
      const twins = await twinService.instantiateTwins(glp);
      const insights = aiService.analyze(twins);

      hub.broadcast({
        type: "glp_loaded",
        glp,
        twins,
        insights
      });

      simulation.start(2000);

      return res.json({
        message: "GLP uploaded and simulation started",
        file: blobMeta,
        models,
        twins,
        insights
      });
    } catch (error) {
      return res.status(400).json({ error: error.message || "Upload failed" });
    }
  });

  // ── GLB 3D Model Upload ──────────────────────────────────────────────
  const glbStorage = multer.diskStorage({
    destination: (_, __, cb) => cb(null, uploadPath),
    filename: (_, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
  });
  const glbUpload = multer({
    storage: glbStorage,
    limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
    fileFilter: (_, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (ext !== ".glb" && ext !== ".gltf") return cb(null, false);
      cb(null, true);
    }
  });

  router.post("/model/upload", glbUpload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No GLB/GLTF file uploaded. Only .glb and .gltf are accepted." });
      }
      const blobMeta = await blobService.uploadToAzurePlaceholder(req.file);
      return res.json({
        message: "3D model uploaded successfully",
        file: blobMeta,
        modelUrl: `/uploads/${req.file.filename}`
      });
    } catch (err) {
      return res.status(500).json({ error: err.message || "Model upload failed" });
    }
  });

  router.get("/twins", (_, res) => {
    return res.json({ twins: twinService.getTwins() });
  });

  // Live query straight from Azure Digital Twins (bypasses local cache)
  router.get("/twins/live", async (_, res) => {
    try {
      const result = await twinService.fetchFromADT();
      return res.json(result);
    } catch (err) {
      return res.status(500).json({ twins: [], adtStatus: "error", error: err.message });
    }
  });

  router.get("/insights", (_, res) => {
    const insights = aiService.analyze(twinService.getTwins());
    return res.json({ insights });
  });

  router.post("/simulation/start", (_, res) => {
    simulation.start(2000);
    return res.json({ running: simulation.isRunning() });
  });

  router.post("/simulation/stop", (_, res) => {
    simulation.stop();
    return res.json({ running: simulation.isRunning() });
  });

  return router;
}

module.exports = buildUploadRoutes;
