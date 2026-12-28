const assert = require("node:assert/strict");
const { routeChatIntent } = require("../intent_router");
const { selectChatModel, completionSettings } = require("../chat_models");

module.exports = function () {
  const aspect = "How does my Moon square Mars play out in my chart?";
  const history = [{ role: "user", content: aspect }, { role: "assistant", content: "A reading." }];
  const modelFor = (message, history = [], chartAvailable = true) =>
    selectChatModel(routeChatIntent({message, history, chartAvailable}), chartAvailable);
  for (const question of [aspect, "Interpret my Venus in Libra", "Tell me about myself",
    "What does my chart suggest about balancing work and home?", "How do these aspects work together?"]) {
    assert.equal(modelFor(question), "gpt-5.4", question);
  }
  assert.equal(modelFor("Tell me more", history), "gpt-5.4");
  assert.equal(modelFor("Go deeper on that aspect.", history), "gpt-5.4");
  assert.equal(modelFor("Can you rephrase that in simpler terms?", history), "gpt-5.4-mini");
  assert.equal(modelFor("How can I talk to my partner about scheduling?", history), "gpt-5.4-mini");
  assert.equal(modelFor(aspect, [], false), "gpt-5.4-mini");
  assert.deepEqual(completionSettings("gpt-5.4", 450), {
    model: "gpt-5.4", max_completion_tokens: 450, reasoning_effort: "none",
  });
};
