# Virasat · 60–75s Updated Demo Script (Redesigned UI)

**Live app:** https://virasat-23pt.onrender.com/
**Target journey:**
**Courtyard-first hero & themes → place & reveal a memory → 10 languages, Bulbul & Prism → Stories & Document AI → private voice invite → privacy proof & real `/family` space.**

---

## Setup (30 seconds before recording)
1. Open **https://virasat-23pt.onrender.com/** at **`1440×900`** (warm up 30s ahead if Render was sleeping).
2. Open the left **`☰ Menu`** drawer once to confirm **`● Voice ready`** (if recording locally with your own key, click **`⚙ Sarvam API key`** there), then close the drawer so the courtyard opens calm and uncluttered.
3. Keep one **empty incognito window** ready beside Chrome for **`/invite/lahore-cloth-demo`** (or a newly created invite link).
4. Optional: keep your mic enabled if you want to speak the Hindi/Hinglish line live. Turn off desktop notifications.

---

## Timeline + Exact Clicks + Voiceover

### 0:00–0:10 · Calm courtyard hero, themes & crisp typography
- **Show:** Land on **`/`** — full-width slate-dusk **Twilight** courtyard (`Courtyard Studio` collapsed by default). Show the lighter courtyard wash, sky-blue veranda shutters, `Sewing box`, `Vintage radio`, fireflies, and bonfire.
- **Click:** Briefly toggle **`1940s`** (archival sepia) → **`Sunlit`** (true warm-ivory light mode) → back to **`Twilight`** (or record the whole demo in **Sunlit** if you want the bright editorial look!).
- **Say:** *"This is Virasat — a family memory courtyard built for the Call Family More track. Instead of crowding every tool on one screen, the courtyard sits front and center, with dedicated pages along the top for Gather, Stories, Capsules, and real Family accounts — and you can flip between Twilight, 1940s sepia, and a light Sunlit theme."*

### 0:10–0:24 · Place, drag & reveal a memory
- **Click:** **`Try sample`** right below the canvas *(or click **`Record memory`**, speak `आँगन में नीम का पेड़ था। उसके नीचे एक पुरानी लाल चारपाई थी।`, and optionally click **`Clean names & words`** for **Sarvam Dictate**).*
- **Show:** The **`Courtyard Studio`** drawer opens neatly beside the diorama (notice both the top button and the bottom pill sync to **`Close Studio`**). Preview the translucent **neem tree + red charpai**, drag an object slightly (mention doorway/gate protection), click **`Confirm`**.
- **Click:** Walk toward the clue markers with **`W A S D`** (or tap / mobile D-pad) and press **`E`** (`Inspect nearby`) to open **Active Evidence**.
- **Say:** *"Speak or type a memory in Hindi, Hinglish, or English — Saaras v4 transcribes it and Sarvam 105B places a labeled preview you can drag and correct before saving. Then you walk up to the clues to reveal each memory."*

### 0:24–0:35 · 10 languages, Bulbul playback, Prism & versions
- **Click:** Inside **Active Evidence**, choose a language in **`Read in`** → click **`Translate`** (**Mayura v1**), **`Listen`** (**Bulbul v3**), and **`Check certainty`** (**Sarvam Prism**).
- **Click:** Switch sub-view to **`Memories & Photos`** → **`Veranda shutters`** to show **`Remembered versions`** (`Dadi: blue`).
- **Say:** *"Every memory keeps its original words alongside translations across 10 Indian languages, reads aloud with Bulbul v3, checks recall certainty with Prism, and preserves differing versions — like two relatives remembering different shutter colors."*

### 0:35–0:47 · Semantic search, Stories & Document AI
- **Click:** In the top-right search bar, click **`✨`** and type **`blue cloth`** (**EmbeddingGemma 2**, permission-filtered before scoring).
- **Click:** Open **`Stories`** in the top navbar → click **`Compare accounts`** on **`Two homes, 1965–1966`** (**Sarvam 105B + Prism** probability bars).
- **Click:** Scroll to **`February 1978 · exact date disputed`** → **`Try sample 1978 invite`** (**Sarvam Document AI**, labels `12 February 1978` strictly as **Planned date** without overwriting spoken accounts).
- **Say:** *"Multilingual semantic search finds memories by meaning. In Stories, Sarvam 105B and Prism compare differing recollections without picking a winner, and Document AI scans old invitations as planned dates — never overwriting a relative's voice."*

