function validateGLP(glp) {
  if (!glp || typeof glp !== "object") {
    throw new Error("GLP payload must be an object");
  }

  if (!glp.factory || typeof glp.factory !== "string") {
    throw new Error("GLP factory name is required");
  }

  if (!Array.isArray(glp.machines) || glp.machines.length === 0) {
    throw new Error("GLP must contain at least one machine");
  }

  for (const machine of glp.machines) {
    if (!machine.id || !machine.type || !machine.position) {
      throw new Error("Each machine requires id, type and position");
    }
  }
}

function parseGLP(rawText) {
  let parsed;

  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error("Invalid GLP JSON format");
  }

  validateGLP(parsed);

  return {
    factory: parsed.factory,
    machines: parsed.machines.map((machine) => ({
      id: machine.id,
      type: machine.type,
      position: machine.position,
      temperature: Number(machine.temperature ?? 25),
      status: machine.status || "idle"
    }))
  };
}

module.exports = {
  parseGLP
};
