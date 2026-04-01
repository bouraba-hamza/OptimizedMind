class AIAgentService {
  analyze(twins) {
    const insights = [];

    for (const twin of twins) {
      if (twin.temperature >= 80) {
        insights.push({
          severity: "critical",
          twinId: twin.$dtId,
          message: `${twin.$dtId}: Machine overheating. Reduce load immediately.`
        });
      } else if (twin.temperature >= 60) {
        insights.push({
          severity: "warning",
          twinId: twin.$dtId,
          message: `${twin.$dtId}: Temperature rising. Consider preventive maintenance.`
        });
      }

      if (twin.status === "idle" && twin.temperature > 50) {
        insights.push({
          severity: "info",
          twinId: twin.$dtId,
          message: `${twin.$dtId}: Idle while hot. Optimize path or cool-down cycle.`
        });
      }
    }

    if (insights.length === 0) {
      insights.push({
        severity: "ok",
        twinId: "system",
        message: "All machines are operating within normal thresholds."
      });
    }

    return insights;
  }
}

module.exports = AIAgentService;
