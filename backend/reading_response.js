/** Transport metadata is internal; the browser receives only natural reply text. */
const { explorationCatalog } = require("./chart_exploration");
function readingResponseFormat(architecture) {
  return { type:"json_schema",json_schema:{name:"chart_reading_reply",strict:true,schema:{
    type:"object",additionalProperties:false,required:["reply","developedEvidenceIds"],properties:{
      reply:{type:"string"},developedEvidenceIds:{type:"array",items:{type:"string",enum:explorationCatalog(architecture).map(item=>item.id)}},
    },
  }}};
}
function parseReadingResponse(raw, architecture) {
  try {
    const value=JSON.parse(raw);
    if (!value || Object.keys(value).length!==2 || typeof value.reply!=="string" || !value.reply.trim() || !Array.isArray(value.developedEvidenceIds)) return null;
    const allowed=new Set(explorationCatalog(architecture).map(item=>item.id));
    if(value.developedEvidenceIds.length>12 || value.developedEvidenceIds.some(id=>typeof id!=="string" || !allowed.has(id)))return null;
    return {reply:value.reply,developedEvidenceIds:[...new Set(value.developedEvidenceIds)]};
  } catch(_){return null;}
}
module.exports={readingResponseFormat,parseReadingResponse};
