const assert = require("assert");
const { planContinuation, reviewContinuation } = require("../continuation_planner");
module.exports = async function () {
 const plan = { phase:"explore", insights:["We discussed caution and commitment in relationships."],
  presented:["aspect:saturn:venus:opposition"], directive:"Keep chart facts authoritative.\nASSIGNED aspect:saturn:venus:opposition: Venus opposite Saturn",
  candidates:[{id:"placement:mercury",evidence:"Mercury in Gemini, house 4"}] };
 const before=JSON.stringify(plan);
 const makeClient=value=>({chat:{completions:{create:async(args,options)=>{
  assert.equal(options.maxRetries,0); assert.ok(options.signal);
  assert.equal(args.response_format.json_schema.strict,true);
  return {choices:[{finish_reason:"stop",message:{content:JSON.stringify(value)}}]};
 }}}});
 const valid={evidenceId:"placement:mercury",newAngle:"How conversations at home help organize ideas.",avoidRepeating:"Caution and commitment in relationships."};
 const chosen=await planContinuation({client:makeClient(valid),plan});
 assert.deepEqual(chosen.presented,["placement:mercury"]);
 assert.ok(chosen.directive.includes("ASSIGNED placement:mercury"));
 assert.equal(chosen.directive.includes("ASSIGNED aspect:saturn:venus"),false);
 assert.equal(JSON.stringify(plan),before);
 const replanned=await planContinuation({client:makeClient({...valid,newAngle:"How inherited assumptions shape private decisions."}),plan:chosen});
 assert.equal(replanned.directive.includes(valid.newAngle),false,"replanning must remove the rejected angle from generation context");
 for (const invalid of [{...valid,evidenceId:"invented"},{...valid,newAngle:"x".repeat(1001)},{...valid,extra:true}]) {
  const fallback=await planContinuation({client:makeClient(invalid),plan});
  assert.equal(fallback.contentPlanning,"fallback");assert.deepEqual(fallback.presented,plan.presented);
 }
 const abstain=await planContinuation({client:makeClient({evidenceId:null,newAngle:"",avoidRepeating:"All candidate angles repeat earlier conclusions."}),plan});
 assert.equal(abstain.phase,"exhausted");assert.deepEqual(abstain.presented,[]);
 assert.equal(abstain.directive.includes("ASSIGNED aspect:"),false);
 const noCall={chat:{completions:{create:()=>{throw Error('must not call');}}}};
 const repair={...plan,phase:"repair"};
 assert.strictEqual(await planContinuation({client:noCall,plan:repair}),repair);
 const timeout={chat:{completions:{create:()=>new Promise(()=>{})}}};
 assert.equal((await planContinuation({client:timeout,plan,timeoutMs:10})).contentPlanning,"fallback");
 const reviewClient=makeClient({repeatsConclusion:true,reason:"Both replies conclude that discipline achieves goals.",revisionDirection:"Explore how this evidence affects self-evaluation instead."});
 const review=await reviewContinuation({client:reviewClient,plan,reply:"A different aspect also helps you achieve goals through discipline."});
 assert.equal(review.repeatsConclusion,true);
 assert.equal(await reviewContinuation({client:timeout,plan,reply:"A draft",timeoutMs:10}),null);
};
