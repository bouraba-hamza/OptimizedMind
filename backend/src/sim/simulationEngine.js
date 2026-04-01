class SimulationEngine {
  constructor({ twinService, aiService, hub }) {
    this.twinService = twinService;
    this.aiService = aiService;
    this.hub = hub;
    this.timer = null;
  }

  start(intervalMs = 2000) {
    this.stop();

    this.timer = setInterval(async () => {
      const twins = this.twinService.getTwins();
      const statusPool = ["running", "idle", "maintenance"];

      for (const twin of twins) {
        const delta = Math.floor(Math.random() * 9) - 3;
        const nextTemp = Math.max(15, Math.min(100, twin.temperature + delta));
        const nextStatus = statusPool[Math.floor(Math.random() * statusPool.length)];

        await this.twinService.updateTwin(twin.$dtId, {
          temperature: nextTemp,
          status: nextStatus
        });
      }

      const nextTwins = this.twinService.getTwins();
      const insights = this.aiService.analyze(nextTwins);

      this.hub.broadcast({
        type: "tick",
        timestamp: new Date().toISOString(),
        twins: nextTwins,
        insights
      });
    }, intervalMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  isRunning() {
    return Boolean(this.timer);
  }
}

module.exports = SimulationEngine;
