class WebSoundManager {
  private bgmAudio: HTMLAudioElement | null = null;
  private seTemplates: Record<string, HTMLAudioElement> = {};
  private bgmVolume = 0.45;
  private seVolume = 0.45;
  private bgmEnabledByUser = false;

  private readonly soundUrls: Record<string, string> = {
    win: '/audio/se_win.mp3',
    lose: '/audio/se_lose.mp3',
    damage: '/audio/se_damage.mp3',
    noDamage: '/audio/se_no_damage.mp3',
    click: '/audio/se_click.mp3',
    fiveMojiWin: '/audio/se_5moji_win.mp3',
    start: '/audio/se_start.mp3',
    cardReveal: '/audio/se_card_reveal.mp3',
    cardSelect: '/audio/se_card_select.mp3',
    draw: '/audio/se_draw.mp3',
  };

  private ensureBgm(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.bgmAudio) {
      const audio = new Audio('/audio/bgm.mp3');
      audio.loop = true;
      audio.volume = this.bgmVolume;
      this.bgmAudio = audio;
    }
    return this.bgmAudio;
  }

  startBgmIfNeeded() {
    this.bgmEnabledByUser = true;
    const bgm = this.ensureBgm();
    if (!bgm) return;
    bgm.volume = this.bgmVolume;
    if (bgm.paused) {
      void bgm.play().catch(() => {
        // Ignore browser autoplay block until next gesture
      });
    }
  }

  setVolumes(bgm: number, se: number) {
    this.bgmVolume = Math.min(1, Math.max(0, bgm));
    this.seVolume = Math.min(1, Math.max(0, se));
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.bgmVolume;
    }
  }

  onVisibilityChange(hidden: boolean) {
    if (!this.bgmAudio) return;
    if (hidden) {
      if (!this.bgmAudio.paused) this.bgmAudio.pause();
    } else if (this.bgmEnabledByUser && this.bgmAudio.paused) {
      void this.bgmAudio.play().catch(() => {});
    }
  }

  private playSound(key: string, multiplier = 1.0) {
    if (typeof window === 'undefined') return;
    const vol = Math.min(1, Math.max(0, this.seVolume * multiplier));
    if (vol <= 0) return;
    const url = this.soundUrls[key];
    if (!url) return;
    try {
      let template = this.seTemplates[key];
      if (!template) {
        template = new Audio(url);
        this.seTemplates[key] = template;
      }
      const instance = template.cloneNode(true) as HTMLAudioElement;
      instance.volume = vol;
      void instance.play().catch(() => {});
    } catch {
      // Ignore audio decode errors
    }
  }

  playWin() { this.playSound('win'); }
  playLose() { this.playSound('lose'); }
  playDamage() { this.playSound('damage'); }
  playNoDamage() { this.playSound('noDamage'); }
  playClick() { this.playSound('click', 0.85); }
  play5MojiWin() { this.playSound('fiveMojiWin'); }
  playStart() { this.playSound('start', 0.65); }
  playCardReveal() { this.playSound('cardReveal', 0.65); }
  playCardSelect() { this.playSound('cardSelect'); }
  playDraw() { this.playSound('draw'); }
}

export const soundManager = new WebSoundManager();
