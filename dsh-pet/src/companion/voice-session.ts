/**
 * Continuous voice-session orchestration for the optional companion layer.
 *
 * This module deliberately knows nothing about the pet renderer or its assets.
 * Adapters provide microphone/VAD, chat-response retrieval, and speech playback.
 * @module dsh-pet/src/companion/voice-session
 */
export type VoiceSessionState = 'off' | 'listening' | 'thinking' | 'speaking' | 'error';

export interface ContinuousListener {
  start(onUtterance: (text: string) => void, onError: (error: unknown) => void): Promise<void>;
  stop(): Promise<void>;
}

export interface CompanionChat {
  reply(text: string, signal: AbortSignal): Promise<string>;
}

export interface CompanionSpeech {
  speak(text: string, signal: AbortSignal): Promise<void>;
  stop(): void;
}

export interface VoiceSessionDependencies {
  listener: ContinuousListener;
  chat: CompanionChat;
  speech: CompanionSpeech;
  onState?: (state: VoiceSessionState) => void;
}

/**
 * One toggle starts a persistent listening session; a second ends it.
 * New utterances invalidate pending turns and stop TTS (barge-in).
 */
export class VoiceSessionController {
  private active = false;
  private generation = 0;
  private sessionGeneration = 0;
  private turnAbort: AbortController | null = null;
  private state: VoiceSessionState = 'off';

  constructor(private readonly deps: VoiceSessionDependencies) {}

  getState(): VoiceSessionState {
    return this.state;
  }

  async toggle(): Promise<void> {
    if (this.active) {
      await this.stop();
      return;
    }
    await this.start();
  }

  async start(): Promise<void> {
    if (this.active) return;
    this.active = true;
    const sessionGeneration = ++this.sessionGeneration;
    this.setState('listening');
    try {
      await this.deps.listener.start(
        (text) => { void this.handleUtterance(text); },
        () => {
          if (this.active && sessionGeneration === this.sessionGeneration) this.setState('error');
        },
      );
      if (!this.active || sessionGeneration !== this.sessionGeneration) await this.deps.listener.stop();
    } catch {
      if (this.active && sessionGeneration === this.sessionGeneration) {
        this.active = false;
        this.cancelTurn();
        this.setState('error');
      }
      throw new Error('无法启动麦克风监听，请检查麦克风权限和设备状态');
    }
  }

  async stop(): Promise<void> {
    if (!this.active) return;
    this.active = false;
    ++this.sessionGeneration;
    ++this.generation;
    this.cancelTurn();
    this.deps.speech.stop();
    try {
      await this.deps.listener.stop();
    } finally {
      this.setState('off');
    }
  }

  async dispose(): Promise<void> {
    await this.stop();
  }

  private async handleUtterance(rawText: string): Promise<void> {
    const text = rawText.trim();
    if (!this.active || !text) return;
    const generation = ++this.generation;
    this.turnAbort?.abort();
    this.deps.speech.stop();
    const abort = new AbortController();
    this.turnAbort = abort;
    this.setState('thinking');
    try {
      const answer = (await this.deps.chat.reply(text, abort.signal)).trim();
      if (!this.active || generation !== this.generation || abort.signal.aborted) return;
      if (!answer) {
        this.setState('listening');
        return;
      }
      this.setState('speaking');
      await this.deps.speech.speak(answer, abort.signal);
      if (this.active && generation === this.generation && !abort.signal.aborted) {
        this.setState('listening');
      }
    } catch {
      if (this.active && generation === this.generation && !abort.signal.aborted) {
        this.setState('error');
        this.setState('listening');
      }
    } finally {
      if (this.turnAbort === abort) this.turnAbort = null;
    }
  }

  private cancelTurn(): void {
    this.turnAbort?.abort();
    this.turnAbort = null;
  }

  private setState(state: VoiceSessionState): void {
    if (this.state === state) return;
    this.state = state;
    this.deps.onState?.(state);
  }
}