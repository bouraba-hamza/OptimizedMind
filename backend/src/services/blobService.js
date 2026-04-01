const fs = require("fs/promises");
const path = require("path");
const { BlobServiceClient } = require("@azure/storage-blob");

// ── Static token credential (same token as ADT) ───────────────────────────
function makeTokenCredential(token) {
  return {
    getToken: async () => ({
      token,
      expiresOnTimestamp: Date.now() + 55 * 60 * 1000
    })
  };
}

function isBlobConfigured() {
  // Accept a dedicated storage token, OR the general ADT token as fallback
  const t = process.env.AZURE_STORAGE_TOKEN || process.env.AZURE_ACCESS_TOKEN;
  const u = process.env.AZURE_STORAGE_ACCOUNT_URL;
  return (
    t && t !== "<paste-token-here>" &&
    u && u !== "<your-storage-account-url>"
  );
}

class BlobService {
  constructor(uploadPath) {
    this.uploadPath = uploadPath;
    this.containerName = process.env.AZURE_STORAGE_CONTAINER || "glp-uploads";

    if (isBlobConfigured()) {
      // AZURE_STORAGE_TOKEN must be scoped to https://storage.azure.com
      // Get it with: az account get-access-token --resource https://storage.azure.com --query accessToken -o tsv
      const token = process.env.AZURE_STORAGE_TOKEN || process.env.AZURE_ACCESS_TOKEN;
      this._blobClient = new BlobServiceClient(
        process.env.AZURE_STORAGE_ACCOUNT_URL.replace(/\/$/, ""), // strip trailing slash
        makeTokenCredential(token)
      );
      console.log("[Blob] Using real Azure Blob Storage service");
    } else {
      this._blobClient = null;
      console.log("[Blob] No storage token configured — using local file fallback");
    }
  }

  async _saveLocalCopy(file) {
    const target = path.join(this.uploadPath, `${Date.now()}-${file.originalname}`);
    await fs.mkdir(this.uploadPath, { recursive: true });
    await fs.copyFile(file.path, target);
    return { blobName: path.basename(target), blobUrl: `local://uploads/${path.basename(target)}` };
  }

  async uploadToAzurePlaceholder(file) {
    // Always save a local copy for backup
    const local = await this._saveLocalCopy(file);

    if (!this._blobClient) {
      return { ...local, provider: "local" };
    }

    try {
      const container = this._blobClient.getContainerClient(this.containerName);
      await container.createIfNotExists();

      const blobName = `adt-data/${Date.now()}-${file.originalname}`;
      const blockBlob = container.getBlockBlobClient(blobName);
      const data = await fs.readFile(file.path);

      await blockBlob.uploadData(data, {
        blobHTTPHeaders: { blobContentType: "application/json" }
      });

      console.log(`[Blob] Uploaded: ${blockBlob.url}`);
      return { blobName, blobUrl: blockBlob.url, provider: "azure-blob" };
    } catch (err) {
      console.warn("[Blob] Upload to Azure failed, kept local copy:", err.message);
      return { ...local, provider: "local-fallback" };
    }
  }
}

module.exports = BlobService;
