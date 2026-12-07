# Song Insight

Upload a song and get back what it is and how it sounds: title, artist, album
and year (via Shazam), plus tempo, musical key, genre, energy, valence, a mood
label and, when available, a short AI-written summary of the song's meaning.

**Write-up:** [Putting an API in front of a Python audio model with WSO2 Integrator](https://dev.to/heshald/putting-an-api-in-front-of-a-python-audio-model-with-wso2-integrator-2hel)
(DEV Community) covers how and why the project was built. This README covers
setting it up and running it.

The project has three parts:

| Part | Folder | Technology | Port |
| --- | --- | --- | --- |
| Web frontend | [`frontend/`](frontend/) | Vite, React, TypeScript, Tailwind CSS, shadcn/ui | 5173 |
| API gateway | [`song_insight_gateway/`](song_insight_gateway/) | WSO2 Integrator (Ballerina 2201.14.2) | 9090 |
| Analysis service | [`ml-service/`](ml-service/) | Python 3.10, FastAPI, TensorFlow, librosa, scikit-learn | 8000 |

## Quick start without any API keys

You can run the whole project without any API keys by using demo mode.

1. Copy `ml-service/.env.example` to `ml-service/.env` and set `DEMO_MODE=1`.
   Leave `OPENAI_API_KEY` as it is.
2. Install and start the three services in this order:
   [ML service](#1-ml-service-port-8000), [gateway](#2-gateway-port-9090),
   [frontend](#3-frontend-port-5173).
3. Open http://localhost:5173 and upload an audio file.

In demo mode, the song recognition and summary are a fixed placeholder
("Demo Song" by "Demo Artist"). Genre, tempo, key, energy, valence and mood
are still worked out from the real audio. The first analysis needs internet
access to download the VGGish model, but no key.

---

## Contents

1. [Quick start without any API keys](#quick-start-without-any-api-keys)
2. [Architecture](#architecture)
3. [Repository layout](#repository-layout)
4. [Prerequisites](#prerequisites)
5. [Setup and running](#setup-and-running)
6. [Working with the WSO2 Integrator extension](#working-with-the-wso2-integrator-extension)
7. [API reference](#api-reference)
8. [Configuration](#configuration)
9. [How the analysis works](#how-the-analysis-works)
10. [Testing](#testing)
11. [Development process](#development-process)
12. [Known limitations](#known-limitations)
13. [Troubleshooting](#troubleshooting)
14. [License](#license)

---

## Architecture

```mermaid
flowchart LR
    U[Browser] -->|"POST /songs/analyze<br/>multipart 'file'"| F["Frontend<br/>Vite dev server :5173"]
    F -->|"proxy /songs/*"| G["Gateway<br/>WSO2 Integrator :9090"]
    G -->|"POST /analyze/<br/>(request forwarded)"| M["ML service<br/>FastAPI :8000"]
    M --> V["VGGish + Random Forest<br/>(genre)"]
    M --> L["librosa / PyMusicKit<br/>(BPM, key, loudness)"]
    M --> S["Shazam<br/>(recognition)"]
    M --> O["OpenRouter LLM<br/>(summary)"]
```

A request goes through these steps:

1. The user picks or drops an audio file in the frontend. The browser checks
   the extension and the 8 MB limit before uploading anything.
2. The frontend posts the file to `/songs/analyze`. In development, the Vite
   dev server proxies `/songs/*` to the gateway because the gateway sends no
   CORS headers.
3. The **gateway** is the public API. It:
   - checks the content type and the declared size,
   - forwards the multipart request to the ML service,
   - turns ML service failures into clear HTTP errors,
   - checks the response against a typed record,
   - maps it from the ML service's internal shape to the public `SongResult`
     shape.
4. The **ML service** saves the upload under a random name and works out the
   genre, BPM, key and mood. It then asks Shazam to identify the song and, if
   that works, asks an LLM for a summary. The file is deleted afterwards.
5. The frontend shows the result on `/results`, and keeps it in
   `sessionStorage` so a page refresh still shows it.

---

## Repository layout

```
song-insight/
├── docs/                          README screenshots (WSO2 Integrator views)
├── frontend/                      Web UI (see frontend/README.md)
│   ├── src/
│   │   ├── config.ts              API base URL, timeout, size limit, extensions
│   │   ├── lib/api.ts             Upload call, error handling, response parsing
│   │   ├── lib/files.ts           Client-side file checks
│   │   ├── lib/result-storage.ts  sessionStorage persistence
│   │   ├── pages/UploadPage.tsx   "/" drop zone and upload
│   │   ├── pages/ResultsPage.tsx  "/results" song and audio details
│   │   └── components/ui/         shadcn/ui components (restyled: flat, greyscale)
│   └── vite.config.ts             Dev proxy /songs -> http://localhost:9090
│
├── song_insight_gateway/          WSO2 Integrator workspace
│   ├── Ballerina.toml             Workspace (title, member packages)
│   └── songs_api/                 The integration package
│       ├── main.bal               HTTP service: POST /songs/analyze
│       ├── types.bal              SongInsight (ML shape) and SongResult (public shape)
│       ├── data_mappings.bal      toSongResult(): ML shape -> public shape
│       ├── connections.bal        HTTP client for the ML service
│       ├── config.bal             Configurable values (URL, size limit, timeout)
│       ├── agents.bal, automation.bal, functions.bal   (generated, currently empty)
│       ├── Ballerina.toml         Package metadata, Ballerina distribution
│       └── Dependencies.toml      Locked dependency versions
│
└── ml-service/                    Python analysis service
    ├── src/
    │   ├── main.py                FastAPI app: /health, /analyze/, /recognize/
    │   ├── predict.py             Full analysis pipeline
    │   ├── extractors.py          VGGish embeddings, BPM, key, loudness
    │   ├── mood_predictor.py      Rule-based energy, valence and mood label
    │   ├── shazam_recognizer.py   Song recognition via shazamio
    │   ├── song_summarizer.py     LLM summary (OpenAI client -> OpenRouter)
    │   ├── demo.py                DEMO_MODE canned results
    │   ├── build_dataset.py       Extract training features from a genre dataset
    │   └── train.py               Train the genre classifier
    ├── models/genre_classifier.joblib   Trained Random Forest (committed)
    ├── test/test_mood_predictor.py      Unit tests for key parsing and mood
    ├── requirements.txt
    ├── requirements-nodeps.txt    Packages that must be installed with --no-deps
    └── .env.example               Template for the service's secrets
```

---

## Prerequisites

| Tool | Version | Used by |
| --- | --- | --- |
| Python | **3.10** (TensorFlow 2.9 does not support newer versions) | ML service |
| Node.js | 20.19+ or 22.12+ (developed on 22.14) | Frontend |
| Ballerina | 2201.14.2 (Swan Lake Update 14) | Gateway |
| VS Code + **WSO2 Integrator** extension (publisher WSO2, id `wso2.wso2-integrator`) | developed with 1.2.0 | Gateway (recommended) |
| VS Code + **Ballerina** extension (publisher WSO2, id `wso2.ballerina`) | developed with 6.0.1 | Gateway: Run, Debug and Try It |
| ffmpeg on `PATH` | any recent version | Recommended for decoding M4A, and MP3 on older systems |
| OpenRouter API key | — | Optional. Without one, the summary is skipped (or use `DEMO_MODE`) |

The extension can install and manage the Ballerina distribution for you. To
install it yourself, see [ballerina.io/downloads](https://ballerina.io/downloads/).

---

## Setup and running

Start the services in this order: **ML service, then gateway, then frontend.**
Each one runs in its own terminal.

### 1. ML service (port 8000)

Windows (PowerShell):

```powershell
cd ml-service
py -3.10 -m venv venv
.\venv\Scripts\Activate.ps1

pip install -r requirements.txt
# shazamio and pymusickit pin numpy versions that conflict with the rest of
# the stack, so install them without dependency resolution:
pip install --no-deps -r requirements-nodeps.txt

Copy-Item .env.example .env      # then set OPENAI_API_KEY, or DEMO_MODE=1 for no key

cd src
uvicorn main:app --port 8000
```

macOS / Linux:

```sh
cd ml-service
python3.10 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
pip install --no-deps -r requirements-nodeps.txt
cp .env.example .env    # then set OPENAI_API_KEY, or DEMO_MODE=1 for no key
cd src
uvicorn main:app --port 8000
```

Check that it is running:

```sh
curl http://localhost:8000/health
# {"status":"ok","demo_mode":false}
```

FastAPI's interactive docs are at http://localhost:8000/docs.

> **The first analysis is slow.** The first `/analyze/` request downloads the
> VGGish model from TensorFlow Hub into `ml-service/.tfhub_cache/`, then loads
> TensorFlow and the genre classifier. Later requests reuse the cached model.
> To run fully offline, put a VGGish SavedModel (`saved_model.pb` and
> `variables/`) in `ml-service/models/`. It is loaded in preference to TF Hub.

**Demo mode.** Set `DEMO_MODE=1` in `.env` to return a fixed recognition and
summary with no Shazam call, no LLM call and no API key. The audio analysis
(genre, BPM, key, mood) still runs for real.

### 2. Gateway (port 9090)

**With the WSO2 Integrator extension (recommended).** Open the
`song_insight_gateway` folder in VS Code and run **Run Integration**
(details [below](#working-with-the-wso2-integrator-extension)).

**From the command line:**

```sh
cd song_insight_gateway/songs_api
bal run
```

The service starts on `http://localhost:9090/songs`. Try it with one of your
own audio files:

```sh
curl -F "file=@/path/to/song.wav" http://localhost:9090/songs/analyze
```

The defaults expect the ML service on `http://localhost:8000`. To change that,
create `song_insight_gateway/songs_api/Config.toml`; see
[Configuration](#gateway-configtoml). That file is gitignored.

### 3. Frontend (port 5173)

```sh
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Upload a WAV, MP3, M4A, OGG or FLAC file of up to
8 MB and select **Analyse**.

Other frontend commands:

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | oxlint |
| `npm run build` | Type check and production build to `dist/` |
| `npm run preview` | Serve `dist/` with the same `/songs` proxy |

See [frontend/README.md](frontend/README.md) for frontend details.

---

## Working with the WSO2 Integrator extension

The gateway was built with the **WSO2 Integrator** extension for VS Code
(publisher WSO2, extension id `wso2.wso2-integrator`). It replaces the older
"WSO2 Integrator: BI" extension, which is deprecated.

The extension is a low-code designer for Ballerina integrations: you build in
diagrams and forms, and the extension writes ordinary `.bal` source files that
you can also edit by hand. Both views stay in sync. Running, debugging and
Try It come from the companion **Ballerina** extension (`wso2.ballerina`).

### Installing

1. In VS Code, open the Extensions view and install **WSO2 Integrator**
   (publisher WSO2, id `wso2.wso2-integrator`). Also install the
   **Ballerina** extension (publisher WSO2, id `wso2.ballerina`) if it isn't
   installed with it.
2. When asked, let the extensions set up the Ballerina distribution. This
   project targets `2201.14.2`, set in `songs_api/Ballerina.toml`.
3. Open the `song_insight_gateway` folder. The extension detects the
   workspace through `Ballerina.toml` (`[workspace]`, title
   `song-insight-gateway`) and shows the `songs_api` integration in its
   **Integrations** side panel.

### How the project maps to the extension

When you create an integration, the extension generates one file per kind of
artifact. This project uses them as follows:

| File | Extension view | What it contains here |
| --- | --- | --- |
| `main.bal` | **Entry Points**: HTTP Service | The `/songs` service on the default listener (port 9090), with the `POST analyze` resource |
| `connections.bal` | **Connections** | `mlService`, an HTTP client pointing at the ML service, with a timeout |
| `config.bal` | **Configurations** | `mlServiceUrl`, `maxUploadBytes`, `mlTimeoutSeconds` |
| `types.bal` | **Types** | `SongInsight` and `Mood` (what the ML service returns); `SongResult`, `Song` and `Audio` (what the gateway returns) |
| `data_mappings.bal` | **Data Mappers** | `toSongResult`, which maps the ML shape to the public shape |
| `functions.bal`, `automation.bal`, `agents.bal` | Functions, Automation, AI Agents | Generated by the extension. Empty in this project |

### Typical workflow in the extension

- **Design view.** Opening the integration shows an overview diagram: the
  HTTP service, its listener and the `mlService` connection. Select the
  `analyze` resource to open its flow diagram, which shows the steps in
  order: content-type check, size check, forward to the ML service, status
  checks, JSON parsing, type conversion and mapping.

  ![Design view: httpDefaultListener feeds the /songs HTTP service and its POST /analyze resource, which calls the mlService connection](docs/wso2-design-view.png)
- **Adding the HTTP service.** Add an artifact, choose **HTTP Service**, set
  the base path to `/songs`, then add a `POST` resource named `analyze` that
  takes the raw `http:Request`. The raw request lets the multipart body be
  forwarded unchanged.
- **Adding the connection.** In **Connections**, add an **HTTP** client called
  `mlService`. Its URL and timeout come from configurable variables rather
  than literals, so they can change per environment without rebuilding.
- **Configurable variables.** The **Configurations** view lists
  `mlServiceUrl`, `maxUploadBytes` and `mlTimeoutSeconds` with their defaults.
  Values set there go into `Config.toml`.
- **Types.** The record types appear in the **Types** view, where you can add
  or edit fields, or create a record type from a sample JSON payload such as a
  real ML service response. The fields that can be `null` (title, artist,
  album, year, summary) are optional and nilable (`string? title?`), because
  the ML service sends explicit `null`s when a song is not recognised.
  **View Type Diagram** shows how the records relate:

  ![Type diagram: SongInsight uses Mood; SongResult uses Song and Audio](docs/wso2-type-diagram.png)
- **Data Mapper.** Opening `toSongResult` in the **Data Mapper** shows the
  mapping graphically, as links from `SongInsight` fields to `SongResult`
  fields. For example: `bpm` to `audio.tempoBpm`, `mood.label` to
  `audio.mood`, and the flat `title`/`artist`/`album`/`year` fields to the
  nested `song` record. Changes made there are written back to the
  expression-bodied function in `data_mappings.bal`.

  ![Data Mapper: fields of the SongInsight input linked to the nested song and audio fields of the SongResult output](docs/wso2-data-mapper.png)
- **Run, Debug and Try It.** **Run Integration** builds and starts the
  integration on port 9090, and **Debug Integration** starts it under the
  debugger. **Open Try It** generates a request file for the service,
  `target/TryIt.hurl` (gitignored). The gateway in this project was tested
  with `curl` (see [API reference](#api-reference)), not through Try It or
  the debugger.

`[build-options] sticky = true` in `songs_api/Ballerina.toml` keeps builds on
the dependency versions locked in `Dependencies.toml`, so the extension and
`bal run` produce the same build.

---

## API reference

### Public API: `POST /songs/analyze` (gateway, port 9090)

**Request:** `multipart/form-data` with one field, `file`. Allowed audio
formats are WAV, MP3, M4A, OGG and FLAC. The maximum size is 8 MB.

```sh
curl -F "file=@song.mp3" http://localhost:9090/songs/analyze
```

**Response `200 OK`:**

```json
{
  "recognized": true,
  "song": { "title": "...", "artist": "...", "album": "...", "year": 1983 },
  "audio": {
    "tempoBpm": 125.0,
    "key": "a major",
    "genre": "reggae",
    "energy": 0.57,
    "valence": 1.0,
    "mood": "Relaxed / Calm"
  },
  "summary": "..."
}
```

- When `recognized` is `false`, the `song` fields are missing and there is no
  summary. The audio details are still present.
- `summary` is present only when the song was recognised and the LLM call
  succeeded.
- `energy` and `valence` range from 0 to 1.
- `key` is passed through from PyMusicKit, which returns lowercase names such
  as `"a major"` or `"c# minor"`.

**Errors** come back as `{ "message": "..." }`:

| Status | When |
| --- | --- |
| `415 Unsupported Media Type` | The request is not `multipart/form-data` |
| `413 Payload Too Large` | `Content-Length` is larger than `maxUploadBytes` (8 MB) |
| `400 Bad Request` | The ML service rejected the file (wrong extension, too large, unreadable) |
| `502 Bad Gateway` | The ML service failed (5xx), or returned non-JSON or an unexpected shape |
| `503 Service Unavailable` | The ML service could not be reached, or timed out |

### Internal API: ML service (port 8000)

| Method and path | Purpose |
| --- | --- |
| `GET /health` | Liveness check, `{"status":"ok","demo_mode":false}` |
| `POST /analyze/` | Full analysis plus recognition and summary. Used by the gateway |
| `POST /recognize/` | Shazam recognition and summary only. `bpm`, `key` and `mood` are `null` |

The ML service returns a flat shape. The gateway's data mapper turns it into
the public shape:

| ML service field | Public field |
| --- | --- |
| `recognized` | `recognized` |
| `title`, `artist`, `album`, `year` | `song.title`, `song.artist`, `song.album`, `song.year` |
| `bpm` | `audio.tempoBpm` |
| `key` | `audio.key` |
| `genre` | `audio.genre` |
| `mood.energy`, `mood.valence` | `audio.energy`, `audio.valence` |
| `mood.label` | `audio.mood` |
| `summary` | `summary` |

---

## Configuration

### ML service: `ml-service/.env`

Copy `.env.example` to `.env`. **Never commit `.env`**; it is gitignored.

| Variable | Default | Meaning |
| --- | --- | --- |
| `OPENAI_API_KEY` | none | OpenRouter API key for summaries. If missing, the summary is skipped and everything else still works |
| `OPENAI_MODEL` | `openai/gpt-3.5-turbo` | OpenRouter model id (must be `<provider>/<model>`) |
| `OPENAI_BASE_URL` | `https://openrouter.ai/api/v1` | Any OpenAI-compatible endpoint |
| `DEMO_MODE` | `0` | `1` returns a canned recognition and summary (no Shazam, no LLM) |

Fixed in code (`src/main.py`): a 10 MB upload limit and the allowed extensions
`.mp3 .wav .m4a .ogg .flac`.

### Gateway: `Config.toml`

Configurable variables live in `songs_api/config.bal`. To override them,
create `song_insight_gateway/songs_api/Config.toml` (gitignored):

```toml
mlServiceUrl = "http://localhost:8000"
maxUploadBytes = 8388608        # 8 MB
mlTimeoutSeconds = 120

# Optional: change the gateway's port (default 9090)
[ballerina.http]
defaultListenerPort = 9090
```

### Frontend: `frontend/src/config.ts`

| Constant | Default | Meaning |
| --- | --- | --- |
| `API_BASE_URL` | `""` (same origin) | Base URL of the gateway. Same origin works through the Vite proxy |
| `REQUEST_TIMEOUT_MS` | `130000` | The browser aborts the request after 130 s |
| `MAX_UPLOAD_BYTES` | 8 MB | Client-side size check |
| `ALLOWED_EXTENSIONS` | wav, mp3, m4a, ogg, flac | Client-side type check |

The proxy target (`http://localhost:9090`) is set in `frontend/vite.config.ts`.

The timeouts are layered so that the outer layer always waits longer than the
inner one: the gateway waits 120 s for the ML service, and the browser waits
130 s for the gateway. A slow analysis therefore ends with the gateway's
clear 503 message, not a browser abort.

---

## How the analysis works

| Output | Method |
| --- | --- |
| **Genre** | The audio is resampled to 16 kHz and passed through Google's **VGGish** model (TF Hub). Its 128-dimensional embeddings are averaged over time and classified by a **Random Forest** (200 trees) trained on a genre-labelled dataset (`models/genre_classifier.joblib`) |
| **Tempo** | `librosa.beat.beat_track` |
| **Key** | PyMusicKit `KeyFinder` (Krumhansl-style key profiles) |
| **Energy** | The average of normalised tempo (40 to 200 BPM mapped to 0 to 1) and normalised RMS loudness (0 to 0.3 mapped to 0 to 1) |
| **Valence** | Rule-based: major key = 1.0, minor key = 0.0, unknown = 0.5 |
| **Mood label** | Energy above 0.6 and valence above 0.5 gives *Happy / Energetic*. High energy with low valence gives *Angry / Intense*. Low energy with high valence gives *Relaxed / Calm*. Otherwise *Sad / Calm* |
| **Recognition** | Shazam, through the `shazamio` library |
| **Summary** | An OpenAI-compatible chat completion through OpenRouter, given the title, artist and (as context only) up to 3000 characters of lyrics. The lyrics are never returned |

### Retraining the genre classifier

The committed model is ready to use. To retrain it:

1. Put WAV files in one folder per genre under `ml-service/src/data/genres/`,
   for example `genres/reggae/*.wav` (the GTZAN dataset uses this layout).
   This folder is gitignored.
2. Run these commands from `ml-service/src` with the virtual environment
   active:

   ```sh
   python build_dataset.py   # writes src/data/features.joblib
   python train.py           # prints a report, writes models/genre_classifier.joblib
   ```

---

## Testing

**ML service unit tests** (key parsing, valence and mood labels):

```sh
cd ml-service
python test/test_mood_predictor.py
```

**Frontend checks:**

```sh
cd frontend
npm run typecheck
npm run lint
npm run build
```

**Gateway build check:**

```sh
cd song_insight_gateway/songs_api
bal build
```

**End-to-end manual test:**

1. Start all three services.
2. Upload a known song and check that it is recognised and has a summary.
3. Upload a recording Shazam cannot match, such as a voice memo. Check that
   the page says "Song not recognised" and still shows the audio details.
4. Try the error paths:
   - a `.txt` file renamed to `.wav` (gateway returns 400),
   - a file over 8 MB (blocked in the browser, and 413 from the gateway when
     called with curl),
   - the ML service stopped (503).

---

## Development process

The project was built in four stages, working from the inside out: first the
analysis, then a gateway in front of it, then a UI on top.

### Stage 1: Analysis service

The core is a Python FastAPI service:

- Genre classification on VGGish embeddings with a Random Forest, trained by
  `build_dataset.py` and `train.py`.
- Signal features (BPM, key, loudness) from librosa and PyMusicKit.
- A rule-based mood model, written so that a trained model could replace it
  later.
- Song recognition with `shazamio`.
- An LLM summary through OpenRouter.

Decisions made at this stage:

- **Lazy loading.** TensorFlow, VGGish and the classifier load on the first
  `/analyze/` call, so `/health` and `/recognize/` start instantly.
- **Safe uploads.** Uploads get random file names, are checked against an
  extension allowlist and a size cap, and are always deleted after analysis.
- **Graceful degradation.** A missing API key or a Shazam failure does not
  fail the request. The result simply has no summary or no recognition.
- **`DEMO_MODE`.** The full pipeline can be demonstrated without network
  access or keys.
- **Dependency conflict workaround.** `shazamio` and `pymusickit` declare
  numpy pins that contradict each other and TensorFlow 2.9. They are installed
  with `--no-deps` from a separate requirements file.

### Stage 2: Gateway scaffold with WSO2 Integrator

The `song_insight_gateway` workspace and `songs_api` integration were created
with the WSO2 Integrator extension. That is where the per-artifact file
layout comes from (`main.bal`, `types.bal`, `connections.bal`, and so on).

The first version was a thin pass-through:

- an HTTP service at `/songs` with one `POST analyze` resource,
- an HTTP connection to the ML service with the URL hardcoded,
- a `SongInsight` record type matching the ML response,
- a handler that forwarded the request, converted the JSON to `SongInsight`
  and returned it. Any failure became a generic `500`.

This proved the end-to-end path (client to gateway to ML service and back).

### Stage 3: Gateway hardening, data mapping and ML fixes

The gateway then became a proper public API:

- **Configuration.** The ML service URL, upload limit and timeout moved into
  configurable variables (`config.bal`), and the connection reads from them.
- **Input checks at the edge.** Non-multipart requests are rejected with
  `415`, and an oversize `Content-Length` with `413`. Bad requests never reach
  the expensive ML service.
- **Error mapping.** Each ML service failure has its own status and a
  readable `{message}`: unreachable gives `503`, a 4xx gives `400`, and a 5xx,
  non-JSON or wrong-shape response gives `502`. Failures are logged with
  `log:printError` / `log:printWarn`.
- **A public contract separate from the internal one.** New `SongResult`,
  `Song` and `Audio` types define the public response, and the `toSongResult`
  data mapper converts the ML service's flat shape into them. The ML service
  can now change its internals without breaking clients.

Testing the gateway against real songs exposed two problems in the ML service,
which were fixed at the same time:

- **Valence was always 0.** PyMusicKit returns keys in lowercase
  (`"a major"`), but the mood code compared them against a list of
  title-case names (`"A Major"`). Every song was treated as minor. The new
  `key_mode()` parser accepts all common spellings, and
  `test/test_mood_predictor.py` covers it.
- **Summaries likely failed silently.** Reading the code showed that the
  default model id was `gpt-3.5-turbo`, which OpenRouter rejects because it
  needs the provider prefix. It is now `openai/gpt-3.5-turbo`, the base URL is
  configurable, and failures are logged with the API key redacted. This was
  diagnosed from the code only; it has not been confirmed with a live API key
  (see [Known limitations](#known-limitations)).

### Stage 4: Frontend

A small web UI was built on top of the gateway's public API, with Vite, React,
TypeScript, Tailwind CSS v4, react-router and shadcn/ui. The frontend was
generated with Claude Code (an AI coding assistant) from a written
specification, then type-checked, linted and built.

- **Two routes.** `/` is the upload page and `/results` shows the result. The
  result is kept in router state and in `sessionStorage`, so a refresh keeps
  it.
- **Client-side checks** mirror the gateway's limits, so users get instant
  feedback.
- **CORS.** The gateway sends no CORS headers, so the Vite dev server proxies
  `/songs`. The API base URL is a single constant.
- **Strict visual design.** Helvetica only, black, white and greys only, flat
  (no shadows, gradients or rounded corners). shadcn's theme tokens were
  rewritten as greyscale.
- **Accessibility.** Keyboard operable, visible focus outlines, live regions
  for status and errors, labelled progress bars, and a static bar instead of
  animation under `prefers-reduced-motion`.

---

## Known limitations

- **The AI summary is untested end to end.** It has not been run with a live
  API key, so it has only been checked by reading the code. Demo mode does
  not exercise it, because it returns a fixed summary without calling the LLM.
- **Mood is heuristic.** Valence is based only on major versus minor key, so
  it is always 0, 0.5 or 1. Energy uses only tempo and loudness.
- **Generic 400 messages.** The gateway turns every ML service 4xx into one
  generic 400 message. The ML service's specific reason (such as "Unsupported
  file type") is logged, not returned.
- **Size check relies on `Content-Length`.** The gateway only checks the
  declared size. A chunked upload without that header is passed on, and the
  ML service then enforces its own 10 MB limit.
- **Shazam access is unofficial.** Recognition uses the unofficial
  `shazamio` client and can stop working if Shazam changes its API.
- **The frontend proxy only exists in development.** In `vite dev` and
  `vite preview`, Vite proxies `/songs`. In production, serve `frontend/dist`
  and the gateway from the same origin (for example behind one reverse proxy),
  or add CORS to the gateway and set `API_BASE_URL`.
- **ML service CORS is open.** The ML service allows CORS from any origin.
  It is meant to sit behind the gateway and should not be exposed directly.
- **Python 3.10 only.** This is required by TensorFlow 2.9.

---

## Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| Frontend shows "The analysis service is not available right now" | The gateway cannot reach the ML service. Start `uvicorn` on port 8000, or set `mlServiceUrl` in `Config.toml` |
| Frontend shows "Could not reach the analysis server" | The gateway is not running on 9090, or the Vite proxy target is wrong |
| The first request takes a long time or times out | VGGish is downloading on the first run. Wait for it to finish, then retry. Check `ml-service/.tfhub_cache/` |
| `pip` fails with numpy conflicts | Install `requirements.txt` first, then `requirements-nodeps.txt` with `--no-deps` |
| TensorFlow will not install | Use Python 3.10 exactly |
| M4A or MP3 files fail with 400 | Install ffmpeg and make sure it is on `PATH`, so librosa/audioread can decode them |
| There is never a summary | `OPENAI_API_KEY` is not set, or the song was not recognised. Check the ML service logs for "Song summary failed" |
| Port 9090 or 8000 is already in use | Change `defaultListenerPort` in `Config.toml` (and the proxy target in `vite.config.ts`), or start `uvicorn` with another `--port` and update `mlServiceUrl` |

---

## License

This project's code is released under the [MIT License](LICENSE).
Third-party libraries and models it uses, such as VGGish, Shazam access via
`shazamio`, and the Python and npm dependencies, keep their own licenses and
terms.
