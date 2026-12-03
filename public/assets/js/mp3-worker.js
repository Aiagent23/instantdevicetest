// This worker is loaded only when a visitor asks for MP3 conversion.
importScripts("../vendor/lame-1.2.1.min.js");

self.onmessage = ({ data: { channels, sampleRate } }) => {
  try {
    const encoder = new lamejs.Mp3Encoder(1, sampleRate, 96);
    const samplesPerFrame = 1152;
    const pcm = new Int16Array(samplesPerFrame);
    const parts = [];
    const frameCount = channels[0].length;

    // Mix to mono for voice notes and encode in small blocks of signed PCM.
    for (let offset = 0; offset < frameCount; offset += samplesPerFrame) {
      const count = Math.min(samplesPerFrame, frameCount - offset);
      for (let index = 0; index < count; index += 1) {
        let sum = 0;
        for (const samples of channels) sum += samples[offset + index];
        const value = Math.max(-1, Math.min(1, sum / channels.length));
        pcm[index] = Math.round(value * (value < 0 ? 32768 : 32767));
      }
      const encoded = encoder.encodeBuffer(pcm.subarray(0, count));
      if (encoded.length) parts.push(encoded);
    }
    parts.push(encoder.flush());
    const blob = new Blob(parts, { type: "audio/mpeg" });
    if (blob.size === 0) throw new Error("Empty MP3");
    self.postMessage({ blob });
  } catch {
    self.postMessage({ error: true });
  }
};
