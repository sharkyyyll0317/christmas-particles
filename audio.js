let context;
let output;
let muted = false;
let musicPlaying = false;
let musicTimer = 0;
let stepIndex = 0;
let nextNoteTime = 0;
let muteButton;

const BEAT = 0.34;
const NOTES = {
  D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0
};

// [melodyNote, beats, harmonyNote]
const MELODY = [
  // Jingle Bells chorus
  ['E5', 1, 'C5'], ['E5', 1, null], ['E5', 2, 'G4'],
  ['E5', 1, 'C5'], ['E5', 1, null], ['E5', 2, 'G4'],
  ['E5', 1, 'C5'], ['G5', 1, null], ['C5', 1.5, 'E4'], ['D5', 0.5, null], ['E5', 4, 'G4'],
  ['F5', 1, 'D5'], ['F5', 1, null], ['F5', 1.5, 'A4'], ['F5', 0.5, null],
  ['F5', 1, 'C5'], ['E5', 1, null], ['E5', 1, 'G4'], ['E5', 0.5, null], ['E5', 0.5, null],
  ['E5', 1, 'D5'], ['D5', 1, null], ['D5', 1, 'Fs4'], ['E5', 1, null],
  ['D5', 2, 'G4'], ['G5', 2, 'B4'],

  ['E5', 1, 'C5'], ['E5', 1, null], ['E5', 2, 'G4'],
  ['E5', 1, 'C5'], ['E5', 1, null], ['E5', 2, 'G4'],
  ['E5', 1, 'C5'], ['G5', 1, null], ['C5', 1.5, 'E4'], ['D5', 0.5, null], ['E5', 4, 'G4'],
  ['F5', 1, 'D5'], ['F5', 1, null], ['F5', 1.5, 'A4'], ['F5', 0.5, null],
  ['F5', 1, 'C5'], ['E5', 1, null], ['E5', 1, 'G4'], ['E5', 0.5, null], ['E5', 0.5, null],
  ['G5', 1, 'B4'], ['G5', 1, null], ['F5', 1, 'D5'], ['D5', 1, null],
  ['C5', 4, 'E4'],

  // We Wish You a Merry Christmas
  ['D5', 1, 'G4'],
  ['G5', 1, 'B4'], ['G5', 0.5, null], ['A5', 0.5, null], ['G5', 0.5, null], ['Fs4', 0.5, null],
  ['E5', 1, 'C5'], ['E5', 1, null], ['E5', 1, 'G4'],
  ['A5', 1, 'C5'], ['A5', 0.5, null], ['B4', 0.5, null], ['A5', 0.5, null], ['G5', 0.5, null],
  ['Fs4', 1, 'D4'], ['D5', 1, null], ['D5', 1, 'A4'],
  ['B4', 1, 'G4'], ['B4', 0.5, null], ['C5', 0.5, null], ['B4', 0.5, null], ['A4', 0.5, null],
  ['G4', 1, 'E4'], ['E5', 1, null], ['D5', 0.5, 'B4'], ['D5', 0.5, null],
  ['E5', 1, 'C5'], ['A5', 1, 'D5'], ['Fs4', 1, 'D4'],
  ['G4', 3, 'B4']
];

function syncButtonState() {
  if (!muteButton) return;
  const active = musicPlaying && !muted;
  muteButton.setAttribute('aria-pressed', String(muted));
  muteButton.dataset.playing = String(active);
  const label = muted ? '播放圣诞音乐' : '静音';
  muteButton.setAttribute('aria-label', label);
  muteButton.title = label;
}

function ensureContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!context) {
    context = new AudioContextClass();
    output = context.createGain();
    output.gain.value = muted ? 0 : 1;
    output.connect(context.destination);
  }
  return context;
}

export function unlockAudioSync() {
  try {
    const ctx = ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') void ctx.resume();
    return true;
  } catch {
    return false;
  }
}

export async function unlockAudio() {
  try {
    const ctx = ensureContext();
    if (!ctx) return false;
    if (ctx.state !== 'running') await ctx.resume();
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function setMuted(value) {
  muted = Boolean(value);
  if (output && context) {
    output.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.02);
  }
  if (muted) stopMusicLoop();
  syncButtonState();
}

function playTone(frequency, start, duration, volume, type = 'sine') {
  if (!context || !output) return;
  const voice = context.createOscillator();
  const envelope = context.createGain();
  voice.type = type;
  voice.frequency.setValueAtTime(frequency, start);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.08, duration));
  voice.connect(envelope);
  envelope.connect(output);
  voice.start(start);
  voice.stop(start + duration + 0.02);
  voice.addEventListener('ended', () => {
    voice.disconnect();
    envelope.disconnect();
  }, { once: true });
}

function scheduleMusic() {
  if (!musicPlaying || muted || !context || context.state !== 'running') return;
  const lookAhead = context.currentTime + 0.35;
  if (nextNoteTime < context.currentTime - 0.1) {
    nextNoteTime = context.currentTime + 0.05;
  }
  while (nextNoteTime < lookAhead) {
    const [melody, beats, harmony] = MELODY[stepIndex];
    const duration = beats * BEAT;
    if (melody && NOTES[melody]) {
      playTone(NOTES[melody], nextNoteTime, Math.min(duration * 1.15, 1.3), 0.068, 'triangle');
      playTone(NOTES[melody] * 2, nextNoteTime, Math.min(duration * 0.55, 0.45), 0.014, 'sine');
    }
    if (harmony && NOTES[harmony]) {
      playTone(NOTES[harmony], nextNoteTime, Math.min(duration * 1.4, 1.5), 0.032, 'sine');
    }
    nextNoteTime += duration;
    stepIndex = (stepIndex + 1) % MELODY.length;
  }
}

function startMusicLoop() {
  if (musicPlaying) return;
  musicPlaying = true;
  if (context) nextNoteTime = Math.max(nextNoteTime, context.currentTime + 0.05);
  scheduleMusic();
  musicTimer = window.setInterval(scheduleMusic, 110);
  syncButtonState();
}

function stopMusicLoop() {
  musicPlaying = false;
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = 0;
  }
  syncButtonState();
}

export async function startMusic() {
  unlockAudioSync();
  setMuted(false);
  const ready = await unlockAudio();
  if (!ready || muted) return false;
  startMusicLoop();
  return true;
}

export async function startMusicIfAllowed() {
  if (muted) return false;
  unlockAudioSync();
  const ready = await unlockAudio();
  if (!ready || muted) return false;
  startMusicLoop();
  return true;
}

document.addEventListener('visibilitychange', () => {
  if (!context) return;
  if (document.hidden) {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = 0;
    }
  } else if (musicPlaying && !muted) {
    void context.resume().then(() => {
      nextNoteTime = context.currentTime + 0.05;
      if (!musicTimer) musicTimer = window.setInterval(scheduleMusic, 110);
    });
  }
});

export function bindMuteButton(control) {
  if (!window.AudioContext && !window.webkitAudioContext) return;
  muteButton = control;
  control.hidden = false;
  syncButtonState();
  control.addEventListener('click', () => {
    unlockAudioSync();
    if (muted || !musicPlaying) {
      void startMusic();
    } else {
      setMuted(true);
    }
  });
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
