# Virasat · विरासत

**Live app:** https://virasat-23pt.onrender.com (Demo museum at `/` · Real-account family space at [`/family`](https://virasat-23pt.onrender.com/family) · Sample invite at [`/invite/lahore-cloth-demo`](https://virasat-23pt.onrender.com/invite/lahore-cloth-demo))

Virasat helps families discover stories in each other’s voices and find a reason to call again. Built for the **Call Family More** track at the Sarvam Year-End Hackathon.

The local prototype turns spoken memories into a multiplayer pixel-art museum: an ancestral courtyard, a neighbourhood station, and destinations from the family’s history (starting with a fabric shop in Lahore).

**Demo privacy:** The family members in the `Viewing as` selector (inside the left `☰ Menu` drawer) are simulated identities. Anyone with access to the demo server can select any of them, including the owner of a private memory. Permission filtering demonstrates the intended experience using fictional or consented demo material and does not authenticate real people. The separate [`/family`](https://virasat-23pt.onrender.com/family) space provides real Supabase Auth accounts.

## Real-account family space

Open `/family` for real-account family courtyards. Create a family or join with a seven-day, one-use code or an invitation addressed to your Virasat account. In the family library, memories, voice and photos share the audience chosen by their author. Family search covers memories, private and shared investigations you can access, questions, approved discoveries and people. Use **All my families** to expand the search. The Inbox tracks invitations, replies to your questions and newly approved shared discoveries. The museum at `/` is the fictional demo. Use `/family` for personal material.

Apply the Supabase migrations in order through `202612290019_family_publish_retry.sql` before deploying the updated family page. Migration 0018 fixes member removal and family deletion. Migration 0019 checks that a retried publish request matches the version already saved.

The initial database setup is in `supabase/migrations/202612260001_family_space.sql`. Virasat's hosted project predates parts of the CLI migration history because earlier migrations were applied through the SQL editor. The family database uses row-level security and is separate from the demo data. For another Supabase project, set both `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the local `.env` or the server environment. Server environment values take precedence. The browser and backend use the same project. Supply a publishable or legacy anon key. With both variables unset, the app uses the hosted Virasat project.

Memories are stored in `data/` on the machine running the server. The server is designed for one process at a time. Back up that directory before moving or updating an installation.

## Sarvam AI features

- **Saaras v4 (`wss://api.sarvam.ai/speech-to-text-realtime/ws`)** — streaming multilingual & code-mixed speech recognition (`language_code=auto`, `mode=codemix`) for Hindi, Hinglish, English, Punjabi, and more.
- **Sarvam 105B (`sarvam-105b-conversations`, `POST /v2/chat/completions`)** — extracts courtyard objects, relationships, attributes, negations, self-corrections, uncertainty flags, and follow-up clarifying questions and powers conversational first-discovery onboarding.
- **Mayura v1 (`POST /translate`)** — translates excerpts alongside the speaker’s original words. The evidence card offers 10 Indian languages and English.
- **Bulbul v3 (`POST /text-to-speech`)** — reads original excerpts or the selected translation aloud in supported languages, with a preflight sanitizer (`cleanSpeechText` in `public/languages.js`) that strips provenance brackets and markup before synthesis.
- **Document AI (`POST /doc-ai/v1/job/parse`)** — parses uploaded wedding invitations, letters, or scans (PDF/PNG/JPEG) inside `Stories`, labeling any extracted date as a **planned date (from document)** without overwriting relatives’ spoken accounts.
- **Sarvam Prism (`sarvam-prism`, `POST /v2/systemone`)** — returns calibrated probability bars (**Agree / Conflict / Open question**) alongside Sarvam 105B when comparing family accounts, plus a `POST /api/prism/check` certainty/negation endpoint.
- **Dictate (`dictate-v1`, `POST /v2/dictate`)** — cleans up recorded draft clips with a custom family vocabulary (relatives, nicknames, courtyard heirloom words, and city names) and reports applied corrections.
- **Token Factory Embeddings (`embeddinggemma-2`, `POST /v2/embeddings`)** — powers optional multilingual semantic search across accessible memories and stories (toggle **`✨`** in the header search bar, strictly permission-filtered before scoring).
- **Hybrid pixel art (`POST /api/art/propose`)** — proposes palette-constrained, transparent-edge 12×12 pixel sprites for unfamiliar objects (like a vintage radio or sewing box) with storyteller preview before replacing the labelled marker.

## Quick start

### Live family courtyard

The hosted project has migrations through `202612290019`. For a new Supabase project, apply the repository migrations in order. Members see anonymous avatars and receive changes through database events checked against current membership and memory visibility. Family-visible memory changes trigger a content-free revision, followed by an access-checked reload; edits in progress defer the reload. The family creator can remove members by member ID. Removal blocks new database reads and change events once committed; the removed person's UI checks its membership every three seconds. Previously seen data cannot be recalled. Old private-presence connections must be disconnected or expire before claiming immediate live revocation across all clients, because their earlier channel authorization may be cached. The hosted demo and `/family` space are live on Render.

Requires Node.js 18+ and the dependencies in package.json.

```bash
npm install
npm start
```

Open `http://127.0.0.1:8784/` in a desktop browser.

### Connect your Sarvam API key

Either:
- Open the left **`☰ Menu`** drawer, click **⚙ Sarvam API key**, paste your key, and click **Connect** (kept in memory on the local server only), then **Test key** to verify live access to `sarvam-105b-conversations`; or
- Copy `.env.example` to `.env`, set `SARVAM_API_KEY=...`, and restart `npm start`.

## Hosting safely

The server defaults to `HOST=127.0.0.1` for local use. Before putting Virasat online, configure these environment variables on your host (see `.env.example`):

- `SARVAM_API_KEY` — server-side secret only (never exposed to the browser)
- `HOST=0.0.0.0` and `PORT` (provided by most hosts)
- `ALLOWED_ORIGINS=https://your-domain.example` — comma-separated list of permitted browser origins for POSTs and WebSockets
- `TRUST_PROXY=true` — when running behind a reverse proxy so per-IP rate limiting reads the client IP
- `RATE_LIMIT_PER_MIN=30` — per-IP cap on Sarvam-backed endpoints (`HTTP 429` with `Retry-After`)
- `ALLOW_RUNTIME_KEY_EDIT=false` — automatic default when `HOST` is non-loopback; prevents visitors from replacing or clearing the server key
- Health check endpoint: `GET /api/health`

Ready-to-use deployment files are included: `render.yaml` (Render Web Service blueprint) and `Dockerfile` / `.dockerignore` (works on Fly.io, Railway, or any container host). Set `SARVAM_API_KEY` and `ALLOWED_ORIGINS` in the host dashboard — never in code or `.env` commits. Note that local demo data in `data/` is ephemeral on free hosts unless you mount a persistent disk; real accounts and memories in `/family` are stored in Supabase.

## Tests

```bash
npm test
```

The Node suite covers backend routes, local Supabase configuration, keyboard navigation, theme contrast, pagination, draft write ordering, and atomic publication. `test/family-workflow-db.sql` checks the family migrations in an isolated PostgreSQL database with synthetic accounts. It exercises consent, stale edits, rollback, draft cleanup, scope changes, withdrawn content, and unread state.

## Demo walkthroughs

See **[DEMO_SCRIPT.md](DEMO_SCRIPT.md)** for the full 60–75s judge recording script matching the redesigned UI, themes, and typography.

### 1. Voice-to-world (Checkpoint 2)
1. Click **Try sample** below the courtyard (or **Record memory** inside **Open Studio → Journal**).
2. Say `"आँगन में नीम का पेड़ था। उसके नीचे एक पुरानी लाल चारपाई थी।"` — watch the transcript and translucent labeled preview appear over the clouds.
3. Try dragging an object (including toward the doorway/gate to see the clear-spot suggestion), recolouring it, using **Undo**, replaying draft audio, and clicking **Confirm**.
4. Walk with `WASD` / arrow keys (or touch D-pad / tap on mobile) to the gold clue markers. Local clouds part with a warm settle glow. Press **`E`** (`Inspect nearby`) near a revealed object to open **Active Evidence** (exact quote, speech vs storyteller edit tags, **Translate**, **Listen**, **Check certainty**, owner-only audience & withdraw).

### 2. Persistent multiplayer & permissions
- Open a second tab at `https://virasat-23pt.onrender.com/?as=dadi` (or switch **Viewing as** inside the left **`☰ Menu`** drawer) to see both relatives walking in the courtyard with live proximity awareness.
- Switch to **Mausi · Invited guest** to verify private memories (`Nana’s brass lantern`), family heirlooms, and family-only destinations (`Lahore`) disappear completely with no leaked clues or cloud gaps.
- Confirm or withdraw a memory as its owner to watch connected browsers rebuild live and restore clouds where the last evidence disappears.

### 3. The Ancestral Home journey
- **Station & Lahore**: Walk out the open gate (or click **Station** → **Lahore**) to explore the imagined fabric shop lane (`Blue cloth bolt`, `Shop lantern`).
- **Guide (First Discovery)**: Click **Try “Mum said Nana might have had a shop in Lahore.” ↗** to see `Mum` preserved as source, `Nana` as subject, `shop in Lahore` as unconfirmed memory, and turn the follow-up into an invite link.
- **Gather (Bonfire & 7-day curation)**: Toggle consent, recording modes (`Off / Solo story / Memory rewind / Group + AI`), private calls beside the bonfire, and review/decline clips in `Evening bonfire chat · Courtyard stories` (revisions reset approvals and keep the original 7-day expiry).
- **Stories (Two homes, 1965–1966)**: View the neutral question first, separate speaker-credited accounts (`Dadi · 1965 · Delhi`, `Papa · 1966 · Amritsar`), endorse/dispute/leave open, and add perspectives without overwriting.
- **Capsules & Memory Guardian**: As **Ananya**, Dada’s Graduation capsule is sealed. As **Papa**, only `Confirm Graduation` appears with zero access to the secret contents. As **Dada**, you can cancel or modify pending releases (invalidating old confirmation links).
- **Voice Invitations**: Open `/invite/lahore-cloth-demo` in a second browser to reply without installing an app or seeing the rest of the museum.

## Project structure

- `server.mjs` — HTTP server, Sarvam proxies (`saaras:v4`, `sarvam-105b-conversations`, `mayura:v1`, `bulbul:v3`), permission-gated audio & photo routes, rate limiting, hosting origin checks, `/api/health`, and `/api/world-ws` multiplayer WebSocket.
- `store.mjs` — persistent local JSON store (`data/`, gitignored) with permission filtering, migrations, capsules, stories, onboarding, gathering, and 7-day curation drafts.
- `public/model.js` — object catalog, placement, doorway/gate protection, clear-spot search, relation resolution.
- `public/world.js` — pixel-art renderer for **Courtyard**, **Station**, and **Lahore**, animated clouds/reveal/bonfire/clothesline, and remote multiplayer avatars.
- `public/shell.css` & `public/shell.js` — shared heritage navbar, left **`☰ Menu`** drawer, semantic color tokens across 3 WCAG AA era themes (`Twilight`, `1940s`, true light `Sunlit`), typography (`Newsreader`, `Instrument Sans`, `Tiro Devanagari Hindi`, `Noto Sans Devanagari`, `IBM Plex Mono`), semantic search, and footer.
- `public/app.js`, `public/gather.js`, `public/stories.js`, `public/capsules.js` — courtyard state & 3-tab Studio (`Journal`, `Guide`, `Invite`), plus dedicated `/gather`, `/stories`, and `/capsules` pages.
- `public/family.js`, `public/family-world.js`, `public/family-drafts.js`, `public/family-save.js`, `public/family-live.js` — real-account Supabase family courtyard, private drafts, atomic publication, search, inbox, and live presence.
- `public/mic.js` & `public/pcm.js` — AudioWorklet 16 kHz PCM streaming capture with WAV replay buffer and mic recovery.
- `public/invite.html` & `public/invite.js` — standalone private voice-invitation reply page.

## Family question invitations

All migrations through `202612290017_family_inbox.sql` are applied on the hosted project. From an owned investigation choose **Ask family a question**, review it, and explicitly share it with the family. Copy the question link to a relative who has signed in and joined that family. Their text reply is saved as their family-visible memory. The asker can add it to the investigation and compare again; this clears the old AI result and stops any previously shared source selection so it can be reviewed again. Closing a question leaves the replies as memories. Question links are not family membership invitations. For a voice reply, record and review it in your tab, optionally transcribe it with Saaras, then explicitly share the recording and transcript with the family. Playback uses the same memory access rules; audio and transcript are saved together by migration 202612280009_family_voice_replies.sql. Questions can be read aloud with Bulbul in the chosen voice language (this does not translate them). The hosted two-account test verified text replies and unread notifications for the question author.

An author can also attach an existing voice memory to a family question. Confirming shares both its audio and transcript with the family; migration 202612280010_attach_voice_reply.sql applies that visibility change and the link atomically.

## Real voice discoveries

From **Record a story**, capture up to 30 seconds, pause or resume, and listen back in the recording studio. Enter or correct the transcript. **Transcribe with Sarvam** sends the audio after you request it. **Create private discovery preview** sends the transcript after confirmation and opens a private canvas with the proposed object. Review its type, label, colour and location, then select **Approve discovery for this memory**. Continue to the audience and save. The recording, attachments and approved discovery become available together. The approval applies to the reviewed transcript and is cleared if you edit it in the studio. You can also preview a discovery from an existing voice memory. Editing a published transcript or removing its recording removes the approval.

### Private drafts and backup

In **Add Memory → Private drafts**, choose whether to back up finished recordings automatically. Text saves privately as you type. A failed backup leaves the recording in the current tab and offers a retry. A draft edited in another session can be saved as a new private draft, keeping both versions. Photos stay in the tab until publication. A successful save removes the matching draft and backed-up audio in the same transaction. A retake from an already backed-up recording starts a separate draft, so the older take remains available in **Saved drafts**. Disabling backup stops future uploads. To remove an existing backup, delete its private draft.

Use **Load older drafts** to find earlier saves. If publishing is interrupted, **Return to editor** works offline. Saving again uses the same request. If an earlier version reached the library, the editor keeps your newer changes as a private draft.

The Memories and Investigate panels have controls for older memories, questions, and replies. A shared question link opens its thread when followed. Subsequent updates refresh the thread without moving you away from your current tab.

### Find family activity

Use **Search** or `Ctrl+K` / `⌘K`, then use the arrow keys to move through results. Search opens the matching memory, discovery, question, investigation or person after checking access again. The desktop sidebar stays docked when you choose a family shortcut. In Family Tools, the arrow keys move between tabs. From discovery evidence, **Go to source memory** opens the library and **Back to discovery** returns to the evidence. The Inbox keeps unread state across sessions and refreshes its visible list while open. Relatives can accept addressed invitations there, and refreshed results reflect changes in access.

The hosted Chromium walkthrough used two disposable Supabase accounts and synthetic speech sent to live Saaras and Sarvam 105B. It verified invitation acceptance, consent and backup retry, conflict recovery, restored audio, the private preview, publication and draft cleanup, discovery navigation, scoped search, live Historian comparison, reply notifications and permission changes after withdrawal.
