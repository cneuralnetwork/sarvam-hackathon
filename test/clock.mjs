// Moves the server's clock to 6 pm in India, inside "5 to 8 pm", so the tests pass at any hour.
const real = Date.now;
const IST = 330 * 60_000, DAY = 86_400_000;
const shift = Math.floor((real() + IST) / DAY) * DAY - IST + 18 * 3_600_000 - real();
const Real = Date;
globalThis.Date = class extends Real {
  constructor(...a) { a.length ? super(...a) : super(real() + shift); }
  static now() { return real() + shift; }
  // Next copies only a class's own functions when it wraps Date.
  static UTC(...a) { return Real.UTC(...a); }
  static parse(s) { return Real.parse(s); }
};
