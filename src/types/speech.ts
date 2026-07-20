export interface SpeechResult {
    text: string;
    language: string;
    confidence?: number;
  }
  
  export interface SpeechProvider {
    initialize(): Promise<void>;
    start(): Promise<void>;
    stop(): Promise<SpeechResult>;
  }