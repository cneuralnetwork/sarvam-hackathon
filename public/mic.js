// Passes microphone sound to the page in small pieces.
class Mic extends AudioWorkletProcessor {
  process([input]) {
    if (input[0]) this.port.postMessage(input[0].slice());
    return true;
  }
}
registerProcessor('mic', Mic);