### 0:47–0:59 · Ask a relative & private receipt link
- **Click:** Return to **`Courtyard`** → scroll to **`Guided first walk`** → **`3 · Follow a clue`** (opens **`Guide`** tab). Click **`Try “Mum said Nana might have had a shop in Lahore.” ↗`** → show `Mum` as source, `Nana` as subject, shop marked unconfirmed.
- **Click:** **`Ask via link`** → open the generated link (or **`/invite/lahore-cloth-demo`**) in the **incognito window**. Notice the visitor's chosen theme (`Twilight` / `Sunlit` / `1940s`) persists, the 3-step strip stays simple, audience defaults to **private-first**, and sending returns a **private receipt link** with **`Withdraw my reply`**.
- **Say:** *"When a memory has a gap, Virasat turns it into a one-link voice question. Relatives reply with zero app install, keep control over who hears it, and get a private receipt link to withdraw any time."*

### 0:59–1:12 · Privacy proof & real `/family` space
- **Click:** Back on the museum, open the left **`☰ Menu`** drawer → switch **`Viewing as`** to **`Mausi · Invited guest`** (private lantern, heirlooms, and `Lahore` disappear completely — zero leaked clues or cloud gaps).
- **Click:** Close with **`Family space`** (`/family`) in the navbar (or **`Open your family space ↗`**). Briefly highlight **`Gather`** (`/gather`: consent-first bonfire + 60s rewind + 7-day curation) and **`Capsules`** (`/capsules`: milestone guardian with zero access to contents) if you have 5 extra seconds.
- **Say:** *"Guests never see private memories or unshared rooms — not even in search. And when you're ready for real family stories, `/family` runs on Supabase Auth and Row-Level Security with voice memories, photo attachments, and live presence. Family search, private recording review and an inbox make it easier to pick up the next story. That's Virasat — turning stories into a reason to call home."*

---

## Family space walkthrough · 45–60 seconds

Use two demo accounts in a staging family. Apply migrations through `202612290018_family_access_lifecycle.sql` and connect a Sarvam key before recording the live service. Use a synthetic story and a fresh recording.

| Time | On screen | Voiceover |
| --- | --- | --- |
| 0:00–0:10 | From **Add Memory → Private drafts**, choose automatic backup. Open **Record a story**, then start, pause briefly and finish a short story about a mango tree. | “I chose to back up finished takes to my private drafts. I can listen before I share anything.” |
| 0:10–0:25 | Play the take, transcribe it, and correct a word. Open **Create private discovery preview**, adjust the label or position, then approve it for this memory. | “I review the transcript and decide how the story appears in our courtyard.” |
| 0:25–0:37 | Continue to the audience, select **This family**, then save. Show **Saved drafts** after publication. | “The family gets the reviewed recording and discovery together. The private draft clears after the save.” |
| 0:37–0:52 | On the second account, open **Inbox** and select the unread discovery. Choose **Go to source memory**, then **Back to discovery**. Search for the story with `Ctrl+K` or `⌘K`. | “A relative can open the discovery from their inbox, trace it to the original story, or find it again through search.” |

To include an invitation, send one from **Circle & Invites** to the second demo account and accept it from that account’s Inbox before the recording segment. For a replies segment, share a family question, submit a reply on the second account, and reopen the question from the asker’s Inbox.

## Quick Recording Tips
- **Best theme to record in:** **Twilight** shows off the glowing diorama lanterns; **Sunlit** (`afternoon`) shows off the warm-ivory museum aesthetic & `Newsreader` typography — switching once at `0:05` lets judges see both!
- **One quick scroll tip:** On `1440×900`, the **`Courtyard Studio`** drawer sits cleanly side-by-side with the canvas. Close it before switching to **`Stories`** or **`/family`** so every frame stays airy.
- **Reset before recording:** If you saved extra demo memories during rehearsal, switch to a clean browser/data session or stick to `Try sample` + `Discard` at the end.
