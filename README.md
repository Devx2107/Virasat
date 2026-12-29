# Virasat · विरासत

**Live app:** https://virasat-23pt.onrender.com · [Demo Museum (`/`)](https://virasat-23pt.onrender.com/) · [Family Space (`/family`)](https://virasat-23pt.onrender.com/family) · [Verandah Dash (`/verandah-dash`)](https://virasat-23pt.onrender.com/verandah-dash) · [Sample Invite (`/invite/lahore-cloth-demo`)](https://virasat-23pt.onrender.com/invite/lahore-cloth-demo)

**Virasat (`विरासत`)** turns spoken family memories across 10 Indian languages into a shared, walkable pixel-art courtyard museum—built for the **Call Family More** track at the Sarvam Year-End Hackathon.

> **Demo vs. Private Family Space:** On `/` (the fictional demo museum), the **`Viewing as`** selector inside the left **`☰ Menu`** drawer simulates roles so anyone can test privacy filtering. For real personal accounts, use **`/family`** backed by Supabase Auth & Row-Level Security (RLS).

---

## Key Features

### 8 Connected Heritage Rooms & Living World
Rooms follow a natural journey across both the demo museum and signed-in **Family Space**:

**`Ghat` → `Station` → `Shop` → `Courtyard` → `Baithak` → `Rasoi` → `Chhat` → `Bagh`** (+ custom rooms via **`+ Add place`** with inline `×` delete)

- **Ghat:** Click the moonlit river to float clay diyas (30-min persistence) or climb into the **wooden boat** to sail with your selected avatar.
- **Station:** Passing express train with headlight beam and station heirlooms.
- **Shop:** Functional left & right archway gates leading straight to **Courtyard** and **Rasoi**.
- **Courtyard, Baithak, Rasoi, Chhat & Bagh:** Interactive rocking swing, steaming kettle wisps, marigold torans, drifting fireflies, and 6 selectable pixel-art family avatars (boy, girl, uncle, aunty, dada, dadi).
- **3 Eras (Sunlit default):** Warm **Sunlit** first impression, **Twilight**, and full-screen **1940s Black & White** cinema mode (monochrome filter, soft vignette, film dust).
- **In-Frame Weather & Festival Pill:** Toggle **Diwali lantern night** and **Monsoon rain** (3-layer slanted parallax rain, reflective puddles, ripples, soft lightning, and Rasoi window rain).

### Spaces Across Virasat
- **Courtyard Studio (`/`):** Record or type memories, auto-extract placeable objects with quote provenance, drag/recolor objects, propose custom 12×12 pixel art, attach photos, inspect **Active Evidence** cards (Mayura translation, Bulbul audio, Prism certainty bars), and generate private voice invitation links (`/invite/:token`).
- **Gather (`/gather`):** Consent-first bonfire hangout (animated clearing & sparks) where everything starts muted with recording off. Features a 60-second **Memory Rewind**, private 1:1 calls (persistent bottom-right dock), and **7-day AI curation drafts** where every speaker approves, declines, or trims their own segment.
- **Stories (`/stories`):** Continuous vertical timeline preserving differing family recollections side by side (with filter pills, sorting, neutral comparison, voting, and **Document AI** scanning for old letters & wedding invitations).
- **Capsules (`/capsules`):** Seal messages for a specific date, birthday at target age, or life milestone verified by trusted **Memory Guardians** (who never see sealed contents).
- **Family Space (`/family`):** Real-account private courtyard backed by Supabase Auth & RLS with all **8 rooms**, `+ Add place`, live presence, private voice/photo drafts with backup retry, atomic publish, Historian comparison, scoped search (`Ctrl+K`/`⌘K`), and unread **Inbox**.
- **Verandah Dash (`/verandah-dash`):** Native zero-dependency ES module port of our 3-lane twilight runner mini-game (`3,000m` 3-chapter Sprint + Endless Dash, Brass Diya shield/magnet, Ripe Mango 2× dash, combos up to `×5`, Assist mode, keyboard/swipe/touch controls, and `localStorage` best scores). Highlighted in the left **`☰ Menu`** sidebar (**`PLAY`** badge) and below the overview grids on `/` and `/family`.
- **Dadi Ji Guide & Easter Egg:** Persistent pixel-art half-body chatbot (holds Namaste pose when open, optional Groq fallback, typing animation, **Golden Dadi** upgrades, and a **Disco Party** Easter egg triggered from the Phosphor egg icon beside Volume).

---

## Sarvam AI Integrations

All AI requests are proxied server-side through `server.mjs` with rate limiting, origin checks, and strict CSP:

| Product / Model | Endpoint | Purpose |
|---|---|---|
| **Saaras v4** (`saaras:v4`) | `wss://api.sarvam.ai/speech-to-text-realtime/ws` & `/speech-to-text` | Live & recorded code-mixed STT across 10 Indian languages |
| **Sarvam 105B** (`sarvam-105b-conversations`) | `/v2/chat/completions` | Object/relation extraction, onboarding discovery parsing, neutral perspective comparison, Dadi Ji replies, bonfire prompts, and custom sprite proposals |
| **Sarvam Prism** (`sarvam-prism`) | `/v2/systemone` | Calibrated certainty/negation scoring & probability bars (**Agree / Conflict / Open question**) |
| **Dictate** (`dictate-v1`) | `/v2/dictate` | Cleans up family names, places, and regional words in recorded transcripts |
| **Embeddings** (`embeddinggemma-2`) | `/v2/embeddings` | Permission-filtered multilingual semantic search (`✦ AI` toggle) |
| **Mayura** | `/translate` | Translates memory excerpts across 10 Indian languages + English |
| **Bulbul** | `/text-to-speech` | Reads excerpts, translations, and questions aloud with preflight text sanitization |
| **Document AI** | `/doc-ai/v1/job/parse` | Parses PDF/PNG/JPEG invitations and letters into planned-date evidence |

