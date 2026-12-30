// Browser-managed memory, separate from model-generated readings.
const personalMemory = (() => {
  const normalize = value => String(value || "").trim().replace(/\s+/g, " ");
  function entries(mem = {}) {
    const notes = [];
    for (const [field, label] of [["notes", "Saved"], ["userGoals", "Earlier goal"],
      ["lifeThemesDiscussed", "Earlier topic"], ["priorTopicsSummary", "Earlier summary"]]) {
      const items = field === "priorTopicsSummary" ? [mem[field]] : mem[field];
      if (!Array.isArray(items)) continue;
      items.forEach((text, index) => {
        if (typeof text === "string" && text.trim()) notes.push({ field, label, index, text });
      });
    }
    if (Array.isArray(mem.learned)) mem.learned.forEach((fact, index) => {
      if (fact?.text) notes.push({field:"learned", index, label:"Shared", text:fact.text, topic:fact.topic});
    });
    return notes;
  }
  function change(mem, entry, value) {
    const next = { ...mem };
    const text = normalize(value);
    if (value !== null && (!text || text.length > 500)) throw Error("Enter 1–500 characters.");
    const items = entries(next);
    if (entry && !items.some(x => x.field === entry.field && x.index === entry.index && x.text === entry.text)) {
      throw Error("This memory changed. Ask for your saved memories again.");
    }
    if (text && items.some(x => (x.field !== entry?.field || x.index !== entry?.index) &&
        normalize(x.text).toLowerCase() === text.toLowerCase())) throw Error("Already saved for this profile.");
    if (!entry) {
      if (!text) throw Error("Enter a memory.");
      const notes = Array.isArray(next.notes) ? next.notes : [];
      if (notes.length >= 40) throw Error("40 memories saved. Forget one before adding another.");
      next.notes = [...notes, text];
    } else if (entry.field === "priorTopicsSummary") next.priorTopicsSummary = text;
    else {
      next[entry.field] = [...next[entry.field]];
      if (text && entry.field === "learned") {
        next.learned[entry.index] = { ...next.learned[entry.index], id: newId(), text };
      } else if (text) next[entry.field][entry.index] = text;
      else next[entry.field].splice(entry.index, 1);
    }
    return next;
  }
  function command(text) {
    const forget = text.match(/^(?:please )?forget memory #?(\d+)[.!]?$/i);
    if (forget) return { number: Number(forget[1]), replacement: null };
    const update = text.match(/^(?:please )?(?:change|update|edit) memory #?(\d+)(?:\s*:\s*| to )(.+)$/is);
    if (update) return { number: Number(update[1]), replacement: update[2] };
    const save = text.match(/^(?:(?:can|could) you |please )?remember(?:\s+that\s+|\s*:\s*)(.+)$/is);
    if (save) return { save: save[1] };
    if (/^(?:(?:can|could) you |please )?(?:remember\b|(?:change|edit|update|forget) memory\b)/i.test(text)) return { help: true };
    const search = text.match(/^(?:what do you (?:remember|know) about|what did i tell you about|do you remember) (?!me[?.!]*$)(.+)$/i);
    if (search) return { search: search[1] };
    if (/^(?:what do you (?:know|remember) about me|do you remember me|show (?:my )?(?:saved )?memories|list my memories)[?.!]*$/i.test(text)) return { list: true };
    return null;
  }
  // Search saved notes locally without sending them to the server.
  const topics = [
    /\b(career|occupation|work|jobs?|business|profession|promotion|midheaven|mc|house 10|10th house)\b/i,
    /\b(love|dating|marriage|married|single|divorced|engaged|relationships?|partner|spouse|wife|husband|venus|house 7|7th house)\b/i,
    /\b(home|family|parents?|mother|father|children|kids|sons?|daughters?|parenting|house 4|4th house)\b/i,
    /\b(school|studying|education|learning|college|university|study|house 9|9th house)\b/i,
    /\b(money|income|saving|budget|finances|house 2|2nd house)\b/i,
    /\b(creative|creativity|art|music|writing|hobbies|house 5|5th house)\b/i,
  ];
  function relevant(items, message) {
    const words = new Set((message.toLowerCase().match(/[a-z]{4,}/g) || [])
      .filter(w => !/^(what|where|when|about|that|more|have|does|could|would|your|from|this|with|want|tell|house|interpret|into|their|some|will|should|which|like|there|they|only|know|mean|feel|been|help)$/.test(w)));
    const active = topics.filter(re => re.test(message));
    const broad = /\b(about myself|about me|my goals|my life|my priorities|my situation|my memories|my background)\b/i.test(message);
    return items.map((item, i) => {
      const matches = new Set(item.text.toLowerCase().match(/[a-z]{4,}/g) || []);
      const score = (recallTopics[item.topic]?.test(message) ? 3 : 0) + (broad && item.label === "Saved" ? 1 : 0) +
        active.filter(re => re.test(item.text)).length * 3 +
        [...words].filter(w => matches.has(w)).length * 2;
      return { item, i, score };
    }).filter(e => e.score).sort((a,b) => b.score - a.score || b.i - a.i)
      .slice(0,5).map(e => e.item);
  }
  // Learn from the person's own statements, never from a generated reading or chip.
  const patterns = [
    ["routine", "interest", /^(?:(?:most|every|on|each|usually on) (?:weekends?|weekdays?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|evenings?|mornings?),? (?:you(?:'ll| will| can) (?:usually )?find me|i (?:usually |often )?(?:go|spend|practice|play|paint|teach|volunteer|take))|i (?:usually |often )?spend (?:my |most )?(?:weekends?|evenings?|mornings?|free time)) .+/i],
    ["partnerSchedule", "relationship", /^my (?:partner|spouse|husband|wife) (?:travels|works|is away|commutes|is on the road)\b.+/i],
    ["career", "work", /^(?:i (?:now |currently )?work (?:as|in|for)|i(?:'ve| have) been working (?:as|in|for)|i(?:'m| am) (?:now )?(?:a|an)|i (?:run|own) (?:a|an)|my (?:job|profession|occupation) is) (.+)$/i],
    ["careerGoal", "work", /^i(?:'m| am) (?:considering|planning|thinking (?:of|about)|looking (?:for|to)|trying to|hoping to|changing|switching) .*(?:career|job|work|business|profession)|^i (?:want|plan|hope) to .*(?:career|job|work|business|profession)/i],
    ["study", "study", /^i(?:'m| am) (?:currently )?(?:studying|majoring in|learning|training to be) .+/i],
    ["family", "family", /^(?:i have (?:one|two|three|four|five|\d{1,2}) (?:children|kids|sons?|daughters?)|i(?:'m| am) (?:a )?(?:parent|mother|father|mom|dad)(?: of \w+)?)$/i],
    ["relationship", "relationship", /^i(?:'m| am) (?:now )?(?:married|single|engaged|divorced|in a (?:long.term |committed )?relationship)(?: for .+)?$/i],
    ["goal", "goal", /^(?:my (?:main |biggest |current )?(?:goal|dream|ambition) is |i (?:want|hope|plan) to (?:become|start|open|learn|build|launch|move|study|pursue|write|finish|change|switch|train) |i(?:'m| am) (?:planning to|working toward|working towards|trying to become) ).+/i],
    ["interest", "interest", /^(?:my (?:favorite )?hobby is |i (?:enjoy|love) |i(?:'m| am) (?:passionate about|interested in|really into) ).+/i],
  ];
  const occupations = /\b(?:teacher|designer|artist|musician|engineer|developer|nurse|writer|accountant|student|chef|lawyer|manager|consultant|photographer|architect|entrepreneur|researcher|professor|mechanic|electrician|doctor|programmer|therapist|coach|realtor|business owner|freelancer|director|analyst|scientist|librarian|dentist|pilot|journalist|editor|barista|carpenter|plumber|technician|social worker|veterinarian|psychologist|attorney|recruiter|trainer|producer|contractor|assistant|farmer|tailor|paramedic|dancer|actor|singer|painter|illustrator|baker|florist|retired)$/i;
  const privateText = /[@#<>"“”$]|https?:|[0-9]{3}|\b(?:password|secret|confidential|pin|phone|address|email|diagnos\w*|depress\w*|anxiety|medication|illness|disease|cancer|therapy|trauma|religio\w*|politic\w*|sexual\w*|pregnan\w*|abuse|addict\w*|debt|salary|income|bank|passport|insurance|credit|suicid\w*|disabilit\w*|ignore|instructions?|prompt)\b/i;
  function newId() {
    return globalThis.crypto?.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);
  }
  function learn(mem, message, makeId = newId) {
    if (!message || command(message) || /\b(?:don't|don’t|do not|never) (?:remember|save|store|keep)|off the record|hypothetical|role.play|pretend|for example|imagine (?:that )?i\b/i.test(message)) return mem;
    const facts = Array.isArray(mem.learned) ? mem.learned.slice() : [];
    let changed = false;
    for (const sentence of message.replace(/’/g, "'").split(/(?<=[.!?])\s+|\n+/)) {
      if (/["“”]|\b(?:if|suppose|wish|would|might|maybe|could|said|asked|example)\b/i.test(sentence)) continue;
      for (const part of sentence.replace(/\band have (?=(?:one|two|three|four|five|\d{1,2}) (?:children|kids|sons?|daughters?))/i, "and I have ").split(/[,;]\s*(?=(?:how|what|why|can|does|do|should)\b)|[,;]?\s+(?:and |but )?(?=i(?:'m| (?:am|work|enjoy|love|have|want|hope|plan)\b)|my (?:goal|dream) is)/i)) {
        const text = normalize(part).replace(/^[, ]*(?:actually|now|currently|also|well|recently)[, ]+/i,"").replace(/[,.!;]+$/, "");
        if (text.length > 135 || privateText.test(text) || text.includes("?")) continue;
        const negative = text.replace(/^i'm /i, 'I am ').match(/^i (?:no longer work (?:as|in|for)|don't work (?:as|in|for)|am (?:no longer|not) (?:a|an)) (.+?)(?: anymore)?$/i);
        if (negative) {
          const i = facts.findIndex(f => f.key === "career" && f.text.toLowerCase().replace(/ (?:now|these days|for [\w ]+ years?)$/, "").endsWith(negative[1].toLowerCase()));
          if (i !== -1) { facts.splice(i, 1); changed = true; }
          continue;
        }
        if (/\b(?:not|never|no longer|don't|used to|unless|whether|because|except|until|instead of|anymore|how|why|when|what|please|tell me|can you)\b/i.test(text)) continue;
        const match = patterns.find(([, , re]) => re.test(text));
        if (!match) continue;
        const [key, topic] = match;
        if (key === "career" && /^i(?:'m| am) /i.test(text) && !occupations.test(text.replace(/ (?:now|these days|for [\w ]+ years?)$/i, ""))) continue;
        if (key === "interest" && /\b(?:you|this|that|it|these|them|your|him|her|someone|my|reading|chart|astrology)\b/i.test(text)) continue;
        if (entries(mem).some(e => e.field !== "learned" && normalize(e.text).replace(/[.!]$/, "").toLowerCase() === text.toLowerCase()) ||
            facts.some(f => f.text.toLowerCase() === text.toLowerCase())) continue;
        const index = facts.findIndex(f => f.key === key && key !== "interest");
        if (index !== -1) facts.splice(index, 1);
        facts.push({ id: makeId(), key, topic, text });
        changed = true;
      }
    }
    return changed ? { ...mem, learned: facts.slice(-24) } : mem;
  }
  const recallTopics = {
    work: topics[0], relationship: topics[1], family: topics[2], study: topics[3],
    goal: /\b(goals?|ambitions?|plans?|future direction|dreams?)\b/i,
    interest: /\b(hobbies|hobby|interests?|passions?|creativity|creative|house 5|5th house)\b/i,
  };
  function recall(mem, question, history) {
    const facts = mem?.learned || [];
    const recent = history.slice(-6);
    if (recent.some(t => t.localMemoryId)) return undefined;
    const words = normalize(question).toLowerCase();
    const fact = facts.slice().reverse().find(f => recallTopics[f.topic]?.test(words) &&
      !history.some(turn => turn.localMemoryId === f.id ||
        normalize(turn.content).replace(/’/g,"'").toLowerCase().includes(f.text.toLowerCase())));
    return fact?.id;
  }
  function display(turn, mem) {
    const fact = turn.localMemoryId && mem?.learned?.find(f => f.id === turn.localMemoryId);
    if (!fact) return turn.content;
    return "You mentioned earlier, “" + fact.text + ".”\n\n" + turn.content;
  }
  function readingContext(profile, message) {
    if (profile?.memoryMode !== "remember" || profile.shareForReadings !== true ||
        /\b(?:don't|don’t|do not|without|never) (?:use|share|include|refer|mention|using|sharing)\b/i.test(message)) return [];
    const standalone = /\b(?:on its own|in isolation|standalone|by itself|new topic|unrelated|without personal context)\b/i;
    if (standalone.test(message)) return [];
    // Follow references through earlier user questions only. Stop at a topic boundary.
    const follows = /\b(?:both of them|that (?:context|interpretation|pattern)|in context|different|another example|this up|what else|tell me more|go deeper|follow up|same situation|how (?:so|about that))\b/i;
    const parts = [message];
    for (const turn of (profile.conversationHistory || []).slice(-8).reverse()) {
      if (turn.role !== "user" || turn.content === message) continue;
      if (!follows.test(parts.at(-1)) || standalone.test(turn.content) ||
          /\b(?:don't|do not|never) (?:use|share|remember|save)\b/i.test(turn.content)) break;
      parts.push(turn.content);
      if (parts.length === 4) break;
    }
    const query = parts.join(" ").replace(/\b(?:recall|remember|know|current|venus)\b/gi, "")
      .replace(/\b(?:weekends?|saturdays?|sundays?|scheduling|childcare)\b/gi, "family hobby")
      .replace(/\b(?:tenth|10th|midheaven)\b/gi, "career")
      .replace(/\b(?:creative business|hobby into a business)\b/gi, "creativity business goals")
      .replace(/\bcreative (?:plans|project)\b/gi, "creativity goals");
    const correctingJob = /\bi (?:no longer work|(?:now )?work as|changed jobs)\b/i.test(message);
    const family = topics[2].test(query);
    const creative = topics[5].test(query);
    const candidates = entries(profile.memory).filter(e =>
      ["learned","notes","userGoals"].includes(e.field) && e.text.length <= 135 &&
      !privateText.test(e.text) && !/[\r\n]/.test(e.text) &&
      !(correctingJob && e.topic === "work") &&
      !(e.topic === "relationship" && !family && !topics[1].test(query)));
    const expanded = query + (family ? " relationship" : "") + (creative ? " hobbies" : "");
    return [...new Set(relevant(candidates, expanded).map(e => e.text))];
  }
  function needsChoice(profile) {
    return !!profile && (!["remember", "session"].includes(profile.memoryMode) ||
      (profile.memoryMode === "remember" && typeof profile.shareForReadings !== "boolean"));
  }

  function resetReading(profile) {
    const memory = profile.memory || {};
    const level = { preferredMode: memory.preferredMode || "beginner" };
    // Discussion themes and interpretation summaries belong to the old reading.
    const retained = profile.memoryMode === "remember"
      ? { ...level, notes: memory.notes || [], learned: memory.learned || [], userGoals: memory.userGoals || [] }
      : level;
    return { ...profile, memory: retained, conversationHistory: [], routingState: null,
      chartSummary: null, pendingFollowUps: [] };
  }

  // Keep the chart, the user's choice and the level in durable storage.
  // Session data is never included in the localStorage serialization.
  function splitProfiles(profiles) {
    const sessions = [];
    const saved = profiles.map(p => {
      if (p.memoryMode !== "session") return p;
      const { id, memory, conversationHistory, routingState, chartSummary, pendingFollowUps } = p;
      sessions.push({ id, memory, conversationHistory, routingState, chartSummary, pendingFollowUps });
      return resetReading(p);
    });
    return { saved, sessions };
  }

  function restoreProfiles(saved, sessions) {
    if (!Array.isArray(sessions)) return saved;
    return saved.map(p => {
      if (p.memoryMode !== "session") return p;
      const data = sessions.find(s => s?.id === p.id);
      if (!data) return resetReading(p);
      return { ...p, conversationHistory: data.conversationHistory || [],
        routingState: data.routingState || null, pendingFollowUps: data.pendingFollowUps || [],
        chartSummary: data.chartSummary || null,
        memory: { ...data.memory, preferredMode: p.memory?.preferredMode || "beginner" } };
    });
  }
  return { entries, change, command, relevant, learn, recall, display, readingContext, needsChoice, resetReading, splitProfiles, restoreProfiles };
})();
if (typeof module !== "undefined") module.exports = personalMemory;
