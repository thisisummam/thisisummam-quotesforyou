const buffers = new Map<string, AudioBuffer | null>();

function audioContext(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const scoped = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext || scoped.webkitAudioContext || null;
}

class AudioBus {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private failed = new Set<string>();

  unlock() {
    const Context = audioContext();
    if (!Context) return;
    if (!this.ctx) {
      this.ctx = new Context();
      this.sfxGain = this.ctx.createGain();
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

  playClose() {
    this.playSfx("./assets/close.mp3");
  }

  playHold() {
    this.playSfx("./assets/hold.mp3");
  }

  playSfx(url: string) {
    this.unlock();
    void this.spawn(url, this.sfxGain);
  }

  private async spawn(url: string, gain: GainNode | null) {
    if (!this.ctx || !gain) return;
    const buffer = await this.load(url);
    if (!buffer || !this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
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