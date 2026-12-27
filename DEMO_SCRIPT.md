# Virasat · 60-Second Judge Demo Script

Target journey:
**Try a sample memory → explore the courtyard → discover a question → invite a relative → receive their perspective.**

## Setup (30 seconds before recording)
1. Open **https://virasat-23pt.onrender.com/** at `1440×900` (warm up 30s ahead if Render free tier was sleeping; verify `● Sarvam ready`). Or run locally with `npm start` and `http://127.0.0.1:8784/`.
2. Keep notifications off and microphone enabled if recording your own voice.

## Timeline (60 seconds)

- **0:00–0:10 · Hook & first impression**
  Show the twilight courtyard with fairy lights, fireflies, bonfire, and the **5-step guided journey bar**. Point out the clear split: **Demo museum (fictional)** vs **Use real Family space ↗** (`/family`, Supabase auth + RLS + invite revocation).
- **0:10–0:22 · Try a memory (Steps 1 → 2)**
  Click **1 · Try sample** (or click **Record a memory** and speak `नीम के पेड़ के नीचे लाल चारपाई थी।`, plus optional **Clean with Dictate** family-vocabulary pass). Preview the translucent **neem tree + red charpai** (or **Propose pixel art** for unfamiliar objects), click **Confirm**, walk left with `WASD` to part the clouds, and press **`E`** to open the Evidence card.
- **0:22–0:32 · Languages, Historian, Prism & Document AI**
  Translate with **Mayura v1** (10 Indian languages + English), click **Listen (Bulbul)** (`bulbul:v3`), and **Check claim (Prism)**. Open **Stories** → click **Compare (105B + Prism)** to show calibrated probability bars, toggle **✨** semantic search (`EmbeddingGemma 2`), then inside **`February 1978 · exact date disputed`** click **Try sample 1978 invite** (**Sarvam Document AI**, ~1.5s) labeling `12 February 1978` as a **planned date**.
- **0:32–0:44 · Discover a question & invite (Steps 3 → 4)**
  Click **3 · Find question** (`Guide` → `"Mum said Nana might have had a shop in Lahore."` keeps `Mum` as source, `Nana` as subject, `shop in Lahore` as unconfirmed memory). Click **Ask via link** → **Open invite ↗**.
- **0:44–0:54 · Receive their perspective (Step 5)**
  In the standalone `/invite/:token` tab (notice the rest of the museum stays hidden!), send a short reply, see the optional **Sarvam 105B** follow-up question in the same language, and switch back to the museum tab where the reply lands live and **Journey complete!** lights up.
- **0:54–1:00 · Privacy proof & close**
  Switch **Demo as** to **Mausi (guest)** to confirm private clues and `Lahore` disappear completely (and mention `/family` for real Supabase accounts with Row-Level Security and member removal).
