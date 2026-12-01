// Sound only: every sound is synthesized with the Web Audio API — no audio files, no
// network. A looping wind bed (filtered noise, louder in a blizzard), plus short blips
// for gathering, eating, crafting, a bear growl and a rescue fanfare. Created lazily on
// the first user gesture; M toggles mute.
export function createAudio() {
  let context = null;
  let master = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      // Wind: two seconds of white noise, looped through a low-pass filter.
      const length = context.sampleRate * 2;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      windGain = context.createGain();
      windGain.gain.value = 0.05;
      source.connect(filter);
      filter.connect(windGain);
      windGain.connect(master);
      source.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(frequency, duration, type, volume, slideTo) {
    if (!ensure() || context === null || master === null) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo !== undefined) oscillator.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  return {
    /** Call from any user gesture so the context is allowed to start. */
    unlock() {
      if (ensure() && context !== null && context.state === 'suspended') context.resume();
    },
    toggleMute() {
      muted = !muted;
      if (master !== null && context !== null) master.gain.setValueAtTime(muted ? 0 : 0.5, context.currentTime);
      return muted;
    },
    setBlizzard(active) {
      if (!ensure() || windGain === null || context === null) return;
      windGain.gain.setTargetAtTime(active ? 0.22 : 0.05, context.currentTime, 0.4);
    },
    gather() {
      tone(660, 0.09, 'sine', 0.25, 880);
      tone(990, 0.07, 'sine', 0.15, 1320);
    },
    craft() {
      tone(180, 0.12, 'square', 0.18, 120);
      tone(320, 0.1, 'triangle', 0.2, 240);
    },
    eat() {
      tone(300, 0.08, 'sine', 0.2, 240);
      tone(420, 0.08, 'sine', 0.18, 360);
    },
    hurt() {
      tone(140, 0.25, 'sawtooth', 0.25, 70);
    },
    growl() {
      tone(70, 0.9, 'sawtooth', 0.22, 45);
      tone(95, 0.7, 'square', 0.1, 60);
    },
    blizzard() {
      tone(220, 0.6, 'sine', 0.12, 440);
    },
    win() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((frequency, index) => {
        window.setTimeout(() => tone(frequency, 0.35, 'triangle', 0.25), index * 140);
      });
    },
    over() {
      tone(220, 0.5, 'triangle', 0.2, 110);
      tone(165, 0.7, 'triangle', 0.18, 82);
    },
  };
}
