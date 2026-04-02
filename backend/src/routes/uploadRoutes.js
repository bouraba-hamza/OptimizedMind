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

  // ── ADT 3D Scenes: list blobs in adt-data container ─────────────────────────
  router.get("/model3d/list", async (req, res) => {
    const https = require("https");
    const storageToken = process.env.AZURE_STORAGE_TOKEN;
    const prefix = req.query.prefix || "";

    if (!storageToken) {
      return res.status(503).json({ error: "AZURE_STORAGE_TOKEN not configured" });
    }

    const listUrl = `https://stgdesadtwu.blob.core.windows.net/adt-data?restype=container&comp=list&prefix=${encodeURIComponent(prefix)}`;

    try {
      const data = await new Promise((resolve, reject) => {
        const url = new URL(listUrl);
        const opts = {
          hostname: url.hostname,
          path: url.pathname + url.search,
          headers: {
            Authorization: `Bearer ${storageToken}`,
            "x-ms-version": "2020-04-08"
          }
        };
        const request = https.get(opts, (resp) => {
          if (resp.statusCode === 403 || resp.statusCode === 401) {
            return reject(new Error(`Storage auth failed (${resp.statusCode}) — token expired`));
          }
          if (resp.statusCode !== 200) {
            return reject(new Error(`Blob list responded ${resp.statusCode}`));
          }
          let body = "";
          resp.on("data", (chunk) => { body += chunk; });
          resp.on("end", () => resolve(body));
        });
        request.on("error", reject);
        request.setTimeout(10000, () => { request.destroy(); reject(new Error("Timeout")); });
      });

      // Parse XML to extract blob names
      const names = [];
      const nameRegex = /<Name>([^<]+)<\/Name>/g;
      let match;
      while ((match = nameRegex.exec(data)) !== null) {
        names.push(match[1]);
      }
      return res.json({ blobs: names });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  // ── ADT 3D Scenes: fetch scene config from Blob Storage ──────────────────
  router.get("/model3d/scene", async (req, res) => {
    const https = require("https");
    const storageToken = process.env.AZURE_STORAGE_TOKEN;
    const storageUrl   = "https://stgdesadtwu.blob.core.windows.net/adt-data/scenesConfiguration.json";

    if (!storageToken) {
      return res.status(503).json({ error: "AZURE_STORAGE_TOKEN not configured" });
    }

    try {
      const data = await new Promise((resolve, reject) => {
        const url = new URL(storageUrl);
        const opts = {
          hostname: url.hostname,
          path: url.pathname + url.search,
          headers: {
            Authorization: `Bearer ${storageToken}`,
            "x-ms-version": "2020-04-08"
          }
        };
        const request = https.get(opts, (resp) => {
          if (resp.statusCode === 403 || resp.statusCode === 401) {
            return reject(new Error(`Storage auth failed (${resp.statusCode})`));
          }
          if (resp.statusCode !== 200) {
            return reject(new Error(`Blob responded ${resp.statusCode}`));
          }
          let body = "";
          resp.on("data", (chunk) => { body += chunk; });
          resp.on("end", () => resolve(body));
        });
        request.on("error", reject);
        request.setTimeout(10000, () => { request.destroy(); reject(new Error("Timeout")); });
      });

      const config = JSON.parse(data);
      return res.json(config);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  // ── ADT 3D Scenes: proxy GLB / blob files using Storage token ────────────
  router.get("/model3d/blob", async (req, res) => {
    const https = require("https");
    const storageToken = process.env.AZURE_STORAGE_TOKEN;
    const blobPath = req.query.path; // e.g. "oil_riglow/model.glb"

    if (!storageToken) {
      return res.status(503).json({ error: "AZURE_STORAGE_TOKEN not configured" });
    }
    if (!blobPath) {
      return res.status(400).json({ error: "path query param required" });
    }

    // Validate path — only allow blobs within our known storage account
    const allowedPrefix = "stgdesadtwu.blob.core.windows.net";
    let blobUrl;
    try {
      // Accept either a full URL or a relative path within adt-data container
      if (blobPath.startsWith("http")) {
        const u = new URL(blobPath);
        if (!u.hostname.endsWith("blob.core.windows.net")) {
          return res.status(400).json({ error: "Invalid blob host" });
        }
        blobUrl = blobPath;
      } else {
        blobUrl = `https://stgdesadtwu.blob.core.windows.net/adt-data/${blobPath}`;
      }
    } catch {
      return res.status(400).json({ error: "Invalid path" });
    }

    try {
      const url = new URL(blobUrl);
      const opts = {
        hostname: url.hostname,
        path: url.pathname + url.search,
        headers: {
          Authorization: `Bearer ${storageToken}`,
          "x-ms-version": "2020-04-08"
        }
      };

      const upstream = https.get(opts, (upstream_res) => {
        if (upstream_res.statusCode === 403 || upstream_res.statusCode === 401) {
          return res.status(401).json({ error: "Storage auth failed — token may be expired" });
        }
        if (upstream_res.statusCode !== 200) {
          return res.status(upstream_res.statusCode).json({ error: `Blob responded ${upstream_res.statusCode}` });
        }

        const contentType = upstream_res.headers["content-type"] || "application/octet-stream";
        res.setHeader("Content-Type", contentType);
        res.setHeader("Access-Control-Allow-Origin", "*");
        if (upstream_res.headers["content-length"]) {
          res.setHeader("Content-Length", upstream_res.headers["content-length"]);
        }
        upstream_res.pipe(res);
      });

      upstream.on("error", (err) => {
        if (!res.headersSent) res.status(500).json({ error: err.message });
      });
      upstream.setTimeout(30000, () => {
        upstream.destroy();
        if (!res.headersSent) res.status(504).json({ error: "Upstream timeout" });
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  return router;
}

module.exports = buildUploadRoutes;
