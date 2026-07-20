import { MicVAD } from "@ricky0123/vad-web";
export class VADService {
    private vad: MicVAD | null = null;
  
    async initialize(
      onSpeechEnd: (audio: Float32Array) => void
    ) {
      this.vad = await MicVAD.new({
        onSpeechEnd
      });
    }
  
    start() {
      this.vad?.start();
    }
  
    pause() {
      this.vad?.pause();
    }
  }