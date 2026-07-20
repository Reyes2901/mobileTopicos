import { Capacitor, registerPlugin } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { VoiceRecorder } from "capacitor-voice-recorder";
import { SpeechInput } from "./speechInput";

interface WhisperPlugin {
  copyModelFromAssets(): Promise<{ modelPath: string }>;
  transcribe(options: {
    audioPath: string;
    modelPath?: string;
  }): Promise<{ text: string }>;
}

const Whisper = registerPlugin<WhisperPlugin>("Whisper");

const TEMP_WAV_PATH = "whisper_recording.wav";
const TARGET_SAMPLE_RATE = 16000;

let cachedModelPath: string | null = null;
let isRecording = false;
let webSpeech: SpeechInput | null = null;

function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

function mixToMono(channel: Float32Array): Float32Array {
  return channel;
}

function resampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate === TARGET_SAMPLE_RATE) return input;
  const ratio = inputRate / TARGET_SAMPLE_RATE;
  const outLen = Math.floor(input.length / ratio);
  const output = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio;
    const idx = Math.floor(srcIdx);
    const frac = srcIdx - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? 0;
    output[i] = s0 + frac * (s1 - s0);
  }
  return output;
}

function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

async function audioBufferToWav16k(blob: Blob): Promise<ArrayBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("AudioContext not available");
  }

  const audioContext = new AudioCtx();
  try {
    const decoded = await audioContext.decodeAudioData(arrayBuffer.slice(0));
    const channel = decoded.getChannelData(0);
    const mono = mixToMono(channel);
    const resampled = resampleTo16k(mono, decoded.sampleRate);
    return encodeWav(resampled, TARGET_SAMPLE_RATE);
  } finally {
    await audioContext.close();
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

async function ensureModelReady(): Promise<string> {
  if (cachedModelPath) return cachedModelPath;
  const { modelPath } = await Whisper.copyModelFromAssets();
  cachedModelPath = modelPath;
  return modelPath;
}

async function writeTempWavFromBlob(blob: Blob): Promise<string> {
  const wavBuffer = await audioBufferToWav16k(blob);
  const base64 = arrayBufferToBase64(wavBuffer);
  await Filesystem.writeFile({
    path: TEMP_WAV_PATH,
    data: base64,
    directory: Directory.Cache,
  });
  return TEMP_WAV_PATH;
}

export async function initWhisperModel(
  onSuccess: () => void,
  onError: (err: unknown) => void
): Promise<void> {
  if (!isNativePlatform()) {
    onSuccess();
    return;
  }

  try {
    await ensureModelReady();
    onSuccess();
  } catch (err) {
    onError(err);
  }
}

export function isWhisperSupported(): boolean {
  if (isNativePlatform()) return true;
  const speech = new SpeechInput();
  return speech.isSupported();
}

export async function requestMicrophonePermission(): Promise<boolean> {
  if (isNativePlatform()) {
    const canRecord = await VoiceRecorder.canDeviceVoiceRecord();
    if (!canRecord.value) return false;
    const permission = await VoiceRecorder.requestAudioRecordingPermission();
    return permission.value ?? false;
  }

  const speech = new SpeechInput();
  return speech.requestPermission();
}

export async function startRecording(): Promise<void> {
  if (!isNativePlatform()) {
    throw new Error("Use startWebSpeech for browser recording");
  }

  if (isRecording) return;

  const permission = await requestMicrophonePermission();
  if (!permission) {
    throw new Error("Microphone permission denied");
  }

  await VoiceRecorder.startRecording();
  isRecording = true;
}

export async function stopRecordingAndTranscribe(): Promise<string> {
  if (!isNativePlatform()) {
    throw new Error("Use stopWebSpeech for browser recording");
  }

  if (!isRecording) return "";

  const recording = await VoiceRecorder.stopRecording();
  isRecording = false;

  const payload = recording.value;
  if (!payload?.recordDataBase64) return "";

  const audioBlob = base64ToBlob(
    payload.recordDataBase64,
    payload.mimeType || "audio/aac"
  );
  return transcribeAudioBlob(audioBlob);
}

export async function transcribeAudio(audioBlob: Blob): Promise<string> {
  return transcribeAudioBlob(audioBlob);
}

export async function transcribeAudioBlob(audioBlob: Blob): Promise<string> {
  if (!isNativePlatform()) {
    throw new Error("Native whisper transcription requires Capacitor Android");
  }

  const modelPath = await ensureModelReady();
  const audioPath = await writeTempWavFromBlob(audioBlob);
  const { text } = await Whisper.transcribe({ audioPath, modelPath });
  return text?.trim() ?? "";
}

export function startWebSpeech(
  onPartial: (text: string) => void,
  onFinal: (text: string) => void
): void {
  if (!webSpeech) {
    webSpeech = new SpeechInput({ lang: "es-ES", silenceTimeout: 1800 });
  }
  webSpeech.start(onPartial, onFinal);
}

export function stopWebSpeech(): void {
  webSpeech?.stop();
}

export function isCurrentlyRecording(): boolean {
  return isRecording;
}
