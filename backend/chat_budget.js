// Share one deadline across model calls, optional suggestions and external lookups.
function chatBudget(client, response, totalMs = 55000) {
  const end = Date.now() + totalMs;
  async function run(task, limitMs = totalMs, parentSignal) {
    const remaining = Math.min(limitMs, end - Date.now());
    const failure = Object.assign(new Error("Chat request timed out"), { code: "CHAT_TIMEOUT" });
    if (remaining <= 0 || response.destroyed) throw failure;
    const controller = new AbortController();
    const cancel = () => controller.abort(failure);
    const timer = setTimeout(cancel, remaining);
    response.once("close", cancel);
    parentSignal?.addEventListener("abort", cancel, { once: true });
    try {
      if (parentSignal?.aborted) throw failure;
      const signal = controller.signal;
      const deadline = new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(failure), { once: true });
      });
      return await Promise.race([deadline, task(signal, remaining)]);
    } finally {
      clearTimeout(timer);
      response.off("close", cancel);
      parentSignal?.removeEventListener("abort", cancel);
    }
  }
  async function create(args, options = {}) {
    const result = await run((signal, timeout) => client.chat.completions.create(args, {
      ...options, timeout, signal, maxRetries: 0,
    }), options.timeout ?? 40000, options.signal);
    // Never persist partial prose or execute truncated function arguments.
    const choice = result?.choices?.[0];
    if (!choice?.message || !["stop", "function_call"].includes(choice.finish_reason)) {
      throw Object.assign(new Error("Incomplete model response"), {
        code: "INCOMPLETE_COMPLETION", status: 503,
      });
    }
    return result;
  }
  return { run, model: { chat: { completions: { create } } } };
}
module.exports = { chatBudget };
