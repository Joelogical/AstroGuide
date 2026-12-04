const assert = require("assert");
const { isGeneralAstrologyQuestion } = require("../general_question");
const { routeChatIntent } = require("../intent_router");
const { conversationStateFromRoute, nextConversationState, validateConversationState } = require("../conversation_state");
const { ensureArchitecture } = require("../chart_architecture");
const { selectInterpretiveDepth } = require("../interpretive_depth");
const { timedChart } = require("./fixtures");

module.exports = function () {
  const chart = timedChart();
  const old = conversationStateFromRoute(routeChatIntent({ message: "Saturn Capricorn" }), chart);
  const state = validateConversationState(old, chart);
  for (const message of ["Now tell me about Venus.", "Tell me about Venus", "Next, explain Mercury", "What about Mars?", "How about the Sun?"]) {
    assert.equal(isGeneralAstrologyQuestion({ message, validatedState: state }), false, message);
    const route = routeChatIntent({ message, history: [], validatedState: state });
    const depth = selectInterpretiveDepth({ message, route, architecture: ensureArchitecture(chart), chart, previous: state });
    const next = nextConversationState(route, chart, state, depth);
    assert.notEqual(next.subject, state.subject, message);
  }
  const message = "Now tell me about Venus.";
  const route = routeChatIntent({ message, history: [], validatedState: state });
  const depth = selectInterpretiveDepth({ message, route, architecture: ensureArchitecture(chart), chart, previous: state });
  const venus = nextConversationState(route, chart, state, depth);
  assert.equal(venus.coverage.subjectKey, "planet:venus");
  const more = routeChatIntent({ message: "Tell me more", history: [], validatedState: validateConversationState(venus, chart) });
  assert.equal(more.primaryIntent, "PLACEMENT");
  assert.equal(more.questionForMode, message);

  for (const message of ["Tell me about Venus", "What does Venus in Scorpio mean?", "What is Venus in astrology?", "Explain Venus generally", "Tell me about Venus, not my chart."]) {
    assert.equal(isGeneralAstrologyQuestion({ message }), true, message);
  }
  for (const message of ["What does Venus in Scorpio mean?", "What is Venus in astrology?", "Tell me about Venus in general", "Explain Venus as a concept", "Tell me about Venus, not my chart."]) {
    assert.equal(isGeneralAstrologyQuestion({ message, validatedState: state }), true, message);
  }
  for (const message of ["Tell me about my Venus", "What sign is my Saturn in?", "Hello", "Tell me more"]) {
    assert.equal(isGeneralAstrologyQuestion({ message, validatedState: state }), false, message);
  }
};
