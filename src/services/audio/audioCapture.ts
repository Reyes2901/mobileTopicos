export async function startMicrophone() {

    return navigator.mediaDevices.getUserMedia({
  
      audio: {
  
        echoCancellation: true,
  
        noiseSuppression: true,
  
        autoGainControl: true,
  
        channelCount: 1,
  
        sampleRate: 16000
      }
    });
  }