const path = require("path");
const dotenv = require("dotenv");

dotenv.config();

module.exports = {
  port: Number(process.env.PORT || 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN || "http://localhost:8100",
  azure: {
    tenantId: process.env.AZURE_TENANT_ID || "<tenant-id>",
    clientId: process.env.AZURE_CLIENT_ID || "<client-id>",
    clientSecret: process.env.AZURE_CLIENT_SECRET || "<client-secret>",
    digitalTwinsUrl: process.env.AZURE_DIGITAL_TWINS_URL || "<digital-twins-url>",
    storageConnectionString:
      process.env.AZURE_STORAGE_CONNECTION_STRING || "<storage-connection-string>"
  },
  paths: {
    uploads: path.resolve(__dirname, "..", "storage", "uploads"),
    processed: path.resolve(__dirname, "..", "storage", "processed")
  }
};
