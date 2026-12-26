const assert = require("assert");
const { generateFollowUpSuggestionsLLM } = require("../followup_suggestions");
module.exports = async function () {
  const client = { chat: { completions: { create: async () => ({ choices: [{ message: { content: JSON.stringify({ suggestions: [
    "Stay with Venus opposing Uranus in your relationships?",
    "Should we analyze the reception between Mercury and Saturn?",
    "Would you like an example of Mercury in Gemini shaping communication at home?",
  ] }) } }] }) } } };
  const chips = await generateFollowUpSuggestionsLLM(client, { userMessage: "Tell me more", exploration: true,
    preferredMode: "advanced", assistantResponse: "Mercury in Gemini in house 4 suggests that conversation and sharing ideas can play an important role in your home life.", conversationHistory: [] });
  assert.deepEqual(chips, ["Would you like an example of Mercury in Gemini shaping communication at home?"]);
  const options = {userMessage:"Tell me more", exploration:true, assistantResponse:"Mercury in Gemini suggests a flexible way of explaining an idea."};
  const invalidClient = {chat:{completions:{create:async()=>({choices:[{message:{content:JSON.stringify({suggestions:["Shall we explore Venus opposing Uranus?"]})}}]})}}};
  assert.deepEqual(await generateFollowUpSuggestionsLLM(invalidClient,options),["Can you rephrase that?","Tell me more"]);
  const failedClient = {chat:{completions:{create:async()=>{throw Error("synthetic unavailable");}}}};
  assert.deepEqual(await generateFollowUpSuggestionsLLM(failedClient,options),["Can you rephrase that?","Tell me more"]);
  assert.deepEqual(await generateFollowUpSuggestionsLLM(failedClient,{...options,userMessage:"Thanks"}),[]);
};
