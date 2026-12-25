// Runs next to the microphone. Averages the samples down to about 16,000 a second, which is all that speech needs, and
// hands over a twentieth of a second at a time.
const STEP = Math.max(1, Math.floor(sampleRate / 16_000));
const CHUNK = Math.round(sampleRate / STEP / 20);

class Microphone extends AudioWorkletProcessor {
  chunk = new Int16Array(CHUNK);
  filled = 0;
  sum = 0;
  heard = 0;

  process([[sound]]) {
    for (const sample of sound ?? []) {
      this.sum += sample;
      if (++this.heard < STEP) continue;
      this.chunk[this.filled++] = Math.max(-1, Math.min(1, this.sum / STEP)) * 32_767;
      this.sum = this.heard = 0;
      if (this.filled < CHUNK) continue;
      this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
      this.chunk = new Int16Array(CHUNK);
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor("microphone", Microphone);
