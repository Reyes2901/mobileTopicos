import { useEffect } from "react";
import { initWhisperModel } from "../lib/whisperService";

export function useSpeechRecognition() {
  useEffect(() => {
    initWhisperModel(
      () => {
        console.log("[Whisper] Model ready");
      },
      (err) => {
        console.error("[Whisper] Model init error", err);
      }
    );
  }, []);
}
