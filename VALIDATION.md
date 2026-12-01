# Delivery validation — 1 December 2026

- Nine automated backend tests passed on Python 3.12. Tests cover authentication/session cookies, admin-email reservation, request-origin checks, data ownership, task completion, transcript retry, audio file cleanup, admin exports, consent, CSV formula escaping, login rate limits and account deletion.
- JavaScript passed `node --check`; Python files compiled successfully.
- The registration page rendered in Chrome at desktop size. This was an interface inspection, not a complete browser recording test.
- A real multilingual Whisper **tiny** model downloaded successfully. A real English audio file from faster-whisper’s test fixtures was decoded and transcribed successfully on CPU, including voice activity detection. Language was correctly identified as English.
- That actual audio test exposed an incompatibility with PyAV 19.0.2. Pinning PyAV to **16.1.0** resolved it; the repeated real audio test passed.
- Runtime dependency versions are recorded in `requirements.lock.txt` and used by the Docker build.
- Ollama structured-response request construction and output validation were tested with a deterministic HTTP test double. **A real Ollama summarisation model was not started in this workspace, so full audio → LLM → action-list inference remains unverified.**
- Docker Compose YAML parsed successfully. Docker was not available in this workspace, so the container build/start remains unverified.
- No public application hosting has been configured. A public source repository was created at https://github.com/Ashif-6644/voice-to-action for this delivery.

The default runtime speech model is **base**; the actual inference check used the smaller **tiny** model. Multilingual and mixed-language quality needs testing on representative user recordings. Load, concurrency and long-duration audio have not been benchmarked.
