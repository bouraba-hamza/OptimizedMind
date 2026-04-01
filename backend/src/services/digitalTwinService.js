const { DigitalTwinsClient } = require("@azure/digital-twins-core");
const fs   = require("fs");
const path = require("path");

const TWINS_FILE = path.resolve(__dirname, "..", "..", "storage", "twins.json");

// ── Static token credential ────────────────────────────────────────────────
// The token is obtained on any machine with az login:
//   az account get-access-token --resource https://digitaltwins.azure.net \
//     --query accessToken -o tsv
// Paste the result as AZURE_ACCESS_TOKEN in .env  (valid ~1 hour)
function makeTokenCredential(token) {
  return {
    getToken: async () => ({
      token,
      expiresOnTimestamp: Date.now() + 55 * 60 * 1000 // treat as ~55 min
    })
  };
}

function isAzureConfigured() {
  const t = process.env.AZURE_ACCESS_TOKEN;
  const u = process.env.AZURE_DIGITAL_TWINS_URL;
  return t && t !== "<paste-token-here>" && u && u !== "<your-digital-twins-url>";
}

class DigitalTwinService {
  constructor() {
    this.models = [];
    this.twins = new Map(); // always kept in memory for fast reads
    this._loadFromDisk();

    if (isAzureConfigured()) {
      this._adtClient = new DigitalTwinsClient(
        process.env.AZURE_DIGITAL_TWINS_URL,
        makeTokenCredential(process.env.AZURE_ACCESS_TOKEN)
      );
      console.log("[ADT] Using real Azure Digital Twins service");
    } else {
      this._adtClient = null;
      console.log("[ADT] No token configured — using in-memory mock");
    }
  }

  // ── DTDL model definition for a machine ───────────────────────────────────
  _buildModel(factorySlug) {
    const id = `dtmi:optimizedmind:${factorySlug}:machine;1`;
    return [
      {
        "@id": id,
        "@type": "Interface",
        "@context": "dtmi:dtdl:context;2",
        displayName: "Machine",
        contents: [
          { "@type": "Property", name: "type",        schema: "string" },
          { "@type": "Property", name: "factory",     schema: "string" },
          { "@type": "Property", name: "temperature",  schema: "double" },
          { "@type": "Property", name: "status",      schema: "string" },
          { "@type": "Property", name: "positionX",   schema: "double" },
          { "@type": "Property", name: "positionY",   schema: "double" },
          { "@type": "Property", name: "positionZ",   schema: "double" }
        ]
      }
    ];
  }

  _loadFromDisk() {
    try {
      if (fs.existsSync(TWINS_FILE)) {
        const raw = JSON.parse(fs.readFileSync(TWINS_FILE, "utf8"));
        for (const twin of raw) this.twins.set(twin.$dtId, twin);
        console.log(`[ADT] Loaded ${this.twins.size} twin(s) from disk cache`);
      }
    } catch (e) {
      console.warn("[ADT] Could not load twins from disk:", e.message);
    }
  }

  _saveToDisk() {
    try {
      const dir = path.dirname(TWINS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(TWINS_FILE, JSON.stringify(this.getTwins(), null, 2));
    } catch (e) {
      console.warn("[ADT] Could not save twins to disk:", e.message);
    }
  }

  async createModelsFromGLP(glp) {
    const slug = glp.factory.replace(/\s+/g, "").toLowerCase();
    const modelId = `dtmi:optimizedmind:${slug}:machine;1`;
    const modelDef = this._buildModel(slug);

    if (this._adtClient) {
      try {
        await this._adtClient.createModels(modelDef);
        console.log(`[ADT] Model created: ${modelId}`);
      } catch (err) {
        // Model already exists — not an error in a POC
        if (!err.message?.includes("ModelAlreadyExists")) {
          console.warn("[ADT] createModels warning:", err.message);
        }
      }
    }

    this.models = [{ id: modelId, type: "Interface", displayName: `${glp.factory} Machine Model` }];
    return this.models;
  }

  async instantiateTwins(glp) {
    const slug = glp.factory.replace(/\s+/g, "").toLowerCase();
    const modelId = `dtmi:optimizedmind:${slug}:machine;1`;

    for (const machine of glp.machines) {
      const twinBody = {
        $metadata: { $model: modelId },
        type:        machine.type,
        factory:     glp.factory,
        temperature: machine.temperature,
        status:      machine.status,
        positionX:   machine.position.x,
        positionY:   machine.position.y,
        positionZ:   machine.position.z
      };

      if (this._adtClient) {
        try {
          await this._adtClient.upsertDigitalTwin(machine.id, JSON.stringify(twinBody));
          console.log(`[ADT] Twin upserted: ${machine.id}`);
        } catch (err) {
          console.warn(`[ADT] upsertDigitalTwin(${machine.id}) warning:`, err.message);
        }
      }

      // Always keep local cache
      this.twins.set(machine.id, {
        $dtId: machine.id,
        factory: glp.factory,
        type: machine.type,
        position: machine.position,
        temperature: machine.temperature,
        status: machine.status,
        updatedAt: new Date().toISOString()
      });
    }

    this._saveToDisk();
    return this.getTwins();
  }

  async updateTwin(machineId, updates) {
    const current = this.twins.get(machineId);
    if (!current) return null;

    const next = { ...current, ...updates, updatedAt: new Date().toISOString() };
    this.twins.set(machineId, next);

    if (this._adtClient) {
      // Build a JSON Patch document for the changed fields
      const patch = Object.entries(updates).map(([key, value]) => ({
        op: "replace",
        path: `/${key}`,
        value
      }));

      try {
        await this._adtClient.updateDigitalTwin(machineId, patch);
      } catch (err) {
        console.warn(`[ADT] updateDigitalTwin(${machineId}) warning:`, err.message);
      }
    }

    this._saveToDisk();
    return next;
  }

  getTwins() {
    return Array.from(this.twins.values());
  }

  /**
   * Query Azure Digital Twins directly (bypasses local cache).
   * Returns { twins, adtStatus }
   *   adtStatus: "live" | "unauthorized" | "not_configured" | "error"
   */
  async fetchFromADT() {
    if (!this._adtClient) {
      return { twins: [], adtStatus: "not_configured" };
    }
    try {
      const results = [];
      const iter = this._adtClient.queryDigitalTwins("SELECT * FROM DIGITALTWINS");
      for await (const twin of iter) {
        results.push({
          $dtId:       twin.$dtId,
          factory:     twin.factory     || "—",
          type:        twin.type        || "—",
          temperature: twin.temperature ?? null,
          status:      twin.status      || "unknown",
          position: {
            x: twin.positionX ?? 0,
            y: twin.positionY ?? 0,
            z: twin.positionZ ?? 0
          },
          updatedAt: twin.$metadata?.$lastUpdateTime || new Date().toISOString()
        });
      }
      // Sync local cache with live ADT data
      this.twins.clear();
      for (const t of results) this.twins.set(t.$dtId, t);
      if (results.length > 0) this._saveToDisk();
      return { twins: results, adtStatus: "live" };
    } catch (err) {
      const isUnauth = err.statusCode === 401 || err.statusCode === 403 ||
                       /unauthorized|forbidden/i.test(err.message);
      return {
        twins:     [],
        adtStatus: isUnauth ? "unauthorized" : "error",
        error:     err.message
      };
    }
  }

  clear() {
    this.twins.clear();
    this.models = [];
    this._saveToDisk();
  }
}

module.exports = DigitalTwinService;
