let context;
let output;
let muted = false;

export async function unlockAudio() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;

    if (!context) {
      context = new AudioContextClass();
      output = context.createGain();
      output.gain.value = muted ? 0 : 1;
      output.connect(context.destination);
    }
    if (context.state !== 'running') await context.resume();
    return context.state === 'running';
  } catch {
    return false;
  }
}

export function setMuted(value) {
  muted = Boolean(value);
  if (output) output.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.015);
}

export function bindMuteButton(control) {
  if (!window.AudioContext && !window.webkitAudioContext) return;
  control.hidden = false;
  control.setAttribute('aria-pressed', String(muted));
  control.addEventListener('click', () => {
    setMuted(!muted);
    control.setAttribute('aria-pressed', String(muted));
    void unlockAudio();
  });
}

function playTone(frequency, start, duration, volume) {
  const voice = context.createOscillator();
  const envelope = context.createGain();
  voice.frequency.value = frequency;
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(volume, start + 0.009);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  voice.connect(envelope);
  envelope.connect(output);
  voice.start(start);
  voice.stop(start + duration);
  voice.addEventListener('ended', () => {
    voice.disconnect();
    envelope.disconnect();
  }, { once: true });
}

export async function playBell() {
  if (muted || !(await unlockAudio()) || muted) return;
  const start = context.currentTime;
  playTone(1046.5, start, 0.65, 0.16);
  playTone(2180, start, 0.32, 0.075);
  playTone(3140, start, 0.19, 0.035);
}

export async function playGiftChord() {
  if (muted || !(await unlockAudio()) || muted) return;
  const start = context.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
    playTone(frequency, start + index * 0.075, 0.58, 0.11);
  });
}

export async function playRevealChime() {
  const ready = await unlockAudio();
  if (!ready || muted) return;
  const start = context.currentTime;
  playTone(392, start, 0.64, 0.08);
  playTone(587.33, start + 0.14, 0.69, 0.064);
  playTone(783.99, start + 0.29, 0.74, 0.052);
}

export async function playStockingSparkle() {
  if (muted || !(await unlockAudio()) || muted) return;
  const start = context.currentTime;
  [1318.51, 1567.98, 2093].forEach((frequency, index) => {
    playTone(frequency, start + index * 0.048, 0.22, 0.051);
  });
}
