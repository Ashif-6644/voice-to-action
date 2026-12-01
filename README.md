# Voice to Action

**[Open the free hosted app](https://voice-to-action-free.workspace-637081.chatgpt.site)**

The hosted edition uses ChatGPT sign-in, browser-based AI and private cloud-saved notes. No paid AI API is needed. First use downloads models to the visitor’s device; Chrome or Edge on a desktop is recommended. AI results need review. This repository contains the standalone Python/Ollama edition described below.

**Record a thought. Get a plan.** A self-hosted AI app that turns voice notes into transcripts, summaries and action checklists, with email accounts and an admin user directory.

## What is included

- Name, email and password registration; cookie-based sign-in and sign-out.
- Record in your browser or upload MP3, M4A, WAV, WEBM, OGG, OPUS, MP4, FLAC or AAC.
- Local multilingual Whisper transcription; local Ollama summarisation and action extraction.
- Action owners and deadlines when stated, without intentionally guessing missing details.
- Private note history, search, action completion, text download, clipboard copy and deletion.
- Paste an existing transcript when you have no audio file.
- Admin-only registered-user list and CSV exports, including an opted-in email export.
- Separate optional marketing consent, preference withdrawal and account deletion.
- Responsive interface and Docker Compose setup. No paid API key required.

**The code below is the standalone edition to run on your own computer or server; the hosted edition is linked above.** GitHub stores the source; GitHub Pages alone cannot run this Python/AI backend. Audio is processed on the app operator’s server, not in each visitor’s browser.

## Quick start with Docker (Windows, macOS or Linux)

Install Docker with Compose from [Docker’s official site](https://www.docker.com/). Check its licence terms for your organisation; you can also use Docker Engine on Linux. Keep at least several GB of disk available for images and models. An 8 GB RAM machine is a sensible starting point for small tests; measure actual load before sharing publicly.

1. Extract this project and open a terminal in its folder.
2. Copy `.env.example` to `.env`. On Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

   On macOS/Linux:

   ```sh
   cp .env.example .env
   ```

3. Edit `.env`: set `ADMIN_EMAIL` to your own email. Keep `PUBLIC_URL=http://localhost:8000` for local use.
4. Start the app and local AI:

   ```sh
   docker compose up --build -d
   ```

   The first start downloads the Ollama model. After that, the first audio job downloads Whisper. Wait for the model download to complete; it can take several minutes. View progress with `docker compose logs -f`.

5. Open **http://localhost:8000**. Anyone using your running instance can register a normal account.
6. Provision the administrator account using the server terminal:

   ```sh
   docker compose exec app python manage.py admin
   ```

   Enter your new password twice when prompted. Then sign in with the `ADMIN_EMAIL` address and that password. The administrator email is reserved from public signup so another visitor cannot claim admin rights.

7. Record or upload a short voice note, or choose **Start with a transcript**. For example:

   > Please ask Sara to send the updated quotation tomorrow. I need to review the design on Thursday. Ahmed will confirm the meeting room booking.

### Find registered emails

Sign in as administrator → **Registered users** → **Export all users** or **Export opted-in emails**. The first export is an account directory; the second is for people who explicitly opted in to product updates. This app does not automatically send marketing or other emails.

### Stop and restart

```sh
docker compose stop
docker compose start
```

Named volumes preserve accounts, notes and models. Deleting volumes deletes that data. Back up the `app_data` volume and protect backups before operating publicly.

## Run without Docker

Use Python 3.11 or 3.12. Install [Ollama](https://ollama.com/) from its official source and start it. Then:

```sh
ollama pull qwen2.5:1.5b
python -m venv .venv
```

Activate the environment:

```powershell
# Windows PowerShell
.venv\Scripts\Activate.ps1
```

```sh
# macOS / Linux
source .venv/bin/activate
```

Copy `.env.example` to `.env`, set your admin email, and run:

```sh
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000 --workers 1
```

In another terminal, from the same folder and environment, run `python manage.py admin` to provision the administrator. Use **one app worker**: the current job queue is in-process and serialises AI jobs to avoid exhausting a small CPU server.

## GitHub source

The source repository is [Ashif-6644/voice-to-action](https://github.com/Ashif-6644/voice-to-action). Download it with **Code → Download ZIP**, or clone it:

```sh
git clone https://github.com/Ashif-6644/voice-to-action.git
cd voice-to-action
```

The supplied `.gitignore` excludes account databases, local passwords/configuration and caches. Never upload `.env`, `data/`, recordings, model caches or user exports.

## Share with other people

Deploy the Docker project to a computer/server with sufficient CPU, RAM and persistent disk. Free software does not guarantee free hosting, electricity or unlimited usage. The default binding is local-only.

- Put it behind an HTTPS reverse proxy (for example Caddy or Nginx). Browser recording needs HTTPS, except on localhost.
- Set `PUBLIC_URL` to the exact public HTTPS origin, without a trailing slash. This enables secure cookies and origin checks.
- Bind the app only where the reverse proxy can reach it; expose only the HTTPS proxy publicly. Leave the Ollama port private.
- Restrict incoming request bodies to about 30 MB and add edge rate limits, since application multipart parsing happens before endpoint upload checks.
- Restart the app after environment changes. Docker Compose may require `docker compose up -d --force-recreate app`.
- Run one app worker. For a larger community, replace the in-process queue and SQLite with a durable external queue and shared database.

The admin email is unverified by design, and normal user email ownership is also **not verified**. Verification emails, self-service password resets and outbound email delivery require an email provider and are **not implemented**. Do not treat unverified registrations as verified leads. Operator-only recovery is available:

```sh
# Native install
python manage.py reset-password --email person@example.com
# Docker
docker compose exec app python manage.py reset-password --email person@example.com
```

Confirm the person’s identity outside the app before recovering their account. Recovery revokes their existing sessions. Do not change `ADMIN_EMAIL` to an existing ordinary user’s email unless you intend to grant that account administrator access.

## Processing and privacy

Audio uploads are limited to 25 MB. Decoded audio is limited to ten minutes. Whisper and the language model run locally on the server; model downloads require internet access. Raw audio is held temporarily, then removed whether processing succeeds or fails. A process crash may leave temporary audio until the operating system removes it.

Names, emails, consent timestamps, password hashes, sessions and text results are stored in `data/app.sqlite3` (Docker: `app_data`). Passwords use salted scrypt; session tokens are random and stored only as hashes. Every note endpoint checks ownership. Admin exports exclude note contents and password hashes. Database records are not encrypted at rest; protect server access, disks and backups.

Queue states are saved. A server restart marks interrupted jobs as failed; it does not automatically resume them. When transcription succeeded but analysis failed, the saved transcript can be retried without uploading audio again. No summaries or tasks are silently replaced with rule-based output when the LLM is unavailable.

Whisper supports multiple languages, but accuracy depends on audio quality and language. Small local language models can omit actions, misidentify people or hallucinate. Always review the results. Source language is requested, but mixed-language notes may produce inconsistent output. Relative dates are preserved rather than converted to guessed calendar dates.

## Configuration

| Setting | Default | Purpose |
| --- | --- | --- |
| `ADMIN_EMAIL` | Empty | Exact administrator email; provision it with `manage.py` |
| `PUBLIC_URL` | `http://localhost:8000` | Canonical browser origin; use HTTPS in public |
| `DATA_DIR` | `./data` | SQLite directory |
| `OLLAMA_URL` | `http://localhost:11434` | Private local Ollama endpoint |
| `OLLAMA_MODEL` | `qwen2.5:1.5b` | Model for summary and action extraction |
| `WHISPER_MODEL` | `base` | Multilingual CPU transcription; `tiny` is smaller |
| `BIND_ADDRESS` | `127.0.0.1` | Docker host port binding |

To change the Ollama model, download it first and set the matching `OLLAMA_MODEL`. Larger models can improve extraction but require more RAM and processing time. Check the licences of any replacement models separately from this app’s MIT licence.

## Checks

```sh
python -m pip install -r requirements-dev.txt
python -m pytest -q
node --check static/app.js
```

Automated tests cover account/session behaviour, origin rejection, admin reservation and access, private note ownership, task completion, audio job cleanup, saved-transcript retry, consent changes, safe CSV export, rate limiting and cascading account deletion. Model calls are replaced by deterministic test doubles in these tests. See `VALIDATION.md` for actual verification performed on this delivery.

## References

- [faster-whisper implementation and model use](https://github.com/SYSTRAN/faster-whisper)
- [Ollama chat API and structured output](https://docs.ollama.com/api/chat)
- [Ollama CPU Docker setup](https://docs.ollama.com/docker)

App source: MIT licence. Third-party software and models retain their own licences.
