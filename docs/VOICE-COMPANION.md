# DSH-MO Voice Companion — implementation boundary

## Non-negotiable boundary

The original pet character is a read-only core. Do not edit its model, animation assets, expressions, bubble renderer, existing chat behavior, or original voice behavior for this feature. New companion behavior lives in a separate extension layer and communicates through explicit adapters/public APIs.

## First milestone: continuous voice-session foundation

- Toggle shortcut: default X; one press starts a continuous session, the next press ends it.
- Microphone capture is opt-in and visibly indicates listening; stopping/disposal releases all tracks.
- Voice activity detection (VAD) segments utterances but does not end the session.
- A new user utterance aborts the previous model request and stops current TTS (barge-in).
- States: off, listening, thinking, speaking, error.
- Shortcut must be configurable. Detect/report conflicts where possible; do not silently steal a game's X key. Provide a setting to disable the shortcut while a game has focus or choose a modifier combination.
- Never record or transmit audio before the user explicitly starts the session.

## Existing integration facts

- The existing client hear.ts records one clip per call and sends WAV to /voice/hear; it is not a continuous streaming ASR implementation.
- Existing sendChat() only returns an acknowledgement. The assistant response is delivered separately through the pet state channel, so a response adapter must consume that channel rather than pretending the POST response contains assistant text.
- Existing TTS speakText() is a fire-and-forget helper and does not expose a cancellation handle. The new layer therefore needs its own cancellable speech adapter or a small additive public adapter; do not alter the original pet playback path.
- The current DeepSeek ASR provider uploads a complete audio file and returns a complete transcript. True streaming ASR/TTS is a later milestone, not a claim for this first implementation.

## Milestones

1. Foundation (this branch): independent session state machine, cancellation semantics, tests, and integration contract.
2. Desktop integration: register configurable global shortcut in the Electron main process; use an explicit IPC boundary to the companion layer; preserve game input unless the user chooses otherwise.
3. Continuous capture: VAD-based utterance segmentation with clear mic status and reliable device teardown.
4. Chat/TTS adapters: consume the existing state response channel; cancellable playback; errors surfaced in companion status without changing the original pet.
5. Game companion: detect foreground process/window only; optional user-authorized screenshots; prefer official game APIs/mod APIs; no memory injection or anti-cheat bypass.
6. Poetry and casual conversation: public-domain classical texts, read-aloud modes, explanations, and opt-in conversation memory.

## Privacy and safety

- Microphone and screen capture are off until explicitly enabled by the user.
- Show a persistent listening/capture indicator while active.
- Do not persist raw audio or screenshots by default.
- Stop capture immediately on toggle-off, app shutdown, permission revocation, or device failure.
- Never automate gameplay or bypass anti-cheat systems.