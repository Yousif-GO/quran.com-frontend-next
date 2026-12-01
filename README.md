<br />
<p align="center">
  <a href="https://quranai.live">
    <img src="public/logo.png" alt="QuranAI.live Logo" width="80" height="80">
  </a>

  <h1 align="center">QuranAI.live — Interactive On-Device Quran Memorization &amp; Live Recitation</h1>

  <p align="center">
    A free, non-profit, 100% private web application bringing <strong>Sheikh–Student Listen &amp; Repeat</strong>,
    <strong>Kids Mode (Progress Islands)</strong>, <strong>Live Recitation (Tasmee&apos;)</strong>, and
    <strong>Spaced-Repetition Flashcards</strong> directly to your browser — built with deep gratitude upon the open-source
    <a href="https://quran.com">Quran.com</a> (<a href="https://github.com/quran/quran.com-frontend-next">quran/quran.com-frontend-next</a>) frontend.
    <br />
    <br />
    <a href="https://quranai.live">Visit QuranAI.live</a>
    ·
    <a href="https://github.com/Yousif-GO/quran.com-frontend-next/issues">Report Bug / Contact</a>
    ·
    <a href="https://github.com/Yousif-GO/quran-teacher">Android Companion (Quran Teacher)</a>
    ·
    <a href="https://huggingface.co/yousifgamalo/quran-asr-onnx">Open Quran ASR ONNX Models</a>
  </p>
</p>

## Key Features

- **Kids Mode Default Front Page (`/` & `/kids`) — Crescent Island & Progress Islands:**
  - Opens directly into the ad-free, distraction-free interactive 30-Juz archipelago (*Juz 'Amma*, *Juz 29*, and *All 30 Juz Seas*) with 3D stepping-stone islands, Diamond/Gold/Silver medallions, Milestone Gates, animated Explorer Boat, Welcome-Back Sea Ribbon, and Island Launch Sheet.
  - **Rewards Vault** with learner ranks (*Little Sprout → Master Hafiz*), stars, streaks, and medallion filters.
  - **My Space** with editable local-only learner profile, teacher reciter selection (**Sheikh Al-Husary Muallim** & **Sheikh Al-Minshawi Teacher & Kids**), pass threshold (`70/80/90%`), Ayah/Surah repeats (`1×–10×`), Repeat-From-First-Mistake, Offline AI Models cache manager, and **Per-Surah Tricky-Word Analytics** with `0.75×` Slow-Mo Sheikh word replay.
- **Normal Mode Quran Reader (`/quran` & `/[chapterId]`) — Memorization & Live Recitation (*Tasmee'*):**
  - Clean Quran reading with in-place Mushaf word hiding (`opacity: 0`, Tajweed V4 COLR-safe) preserving `﴿١﴾` Ayah end medallions across all **5 Reveal Modes**: *Word by Word*, *Single Word*, *Word Window*, *Full Ayah*, and *Single Word Tajweed*, plus Memorization Range Repetition.
  - **Live Recitation (*Tasmee'*)** armed in `READY` state with a calm matte dark microphone housing whose glyph glows emerald on live voice activity, streaming 100% locally in-browser via ONNX Runtime Web WASM (`fastconformer_quran_streaming_int8.onnx`).
- **Interactive Listen & Repeat Memorization Classroom (`/kids/lesson`):**
  - Mimics a real *halaqah* memorization session: Sheikh natural *waqf* phrase playback (`everyayah.com`) → optional Minshawi children chorus → child recitation with `220 ms` speaker-drain guard + live streaming reveal + VAD waveform → full-utterance ONNX grading (`fastconformer_quran_int8.onnx`) with word-level feedback pills (`✓`, `حركة`, `خطأ`, `نسيان`), tap-any-word `0.75×` Slow-Mo replay, and Repeat-From-First-Mistake retry.
  - Also supports **Recite & Reveal** (*Tasmee'*) mode for stress-free blank-to-revealed recitation.
- **Spaced-Repetition Memory Flashcards (`/flashcards`):**
  - Supports both **Quran Ayah Ranges** and **Custom Text** (Hadith/Matn/Du'a), 12-step SRS intervals (`20 min → 360 days`), incremental reveal, and 1-click jump into Hidden Mushaf mode.

## 100% On-Device Privacy & Open AI Models

- **Zero Cloud Audio Upload:** Microphone audio is processed **100% locally inside your browser** via a dedicated Web Worker running `onnxruntime-web` WASM. Raw audio frames stay in volatile browser memory during the active turn and are immediately discarded — no voice recording, voiceprint, or transcript is ever sent to any server.
- **Child-Safe Local Storage:** Learner profile, stars, streaks, medallions, tricky-word analytics, and flashcards are stored exclusively in browser `localStorage` and the browser Cache API.
- **Open & Free Models (`CC-BY-NC-4.0`):** Hosted publicly on Hugging Face at [yousifgamalo/quran-asr-onnx](https://huggingface.co/yousifgamalo/quran-asr-onnx) — FastConformer CTC/RNNT models fine-tuned on **99,782 dual-decoder consensus-curated 16 kHz Quran clips** (`4.72%` offline CTC WER / `2.99%` RNNT WER, `32.6×` real-time strictly-causal streaming).

## Running Locally

- Node.js `18.x` and Yarn `1.x`
- Install dependencies (automatically copies ONNX Runtime Web WASM binaries to `public/onnx/`):
  ```bash
  yarn install
  ```
- Start the development server:
  ```bash
  yarn dev
  ```
- Open `http://localhost:3000` (works out of the box with public `api.qurancdn.com` fallback — no private API keys required!).
- Run QuranAI engine unit tests:
  ```bash
  yarn vitest run src/quranai/quranai.test.ts
  ```

## Deploying to `quranai.live`

1. Connect [Yousif-GO/quran.com-frontend-next](https://github.com/Yousif-GO/quran.com-frontend-next) to Vercel (or self-host via `yarn build && yarn start` with Node 18 and `NODE_OPTIONS=--max-old-space-size=4096`).
2. Attach custom domain **`quranai.live`** (and optional `www.quranai.live`).
3. Optional environment variables:
   - `NEXT_PUBLIC_SITE_URL=https://quranai.live`
   - `NEXT_PUBLIC_VERCEL_ENV=production`
   - `NEXT_PUBLIC_VERCEL_URL=quranai.live`
   - `NEXT_PUBLIC_API_GATEWAY_URL` (optional; defaults cleanly to public `https://api.qurancdn.com` when omitted).

## Credits & Attribution

- **Quran.com & Quran Foundation:** Built with deep gratitude upon [quran/quran.com-frontend-next](https://github.com/quran/quran.com-frontend-next) and the [Quran.com](https://quran.com) / [Quran Foundation](https://quran.foundation) open-source ecosystem.
- **Android Companion App:** [Yousif-GO/quran-teacher](https://github.com/Yousif-GO/quran-teacher) (`io.github.quran.teacher`).
- **Open Quran ASR Models:** [yousifgamalo/quran-asr-onnx](https://huggingface.co/yousifgamalo/quran-asr-onnx) (`CC-BY-NC-4.0`, strictly non-profit, educational, and research use).
