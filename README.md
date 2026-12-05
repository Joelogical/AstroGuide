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
Even valid proposals are never applied. There is no active mode and no confidence
threshold that can override the current router. Profile-generation binding and
additional acceptance tests would be required before any future active adapter.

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

## License

MIT
