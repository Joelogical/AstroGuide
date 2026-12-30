/** Interpretive questions, not chart facts or assertions about the person. */
const FUNCTIONS = {
  sun: "what makes an activity feel personally meaningful or like their own choice",
  moon: "what helps them settle after an emotionally demanding experience",
  mercury: "how they examine an idea, explain it, or change their mind",
  venus: "how they decide what is worth their attention, affection, or investment",
  mars: "how they turn an intention into action or respond when an effort is blocked",
  jupiter: "how they decide which possibilities are worth pursuing and which to leave aside",
  saturn: "how they distinguish a useful standard from a rule they no longer need",
  uranus: "when a familiar approach starts to feel unnecessarily limiting",
  neptune: "how imagination or an ideal can shape what they notice and overlook",
  pluto: "how they respond when something important cannot be controlled or left unchanged",
};
const HOUSES = {
  1:"how they enter unfamiliar situations and present themselves",
  2:"how they decide what to keep, spend, or protect as a resource",
  3:"how they learn from everyday exchanges and test an idea in conversation",
  4:"what makes a private space or family role feel like their own",
  5:"what they make or pursue for enjoyment without needing an external result",
  6:"how they shape a workable daily routine and respond to small recurring demands",
  7:"how they make room for another person's perspective in a close partnership",
  8:"how they negotiate trust and obligations when resources or decisions are shared",
  9:"what makes them reconsider a belief or seek a wider perspective",
  10:"how they decide which public responsibilities and achievements matter to them",
  11:"what kind of contribution or role they seek among friends and groups",
  12:"how they use time away from other people's attention and expectations",
};
function interpretiveQuestion(item) {
  if (!item) return "";
  if (item.id.startsWith("house-ruler:")) {
    return "Explore " + HOUSES[item.id.split(":")[1]] + ". Use the computed ruler's placement to explain a specific connection between those areas; do not simply recite house meanings or prescribe a career.";
  }
  const functions = [...new Set(item.names || [])].map(name => FUNCTIONS[name]).filter(Boolean);
  if (!functions.length && !item.id.startsWith("dispositor")) return "Explain a concrete implication of the supplied evidence without assuming an unsupported planetary function.";
  if (item.id.startsWith("placement:")) return "Explore " + functions[0] + ". Use the supplied sign and condition to develop a specific pattern of attention or choice, rather than a list of qualities.";
  if (item.id.startsWith("aspect:")) return "Explore the interaction between " + functions.join(" and ") + ". What specific choice, hesitation, or response could this relationship describe? Explain the actual contact without reducing it to a generic strength, challenge, or need for balance.";
  return "Follow the computed rulership links as a decision process: which consideration leads to the next, and where does it return or stop? Explain a concrete implication of that sequence. Do not label the loop harmonious, balanced, or growth-producing merely because it is a loop.";
}
module.exports = { interpretiveQuestion };
