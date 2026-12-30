# AstroGuide

Western natal charts and conversational interpretation. The wheel is calculated locally with Swiss Ephemeris; chat uses the computed architecture (ruler, dignities, aspects, configurations) rather than a generic sign-by-sign dump.

## Features

- Natal charts from birth date, time, and place (Swiss Ephemeris; AstrologyAPI.com only if that engine fails or `CHART_ENGINE=astrologyapi`)
- Interactive wheel: planets, houses, aspects, optional asteroids, hover and click-to-ask
- **Modern** charts (outers + asteroids) or **Traditional** (Sun through Saturn, classical rulerships only)
- Unknown birth time: planets and aspects still calculate; houses and rising are not treated as real (wheel shows 0° Aries rising as a placeholder)
- Chat that stays with the natal chart:
  - Personal questions describe the person
  - “Analyze my chart” / “what stands out” inspect the chart as a technical system (`CHART_ANALYSIS`)
  - Named placements and clicked aspects stay on that factor
- Beginner or Advanced language, plus optional softer / strengths-focused tone
- No event prediction; timing questions are redirected to potential already in the chart
- Login and signup are still in the app; **Skip for now** is a temporary guest path

## Prerequisites

- Node.js 18+ and npm
- An [OpenAI](https://platform.openai.com/) API key for chat
- Optional: [AstrologyAPI.com](https://astrologyapi.com/) credentials (fallback natal engine)

## Setup

1. Clone the repository:

```bash
git clone https://github.com/Joelogical/AstroGuide.git
cd AstroGuide
```

2. Install dependencies:

```bash
npm install
cd backend
npm install
cd ..
```

3. Create `backend/.env`:

```
OPENAI_API_KEY=your_openai_api_key
PORT=3000

# Optional natal fallback (used automatically if Swiss Ephemeris fails)
ASTROLOGY_API_USER_ID=your_user_id
ASTROLOGY_API_KEY=your_api_key

# Optional: force AstrologyAPI instead of Swiss Ephemeris
# CHART_ENGINE=astrologyapi
```

4. Start the server from the repo root:

```bash
npm start
```

Or `cd backend && node server.js`.

5. Open [http://localhost:3000](http://localhost:3000) (or [http://127.0.0.1:3000](http://127.0.0.1:3000) if `localhost` misbehaves). The Express app serves `frontend/` and the API.

Do not open `frontend/*.html` as a file or via Live Server (port 5500); the page will send you to the Express origin.

## Project structure

```
AstroGuide/
├── frontend/
│   ├── index.html      # Chart wheel, profiles, chat
│   ├── landing.html    # Login, signup, temporary skip
│   └── styles.css
├── backend/
│   ├── server.js                 # Express API
│   ├── birth_chart_service.js    # Swiss Ephemeris, then AstrologyAPI fallback
│   ├── chart_architecture.js     # Computed natal structure
│   ├── chart_analysis.js         # CHART_ANALYSIS intent
│   ├── traditional_chart.js      # Seven-planet / classical rulers
│   ├── prediction_guard.js       # No forecasts
│   ├── prompt_layers.js          # Chat system prompts
│   └── .env                      # Local secrets (not committed)
└── README.md
```

## API

- `POST /api/login` — log in
- `POST /api/signup` — register
- `POST /api/birth-chart` — calculate a natal chart
- `POST /api/chat` — interpret from the saved chart
- `GET /api/test` — health check

Auth is in-memory for local use. Profiles and charts live in the browser.

## Cumulative broad readings

Broad personal requests such as "tell me about myself" and "tell me more about
myself" now use a shared computed-evidence exploration planner. Broad technical
chart requests use the same planner while retaining their structural intent.
Specific chart questions and factual lookups keep their existing handlers.
Broad continuations develop one new evidence thread in conversational prose,
without report headings or a menu inside the reply. Separate continuation chips
remain available. Internal summary storage
fields are not exposed as a generation outline. Clarification keeps the same
focus and uses the same conversational presentation.
Developed supporting chart factors are recorded from the reply that actually
discusses them, even when they were not the primary assignment. Clarification
does not migrate or consume additional evidence. Broad personal-reading prompts
receive the computed chart-facts block as well as the selected evidence, so a
chain-only focus does not leave planetary placements for the model to guess.
Each selected factor also has an internal interpretive question about a specific
choice, response or area of experience. These questions are directions to explore,
not asserted personality facts or headings for the user. When supported alternatives
exist, a broad continuation prefers a different recent house domain; an explicit
request to stay on a subject still follows that subject.
Clarification keeps the preceding meaning and focus instead of also requesting
a new observation. If exploration-chip generation fails or filters every result,
the reply retains simple clarification and continuation controls. Local synthesis
also honors unknown birth time: placeholder houses and angles are not displayed.
Model credit exhaustion and rate limits return an explicit service error instead
of a repeated local reading. Chrome displays the cause and a control that restores
the failed message to the composer. This does not advance chart coverage or append
the service notice to the model's conversation history. Credit exhaustion requires
restoring the configured model account's balance before live readings can resume.

Broad-reading generation returns structured internal output: natural `reply`
text and `developedEvidenceIds`. IDs are validated against the computed catalog
and stripped from the displayed reply. This lets ordinary wording retain coverage
without forcing technical labels into each paragraph. Coverage also recognizes
legacy prose as before. The metadata is a model report of evidence use, not an
independent check of factual accuracy or fresh meaning. Malformed or unsupported
metadata takes the existing local fallback path, rather than displaying raw JSON.

For individual chart selections, AstroGuide keeps the active subject and up to
12 earlier subjects per profile. It records which parts of a placement, house,
angle or aspect the model was asked to cover. A return visit can resume after
the ten-message history window rolls over. Related aspect chips can carry up
to five earlier contacts, checked against the active chart. These records store
identifiers, not additional transcript text. Run `node backend/test/run.js`
to check the conversation flow with simulated model replies.

The planner ranks computed placements, major and minor planetary aspects,
individual house-ruler relationships, and dispositor chains. It assigns a small
selection of different evidence types, then records supported evidence mentions
in a profile's chart-bound routing state. Confirmation uses developed passages
with identifying names/relationships; it is a conservative text heuristic,
not a semantic guarantee that every conclusion is new. Recent assistant replies
also seed coverage when an existing conversation has no ledger. Coverage survives
the history cutoff together with a bounded set of recognized conclusion themes
(currently stability/change, disciplined achievement, and intimacy/independence).
The planner reduces priority for recently used evidence types and planets and
instructs generation not to recycle those conclusions or force every discovery
back into the initial thesis. Theme detection is a targeted text heuristic,
not an exhaustive semantic novelty checker. The ledger also survives
specific-subject excursions; chart identity and
capability validation discard incompatible records. Clarification retains the
last confirmed focus and does not allocate new evidence. Failed/local fallback
responses do not spend the plan. Exhaustion asks for a focused direction rather
than looping the overview.

An experimental model-assisted content planner, enabled only with
`CONTINUATION_PLANNING_MODE=semantic`, uses a bounded call to the existing
OpenAI client (`gpt-4o-mini`, one call, no retries, six-second deadline). It
compares previous reply excerpts by meaning, selects one of at most 32 computed
candidates, and proposes a distinct interpretive direction. Candidate IDs are
validated; model prose cannot supply new chart facts. Invalid, failed, or timed-out
plans retain the deterministic selection. An explicit lack of a supported fresh
angle asks for a more focused direction rather than recycling the reading.
It is off by default: live tests still rejected too many otherwise supported
continuations. It adds planning latency and provider usage to broad continuations only;
opening, clarification, factual and specific-subject turns skip it.

The actual continuation draft is also compared with earlier excerpts by a
bounded `gpt-4o` review (eight-second deadline, no retries). A flagged repetition
gets one alternate-evidence planning attempt, one rewrite (12-second timeout),
and one recheck. A known repetitive
draft is not sent when that revision fails or remains repetitive; the reply
briefly asks for a more focused direction without spending new evidence. An
unavailable initial review leaves the existing draft and is marked not checked.
This is model-assisted quality control, not a proof of semantic uniqueness;
review and any revision add latency and provider usage. No review loop is allowed.

The profile retains at most 24 actual reply excerpts of up to 1,200 characters
each, beyond the normal recent-message cutoff. The default reply writer also
receives these earlier observations directly. Default selection distributes
exploration among supported technique families, instead of exhausting major
aspects before opening rulership or minor-aspect detail. Dispositor cycles are
canonicalized so different entry points and rotations count as one discovery;
coverage recognizes ordinary chain/cycle/loop wording as well as "dispositor".
Excerpts are
not a verified psychological profile or an unlimited memory. They are sent to
the existing OpenAI account with the computed candidate evidence; no birth date,
location, credentials or raw chart object are added by this planner. Reply text
itself may contain personal information. This is content planning, not activation
of the experimental semantic intent router. The router remains off by default.

Only techniques already represented in the computed architecture are supported.
This does not add new aspect calculations or additional rulership systems.
JEV's future role remains intent classification. The existing pipeline owns
evidence selection, coverage, chart facts, and reply generation; shadow proposals
cannot change this ledger or active routing.

## Experimental semantic routing (observation only)

The semantic adapter uses the existing OpenAI client. It is a prototype of the
role called “JEV” in earlier discussions; no external JEV package has been identified
or installed. It cannot control routing, write profile data, or advance coverage.

It is **off by default**. Only `SEMANTIC_ROUTING_MODE=shadow` enables observations;
other values, including `active`, keep it off. No `.env` changes are required to
run the application normally. When enabled, ambiguous requests are observed
asynchronously before the general-question gate. Existing deterministic decisions
and replies remain authoritative, and recognized facts, predictions, explicit
subjects, and chart-aspect selections are skipped.

Optional environment settings:

```text
SEMANTIC_ROUTING_MODE=shadow
SEMANTIC_SHADOW_MODEL=gpt-4o
SEMANTIC_SHADOW_TIMEOUT_MS=2500
SEMANTIC_SHADOW_MAX_CALLS=20
```

The call limit is per server process, not a currency budget; restart resets it.
The adapter allows one observation at a time, disables retries, and limits output
tokens. Calls in flight may still incur provider charges even when timed out.
The bounded input includes the message, up to ten short conversation entries,
validated subject/coverage and allowlisted chart identifiers. It excludes the raw
chart object and credentials configuration; message text may itself contain personal
details. Enabling shadow mode sends this additional context
to the existing OpenAI account. Console records contain comparison metadata,
not message text, history, evidence spans, or chart facts.

Proposals must match the request/chart token and the chart whitelist. Unsupported
subjects, malformed JSON, inconsistent fields, refusal, and timeout are discarded.
Subject choices are further limited to the validated current subject and an
independently parsed explicit subject. A relationship or career topic cannot
authorize a new house or planet. Whole-chart context uses `chart:whole` with
`CHART_ANALYSIS` intent, including clarification turns. Invalid observations
record a fixed reason code without logging the rejected content.
Even valid proposals are never applied. There is no active mode and no confidence
threshold that can override the current router. Profile-generation binding and
additional acceptance tests would be required before any future active adapter.

The observer also accepts a caller-owned `isCurrent()` check and optional abort
signal. It checks currency before spending a call and after the asynchronous
result; stale observations contain no proposal or action. Tests cover a profile
switch, a newer turn on the same chart, cancellation, and a failing guard.
This is an integration hook: the current server's observation-only call does
not supply browser lifecycle identity. An active adapter must wire that identity
and check it again immediately before applying any result.

For an explicit four-case **synthetic** live smoke evaluation:

```bash
node backend/evaluate_semantic_shadow.js --live
```

Without `--live`, that script makes no API calls. Its live evaluation has a
four-call cap and a ten-second timeout. This is a provider/schema smoke check,
not evidence of overall conversational quality. Keep evaluation data synthetic
unless separately authorized, and compare against held-out labeled examples
before considering any active rollout.

For the broader, pre-labeled synthetic set (28 cases including bypass controls):

```bash
node backend/evaluate_semantic_shadow.js --suite broad --live --output results.json
```

Omit `--live` for a zero-call dry run. The broader evaluator uses the same
general-question gate as the server, checks action and subject as well as output
validity, and reports deterministic bypasses separately. An unexpected skip is
a path/coverage failure, not a model classification error. The report records
one sample per case with a ten-second evaluation timeout; its latency fields
also count observations exceeding the application's default 2.5-second timeout.
Synthetic labels describe desired behavior and are not proof the adapter can
currently represent every case. Preserve failed runs before changing prompts
or labels, and use fresh cases to validate later improvements.

The separately labeled v2 sample is available with `--suite fresh` (11 cases).
The initial run matched eight of nine intended semantic cases and both bypass
controls. All eight model observations matched; one whole-chart continuation
was skipped by a deterministic guard. This small, single-sample result does not
establish readiness for active routing. The original broad labels remain
unchanged; their old whole-chart null-subject expectation predates `chart:whole`.
The skipped whole-chart continuation is covered by deterministic routing tests:
seven turns retain whole-chart intent beyond the rolling history cutoff.
Separate tests verify that coherent whole-chart history remains representable
in the shadow contract. These tests do not assess generated reply quality.

## Longer-conversation evaluation

`node backend/evaluate_conversation_progression.js` is a zero-call dry run.
Add `--live --base http://localhost:3006 --output results.json` to run 32 chat
requests (plus chip generation): two synthetic charts, both reading levels,
eight turns each. Use an isolated backend with both semantic modes off; the
evaluator verifies those modes through `/api/test`. Output paths must be new,
so failed baselines are preserved. Results include full synthetic replies.

Checks cover chart-bound state, retained and advancing evidence, clarification,
exact repeats, explicit planetary-sign claims, chips and the history cutoff.
Passing checks does not prove fresh meaning, factual completeness or natural
dialogue. The sign check only covers narrow, explicit placement statements.
Interpretations still require review. The initial scenarios combine timed/modern
and unknown-time/traditional settings; they are not a full factorial comparison.

## License

MIT
