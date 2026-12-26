class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Int16Array(1600);
    this.position = 0;
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.port.onmessage = event => {
      if (event.data !== 'flush') return;
      const tail = this.buffer.slice(0,this.position);
      if (tail.length) this.port.postMessage(tail.buffer,[tail.buffer]);
      this.port.postMessage('flushed');
      this.position = 0;
    };
  }

  process(inputs) {
    const samples = inputs[0]?.[0];
    if (!samples) return true;
    for (const sample of samples) {
      this.sum += sample;
      this.count++;
      this.phase += 16000;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      const value = Math.max(-1,Math.min(1,this.sum/this.count));
      this.buffer[this.position++] = value * (value < 0 ? 32768 : 32767);
      this.sum = this.count = 0;
      if (this.position === 1600) {
        this.port.postMessage(this.buffer.buffer,[this.buffer.buffer]);
        this.buffer = new Int16Array(1600);
        this.position = 0;
      }
    }
    return true;
  }
}

registerProcessor('pcm-capture',PcmCapture);
