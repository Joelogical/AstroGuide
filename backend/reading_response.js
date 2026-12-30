/** Keep interpretation summaries and evidence IDs out of the displayed reply. */
const { explorationCatalog } = require("./chart_exploration");
function readingResponseFormat(architecture) {
  const properties = {
    takeaway: { type: "string" },
    reply: { type: "string" },
  };
  if (architecture) {
    const ids = explorationCatalog(architecture).map(item => item.id);
    properties.developedEvidenceIds = { type: "array", items: { type: "string", ...(ids.length ? { enum: ids } : {}) } };
  }
  return { type: "json_schema", json_schema: {
    name: "chart_reading_reply", strict: true,
    schema: { type: "object", additionalProperties: false, required: Object.keys(properties), properties },
  } };
}
function parseReadingResponse(raw, architecture) {
  try {
    const value = JSON.parse(raw);
    if (typeof value?.reply !== "string" || !value.reply.trim() || typeof value.takeaway !== "string") return null;
    if (Object.keys(value).length !== (architecture ? 3 : 2)) return null;
    const ids = architecture ? value.developedEvidenceIds : [];
    const allowed = new Set(architecture ? explorationCatalog(architecture).map(item => item.id) : []);
    if (!Array.isArray(ids) || ids.length > 12 || ids.some(id => !allowed.has(id))) return null;
    return { reply: value.reply, takeaway: value.takeaway, developedEvidenceIds: [...new Set(ids)] };
  } catch (_) { return null; }
}
module.exports = { readingResponseFormat, parseReadingResponse };
