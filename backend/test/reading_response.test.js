const assert=require("assert");
const {readingResponseFormat,parseReadingResponse}=require("../reading_response");
const {ensureArchitecture}=require("../chart_architecture");
const {timedChart}=require("./fixtures");
const {confirmChartExploration}=require("../chart_exploration");
module.exports=function(){
 const arch=ensureArchitecture(timedChart());
 arch.houseChains=[{house:1,sign:"Capricorn",ruler:"saturn",rulerSign:"Capricorn",rulerHouse:1,rulerDignity:"domicile"}];
 const raw=JSON.stringify({takeaway:"Decisions change when others depend on them.",reply:"You may notice that the way you sort through a decision changes when other people are depending on the outcome.",developedEvidenceIds:["house-ruler:1"]});
 const parsed=parseReadingResponse(raw,arch);assert.ok(parsed);
 assert.equal(parsed.reply.includes("house-ruler:"),false);
 assert.equal(readingResponseFormat(arch).json_schema.strict,true);
 for(const invalid of ["not JSON",JSON.stringify({reply:"x",developedEvidenceIds:["invented"]}),JSON.stringify({reply:"",developedEvidenceIds:[]}),JSON.stringify({reply:"x",developedEvidenceIds:[],extra:1})])assert.equal(parseReadingResponse(invalid,arch),null);
 const plan={phase:"explore",presented:["house-ruler:1"],alreadyCovered:[]};
 assert.ok(confirmChartExploration(plan,parsed.reply,arch,parsed.developedEvidenceIds).exploration.covered.includes("house-ruler:1"),"natural wording must not require a numeric house label to retain validated coverage metadata");
 assert.deepEqual(confirmChartExploration({...plan,phase:"repair"},parsed.reply,arch,parsed.developedEvidenceIds).exploration.covered,[]);
};
