const assert = require("node:assert/strict");
const { readingDirection, connectionDirection, assumptionCheck, goalLanguage, readingFocus, rememberTakeaway, cleanTakeaways, refineReading } = require("../reading_continuity");
const { isClarificationOrDisagreement } = require("../intent_router");
const { parseReadingResponse } = require("../reading_response");
module.exports = async function () {
  assert.ok(isClarificationOrDisagreement("Can you rephrase that in everyday language?"));
  assert.deepEqual(cleanTakeaways([null, {}, "  First   idea ", "x".repeat(201)]), ["First idea"]);
  assert.deepEqual(rememberTakeaway(["One", "Two"], "one"), ["Two", "one"]);
  assert.equal(rememberTakeaway(Array(12).fill("a"), "b").length, 12);
  assert.equal(parseReadingResponse('{"reply":"unverified"}', null), null);
  assert.ok(assumptionCheck("You manage family responsibilities solo.",["My partner travels."],"").length);
  assert.ok(assumptionCheck("Host a workshop at the studio.",[],"").length);
  assert.deepEqual(assumptionCheck("Host a workshop at the studio.",[],"I have permission."),[]);
  const plans = ["I want to open a ceramics studio"];
  assert.equal(goalLanguage("Plan for your ceramics studio.",plans), "Plan for your future ceramics studio.");
  assert.equal(goalLanguage("Consider your studio plans.",plans), "Consider your studio plans.");
  assert.equal(goalLanguage("At your studio.",["I own a studio"]), "At your studio.");
  assert.match(readingFocus([{role:"assistant",content:"Test this by trying again."}], "Tell me more", []), /test this by/);
  const history = [{role:"assistant",content:"Balancing work with family takes patience."}];
  const focus = readingFocus(history, "How is this different?", ["I want to open a studio"], ["Unexpected interruptions"]);
  assert.match(focus, /balancing demands/);
  assert.match(focus, /being interrupted/);
  assert.match(focus, /patience and diligence/);
  assert.match(focus, /future or conditional/);
  assert.match(focus, /contrast their motives/);
  assert.doesNotMatch(readingFocus(history, "Recap this", []), /Already explored/);
  assert.doesNotMatch(readingFocus([], "Tell me more", []), /Already explored/);
  assert.match(readingFocus([], "Give me one experiment", []), /success signal/);
  const previous = { takeaways: ["Acting on ideas quickly"] };
  const thread = { mode: "bridge", instruction: "Mercury sextile Mars, Venus square Mars" };
  const response = { reply: "Mercury and Mars may speed up a choice that Venus would rather take time over.", takeaway: "A fast choice can outrun affection." };
  const directions = readingDirection({previous,thread}) + connectionDirection(history,"How is this different?",plans);
  assert.doesNotMatch(directions, /\bimpulses?\b/i);
  assert.ok(directions.includes(thread.instruction));
  assert.ok(directions.includes(previous.takeaways[0]));
  let editorInstructions;
  const check = async value => {
    const client = { chat: { completions: { async create(args) {
      editorInstructions = args.messages[0].content;
      assert.ok(args.messages[1].content.includes(previous.takeaways[0]));
      if (value === null) throw Error("unavailable");
      return { choices: [{ message: { content: JSON.stringify(value) } }] };
    } } } };
    return refineReading({ client, history: [], previous, thread, draft: response, message: "Venus square Mars" });
  };
  assert.equal((await check(response)).reply, response.reply);
  assert.doesNotMatch(editorInstructions, /\bimpulses?\b/i);
  assert.ok(editorInstructions.includes(thread.instruction));
  for (const invalid of [null, {}, { ...response, reply: "Only Venus and Mars." },
    { ...response, reply: response.reply + " Also Jupiter." }, { ...response, takeaway: previous.takeaways[0] }]) {
    assert.equal(await check(invalid), null);
  }
};
