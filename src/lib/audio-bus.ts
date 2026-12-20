declare const __MUSIC_TRACKS__: string[] | undefined;

const TRACKS: string[] =
  typeof __MUSIC_TRACKS__ !== "undefined" && Array.isArray(__MUSIC_TRACKS__)
    ? __MUSIC_TRACKS__
    : [];

const buffers = new Map<string, AudioBuffer | null>();

function audioContext(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const scoped = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext || scoped.webkitAudioContext || null;
}

class AudioBus {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private lastTrack: string | null = null;
  private token = 0;
  private failed = new Set<string>();
  private musicMuted = false;

  unlock() {
    const Context = audioContext();
    if (!Context) return;
    if (!this.ctx) {
      this.ctx = new Context();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  playClick() {
    this.playSfx("./assets/click.mp3");
  }

  playOpen() {
    this.playSfx("./assets/open.mp3");
  }

  playHold() {
  this.playSfx("./assets/hold.mp3");
  }

  playSfx(url: string) {
    this.unlock();
    void this.spawn(url, this.sfxGain, false);
  }

  setMusicMuted(muted: boolean) {
    this.musicMuted = muted;
    if (!this.ctx || !this.musicGain || !this.musicSource) return;
    const now = this.ctx.currentTime;
    const current = this.musicGain.gain.value;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(current, now);
    this.musicGain.gain.linearRampToValueAtTime(muted ? 0 : 0.58, now + (muted ? 0.15 : 0.25));
  }

  hasActiveMusic() {
    return this.musicSource != null;
  }

  startMusic() {
    if (this.musicMuted) return;
    this.unlock();
    const token = ++this.token;
    void this.fadeCurrent(0.35).then(async () => {
      if (token !== this.token || !this.ctx || !this.musicGain) return;
      const available = TRACKS.filter((track) => !this.failed.has(track));
      const pool = available.filter((track) => track !== this.lastTrack);
      const choices = pool.length ? pool : available;
      if (!choices.length) return;
      const url = choices[Math.floor(Math.random() * choices.length)] ?? choices[0];
      if (!url) return;
      this.lastTrack = url;
      const buffer = await this.load(url);
      if (this.musicMuted || token !== this.token || !buffer || !this.ctx || !this.musicGain) return;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(this.musicGain);
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(0, now);
      source.start();
      this.musicGain.gain.linearRampToValueAtTime(0.58, now + 1.2);
      this.musicSource = source;
    });
  }

  stopMusic() {
    this.token += 1;
    void this.fadeCurrent(0.65);
  }

  private async fadeCurrent(seconds: number) {
    const source = this.musicSource;
    this.musicSource = null;
    if (!this.ctx || !this.musicGain || !source) return;
    const now = this.ctx.currentTime;
    const current = this.musicGain.gain.value;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(current, now);
    this.musicGain.gain.linearRampToValueAtTime(0, now + seconds);
    await new Promise((resolve) => window.setTimeout(resolve, seconds * 1000 + 30));
    try {
      source.stop();
    } catch {
      // The source may already have ended.
    }
  }

  private async spawn(url: string, gain: GainNode | null, loop: boolean) {
    if (!this.ctx || !gain) return;
    const buffer = await this.load(url);
    if (!buffer || !this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.connect(gain);
    source.start();
  }

  private async load(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx || this.failed.has(url)) return null;
    if (buffers.has(url)) return buffers.get(url) ?? null;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      const encoded = await response.arrayBuffer();
      const buffer = await this.ctx.decodeAudioData(encoded.slice(0));
      buffers.set(url, buffer);
      return buffer;
    } catch {
      this.failed.add(url);
      buffers.set(url, null);
      return null;
    }
  }
}

export const audio = new AudioBus();