---

## Quick Start

Requires **Node.js 18+**.

```bash
npm install
npm start
```

Open **`http://127.0.0.1:8784/`** (defaults to the warm **Sunlit** theme).

### Connect API Keys

- **Sarvam AI (required for live voice/AI):** Either open **`☰ Menu` → `Sarvam API key`** (local server holds it in memory only) and click **Test key**, or copy `.env.example` to `.env`, set `SARVAM_API_KEY=...`, and restart.
- **Groq (optional fallback for Dadi Ji chat):** Set `GROQ_API_KEY=...` (and optionally `GROQ_MODEL`, default `llama-3.3-70b-versatile`) in `.env` or your host dashboard.

---

## Hosting & Security

The server defaults to `HOST=127.0.0.1` for local use. On a host (Render blueprint `render.yaml` and `Dockerfile` are included), configure:

- `SARVAM_API_KEY` — server-side secret only (never exposed to clients)
- `GROQ_API_KEY` / `GROQ_MODEL` — optional fallback for Dadi Ji chat
- `HOST=0.0.0.0` and `PORT` (typically injected by the host)
- `ALLOWED_ORIGINS=https://your-domain.example` — comma-separated allowed browser origins for POSTs & WebSockets
- `TRUST_PROXY=true` — reads client IP behind reverse proxies for rate limiting
- `RATE_LIMIT_PER_MIN=30` — per-IP cap on AI endpoints (`HTTP 429` with `Retry-After`)
- `ALLOW_RUNTIME_KEY_EDIT=false` — automatic default on non-loopback hosts
- `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` — optional override for your own Supabase project (publishable/anon key only; service-role/secret keys are rejected)
- Health check: `GET /api/health`

Security headers include strict `Content-Security-Policy` (`script-src 'self'`, inline Phosphor SVGs, no external icon CDNs), `COOP`, `Permissions-Policy`, `X-DNS-Prefetch-Control: off`, `HSTS` (non-loopback), bounded rate-limit buckets, Slowloris timeouts, graceful `SIGTERM`/`SIGINT` shutdown, and allowlisted routes for `/assets/verandah-dash/*`.

> **Persistence:** Demo data lives in `data/` (gitignored, single-process JSON store). Real accounts and memories in `/family` live in Supabase.

---

## Supabase Family Space Setup

Migrations in `supabase/migrations/` run in order through `202612290019_family_publish_retry.sql` (already applied on the hosted Virasat project). Key capabilities:
- Private & family RLS policies, member removal, family deletion, and 7-day one-use invitation codes
- Atomic publish with retry protection, voice/photo attachments, and private cloud drafts with explicit backup consent
- Question invitations with voice replies, live DB event reloads, unread Inbox notifications, and scoped cross-family search

---

## Tests

```bash
npm test
```

Runs **94 Node tests** covering store/permission isolation, HTTP/WS/CSP hardening, Sarvam request formatting, Supabase config guards, pagination/draft ordering, atomic publish, keyboard/drawer focus guards, WCAG AA contrast across all 3 themes, and shared shell routes. `test/family-workflow-db.sql` validates the PostgreSQL migrations and RLS policies in isolation.

---

## Project Structure

```text
server.mjs               HTTP/WebSocket server, Sarvam & Groq proxies, strict CSP, allowlisted routes
store.mjs                Local demo store (data/), 8-room journey order, permissions, stories, capsules, gather
public/
  index.html, app.js     Demo courtyard stage, 3-tab Studio (Journal, Guide, Invite), evidence cards
  gather.html, gather.js Bonfire clearing, consent-first voice, 60s rewind, 7-day curation drafts
  stories.html, stories.js Continuous timeline, filter pills, 105B/Prism comparison, Document AI
  capsules.html, capsules.js Sealed capsules & Memory Guardian verification
  family.html, family.js, family-*.js  Real-account Supabase courtyard (8 rooms, drafts, live, Inbox)
  verandah-dash.*, assets/verandah-dash/  Native ES module runner mini-game & deduplicated sprites/BGM
  invite.html, invite.js Standalone private voice invitation reply page
  shell.css, shell.js    Shared two-tier header, sidebar, 3 WCAG AA themes, search, weather pill, footer
  icons.js               Official MIT Phosphor Icons (regular weight, inline SVG)
  world.js               Pixel-art engine for all 8 rooms, boat, diyas, rain, Diwali, lighting & avatars
  dadi.js                Dadi Ji guide chatbot, Namaste pose, Golden Dadi & Disco Party Easter egg
  characters.js          6-character pixel-art avatar picker
  model.js, pixel-art.js Placement rules, doorway clearance & custom sprite sanitizer
  mic.js, pcm.js         16 kHz AudioWorklet PCM streaming capture & replay buffer
  languages.js           10 Indian languages + English & Bulbul preflight text sanitizer
supabase/migrations/     PostgreSQL schema & RLS migrations (0001–0019)
test/                    Node unit/integration test suite + SQL RLS verification
```
