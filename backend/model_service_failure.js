/** Safe, actionable service failures; never substitute a recycled reading. */
function modelServiceFailure(error) {
  const code = error?.code || error?.error?.code || "";
  const exhausted = /credit_balance_exhausted|insufficient_quota/.test(code) ||
    /no credits remaining|insufficient_quota|credit_balance_exhausted/i.test(error?.message || "");
  return {
    code: exhausted ? "reading_credits_exhausted" : "reading_temporarily_unavailable",
    error: exhausted
      ? "AstroGuide cannot generate a new reading because the model service has run out of credits. Restore credits for the configured API account, then retry your message. Your chart and conversation have been kept."
      : "AstroGuide could not generate this reading right now. Your chart and conversation have been kept. Please retry your message shortly.",
    retryable: !exhausted,
  };
}
module.exports = { modelServiceFailure };
