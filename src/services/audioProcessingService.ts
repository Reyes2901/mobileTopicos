export class AudioProcessingService {
    createAudioContext() {
      const context = new AudioContext();
  
      const compressor = context.createDynamicsCompressor();
  
      compressor.threshold.value = -50;
      compressor.knee.value = 40;
      compressor.ratio.value = 12;
  
      return {
        context,
        compressor
      };
    }
  }