const assert = require("assert");
const { modelServiceFailure } = require("../model_service_failure");
module.exports = function () {
  for (const code of ["credit_balance_exhausted", "insufficient_quota"]) {
    const result = modelServiceFailure({code, message:"private provider diagnostic"});
    assert.equal(result.code,"reading_credits_exhausted");
    assert.equal(result.retryable,false);
    assert.ok(result.error.includes("Restore credits"));
    assert.equal(result.error.includes("private provider diagnostic"),false);
    assert.equal(Object.hasOwn(result,"response"),false);
    assert.equal(Object.hasOwn(result,"routingState"),false);
  }
  assert.equal(modelServiceFailure({status:429,code:"rate_limit_exceeded"}).retryable,true);
};
