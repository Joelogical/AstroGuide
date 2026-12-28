const tests = [
  ["./chat_models.test", require("./chat_models.test")],
  ["./personal_memory.test", require("./personal_memory.test")],
  ["./reading_continuity.test", require("./reading_continuity.test")],
  ["./long_conversation.test", require("./long_conversation.test")],
  ["./chat_endpoint.test", require("./chat_endpoint.test")],
  ["./chat_reliability.test", require("./chat_reliability.test")],
  ["./model_service_failure.test", require("./model_service_failure.test")],
  ["./local_chart_synthesis.test", require("./local_chart_synthesis.test")],
  ["./birth_input.test", require("./birth_input.test")],
  ["./architecture.test", require("./architecture.test")],
  ["./progression_baseline.test", require("./progression_baseline.test")],
  ["./chart_exploration.test", require("./chart_exploration.test")],
  ["./conversation_progression_evaluation.test", require("./conversation_progression_evaluation.test")],
  ["./reading_response.test", require("./reading_response.test")],
  ["./continuation_planner.test", require("./continuation_planner.test")],
  ["./followup_suggestions.test", require("./followup_suggestions.test")],
  ["./intent_router.test", require("./intent_router.test")],
  ["./general_question.test", require("./general_question.test")],
  ["./semantic_shadow.test", require("./semantic_shadow.test")],
  ["./semantic_evaluation.test", require("./semantic_evaluation.test")],
  ["./knowledge_retrieval.test", require("./knowledge_retrieval.test")],
  ["./prompt_assembly.test", require("./prompt_assembly.test")],
  ["./swiss.test", require("./swiss.test")],
  ["./configuration.test", require("./configuration.test")],
  ["./pipeline.test", require("./pipeline.test")],
  ["./conversation_state.test", require("./conversation_state.test")],
  ["./aspect_angles.test", require("./aspect_angles.test")],
  ["./profile_lifecycle.test", require("./profile_lifecycle.test")],
  ["./profile_switch_flow.test", require("./profile_switch_flow.test")],
  ["./wheel_selection.test", require("./wheel_selection.test")],
  ["./interpretive_depth.test", require("./interpretive_depth.test")],
  ["./register_evaluation.test", require("./register_evaluation.test")],
  ["./integration_assignments.test", require("./integration_assignments.test")],
];

async function main() {
  for (const pair of tests) {
    const name = pair[0];
    const run = pair[1];
    await run();
    console.log("ok " + name);
  }
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
