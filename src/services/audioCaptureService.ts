export class AudioCaptureService {

    private context: AudioContext | null = null;
  
    async create() {
  
      const stream =
        await navigator.mediaDevices.getUserMedia({
  
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
            sampleRate: 16000
          }
  
        });
  
      this.context = new AudioContext();
  
      return {
        stream,
        context: this.context
      };
    }
  }