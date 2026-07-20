import { useState, useEffect, useCallback } from "react";
import { Mic, MicOff, AlertCircle } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import {
  initWhisperModel,
  isWhisperSupported,
  requestMicrophonePermission,
  startRecording,
  stopRecordingAndTranscribe,
  startWebSpeech,
  stopWebSpeech,
} from "../lib/whisperService";

interface AudioInputProps {
  onTranscriptReady: (text: string) => void;
  disabled?: boolean;
}

export default function AudioInput({
  onTranscriptReady,
  disabled,
}: AudioInputProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [liveText, setLiveText] = useState("");
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [modelReady, setModelReady] = useState(false);

  useEffect(() => {
    setIsSupported(isWhisperSupported());
    initWhisperModel(
      () => setModelReady(true),
      (err) => console.error("[AudioInput] Whisper init failed:", err)
    );
  }, []);

  const handleToggle = useCallback(async () => {
    if (disabled || !modelReady) return;

    if (!isRecording) {
      const ok = await requestMicrophonePermission();
      if (!ok) {
        setPermissionDenied(true);
        return;
      }
      setPermissionDenied(false);
      setIsRecording(true);
      setLiveText("");

      if (Capacitor.isNativePlatform()) {
        try {
          await startRecording();
          setLiveText("Grabando...");
        } catch (err) {
          console.error("[AudioInput] startRecording failed:", err);
          setIsRecording(false);
        }
      } else {
        startWebSpeech(
          (partial) => setLiveText(partial),
          (final) => {
            setIsRecording(false);
            setLiveText("");
            if (final.trim()) onTranscriptReady(final.trim());
          }
        );
      }
      return;
    }

    setIsRecording(false);

    if (Capacitor.isNativePlatform()) {
      setLiveText("Transcribiendo...");
      try {
        const text = await stopRecordingAndTranscribe();
        setLiveText("");
        if (text.trim()) onTranscriptReady(text.trim());
      } catch (err) {
        console.error("[AudioInput] transcribe failed:", err);
        setLiveText("");
      }
    } else {
      stopWebSpeech();
      setLiveText("");
    }
  }, [isRecording, disabled, modelReady, onTranscriptReady]);

  if (!isSupported) {
    return (
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-2 text-sm text-amber-600">
          <AlertCircle className="w-4 h-4" />
          <span>
            Reconocimiento de voz no disponible. Usa Chrome en Android.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        {isRecording && (
          <div className="absolute inset-0 rounded-full bg-red-500 opacity-75 animate-ping" />
        )}
        <button
          type="button"
          onClick={handleToggle}
          disabled={disabled || !isSupported || !modelReady}
          className={`relative w-12 h-12 rounded-full flex items-center justify-center text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isRecording
              ? "bg-red-500 hover:bg-red-600"
              : "bg-blue-500 hover:bg-blue-600"
          }`}
        >
          {isRecording ? (
            <MicOff className="w-5 h-5" />
          ) : (
            <Mic className="w-5 h-5" />
          )}
        </button>
      </div>

      {liveText && (
        <p className="text-sm text-gray-500 italic max-w-xs truncate">
          {liveText}
        </p>
      )}

      {!modelReady && (
        <p className="text-xs text-slate-500">Cargando modelo de voz...</p>
      )}

      {permissionDenied && (
        <p className="text-xs text-red-500">
          Permiso denegado. Activa el micrófono en ajustes del dispositivo.
        </p>
      )}
    </div>
  );
}
