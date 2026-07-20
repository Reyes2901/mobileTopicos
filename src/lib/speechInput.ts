declare global {
  interface SpeechRecognition extends EventTarget {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    onresult: ((event: SpeechRecognitionEvent) => void) | null;
    onerror: (() => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
  }

  interface SpeechRecognitionEvent extends Event {
    resultIndex: number;
    results: {
      length: number;
      [index: number]: {
        isFinal: boolean;
        [index: number]: { transcript: string };
      };
    };
  }

  interface Window {
    SpeechRecognition: new () => SpeechRecognition;
    webkitSpeechRecognition: new () => SpeechRecognition;
  }
}

export class SpeechInput {
  private lang: string;
  private silenceTimeout: number;
  private recognition: SpeechRecognition | null = null;
  private transcript = "";
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private onEndCb: ((text: string) => void) | null = null;

  constructor(options?: { lang?: string; silenceTimeout?: number }) {
    this.lang = options?.lang ?? "es-ES";
    this.silenceTimeout = options?.silenceTimeout ?? 1800;
  }

  isSupported(): boolean {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  async requestPermission(): Promise<boolean> {
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      return true;
    } catch {
      return false;
    }
  }

  start(
    onTranscript: (partial: string) => void,
    onEnd: (final: string) => void
  ): void {
    if (!this.isSupported()) {
      onEnd("");
      return;
    }
    this.transcript = "";
    this.onEndCb = onEnd;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.recognition = new SR();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = this.lang;

    navigator.mediaDevices
      .getUserMedia({
        audio: {
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
        },
      })
      .catch(() => {});

    this.recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          this.transcript += event.results[i][0].transcript + " ";
        } else {
          interim = event.results[i][0].transcript;
        }
      }
      onTranscript(this.transcript + interim);
      if (this.silenceTimer) clearTimeout(this.silenceTimer);
      this.silenceTimer = setTimeout(() => this.stop(), this.silenceTimeout);
    };
    this.recognition.onerror = () => this._finish();
    this.recognition.onend = () => this._finish();
    this.recognition.start();
  }

  stop(): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.recognition?.stop();
    this.recognition = null;
  }

  private _finish(): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.onEndCb?.(this.transcript.trim());
    this.onEndCb = null;
    this.transcript = "";
  }
}
