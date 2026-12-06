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

## Visual and auditory perception

- Camera access is a separate, opt-in capability; it is off by default and requires an explicit user action and OS permission.
- While camera capture is active, show a persistent, unmistakable camera indicator and the selected camera device. Provide a one-action stop control.
- The companion may describe visible people, objects, and surroundings and answer questions about the current frame. Do not identify a person's real-world identity by face recognition.
- Microphone listening is independently controllable from the camera. The user can enable either one without enabling the other.
- Show microphone/camera permission, device, and active state in the companion UI. Stop capture on app shutdown, permission revocation, device removal, or user stop.
- Do not save raw video, images, or audio by default. Any optional snapshots, recordings, or memory must require a separate, clear opt-in and provide deletion controls.
- Camera and microphone capture must never run covertly or start automatically at login.

## USB and peripheral awareness

- Detect device arrival/removal and classify supported device types where Windows exposes reliable device metadata: printers, USB mass storage, keyboards, mice, cameras, game controllers, phones, and unknown USB devices.
- Use device-specific messages rather than the generic phrase "USB device connected"; for example, distinguish a printer from a removable storage drive.
- For removable storage, report read/write activity and file transfer start/completion/failure only when the operating system provides reliable evidence. Distinguish copying to the drive from reading from it.
- Download-to-drive progress and remaining time are best-effort: only show them when the destination path and transfer progress can be observed reliably. Do not claim to know progress for arbitrary applications when Windows does not expose it.
- Never read file contents or enumerate private file names merely to produce announcements. Device monitoring and announcements must be configurable and may be disabled.

## Existing integration facts

- The existing client hear.ts records one clip per call and sends WAV to /voice/hear; it is not a continuous streaming ASR implementation.
- Existing sendChat() only returns an acknowledgement. The assistant response is delivered separately through the pet state channel, so a response adapter must consume that channel rather than pretending the POST response contains assistant text.
- Existing TTS speakText() is a fire-and-forget helper and does not expose a cancellation handle. The new layer therefore needs its own cancellable speech adapter or a small additive public adapter; do not alter the original pet playback path.
- The current DeepSeek ASR provider uploads a complete audio file and returns a complete transcript. True streaming ASR/TTS is a later milestone, not a claim for this first implementation.

## Milestones

1. Foundation (this branch): independent session state machine, cancellation semantics, tests, and integration contract.
2. Desktop integration: register configurable global shortcut in the Electron main process; use an explicit IPC boundary to the companion layer; preserve game input unless the user chooses otherwise.
3. Continuous capture: VAD-based utterance segmentation with clear mic status and reliable device teardown.
4. Camera perception: explicit camera permission, live preview/frames for visual question answering, device status, and immediate stop controls.
5. Chat/TTS adapters: consume the existing state response channel; cancellable playback; errors surfaced in companion status without changing the original pet.
6. USB/peripheral awareness: device classification, arrival/removal announcements, and carefully scoped transfer monitoring.
7. Game companion: detect foreground process/window only; optional user-authorized screenshots; prefer official game APIs/mod APIs; no memory injection or anti-cheat bypass.
8. Poetry and casual conversation: public-domain classical texts, read-aloud modes, explanations, and opt-in conversation memory.

## Privacy and safety

- Microphone, camera, and screen capture are off until explicitly enabled by the user.
- Show persistent, separate indicators for active microphone and camera capture.
- Do not persist raw audio, video, or screenshots by default.
- Stop capture immediately on user stop, app shutdown, permission revocation, or device failure.
- Never automate gameplay or bypass anti-cheat systems.
