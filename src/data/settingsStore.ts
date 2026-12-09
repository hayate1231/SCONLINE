import { INITIAL_RATING, MAX_RATING, MIN_RATING } from '../game/elo';

export interface GameSettings {
  bgmVolume: number;
  seVolume: number;
  initialHp: number;
}

export interface LocalProfilePrefs {
  playerName: string;
  avatarType: 'card' | 'image';
  avatarCardId: string;
  localAvatarImagePath: string;
  cachedRating: number;
  lastReadAnnouncementId: string;
}

const SETTINGS_KEY = 'silent_connect_settings_v1';
const PROFILE_KEY = 'silent_connect_profile_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  bgmVolume: 0.45,
  seVolume: 0.45,
  initialHp: 19,
};

export const DEFAULT_LOCAL_PROFILE: LocalProfilePrefs = {
  playerName: '旅人',
  avatarType: 'card',
  avatarCardId: 'お_1',
  localAvatarImagePath: '',
  cachedRating: INITIAL_RATING,
  lastReadAnnouncementId: '',
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      bgmVolume: typeof parsed.bgmVolume === 'number' ? Math.min(1, Math.max(0, parsed.bgmVolume)) : 0.45,
      seVolume: typeof parsed.seVolume === 'number' ? Math.min(1, Math.max(0, parsed.seVolume)) : 0.45,
      initialHp: 19,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, initialHp: 19 }));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalProfile(): LocalProfilePrefs {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_LOCAL_PROFILE;
    const parsed = JSON.parse(raw) as Partial<LocalProfilePrefs>;
    const cleanName = typeof parsed.playerName === 'string' && parsed.playerName.trim()
      ? parsed.playerName.trim().slice(0, 10)
      : '旅人';
    const ratingNum = typeof parsed.cachedRating === 'number' ? parsed.cachedRating : INITIAL_RATING;
    return {
      playerName: cleanName,
      avatarType: parsed.avatarType === 'image' ? 'image' : 'card',
      avatarCardId: typeof parsed.avatarCardId === 'string' && parsed.avatarCardId.trim() ? parsed.avatarCardId.trim().slice(0, 32) : 'お_1',
      localAvatarImagePath: typeof parsed.localAvatarImagePath === 'string' ? parsed.localAvatarImagePath : '',
      cachedRating: Math.min(MAX_RATING, Math.max(MIN_RATING, Math.round(ratingNum))),
      lastReadAnnouncementId: typeof parsed.lastReadAnnouncementId === 'string' ? parsed.lastReadAnnouncementId : '',
    };
  } catch {
    return DEFAULT_LOCAL_PROFILE;
  }
}

export function saveLocalProfile(profile: LocalProfilePrefs): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export async function cropImageFileToDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const size = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - size) / 2);
        const sy = Math.floor((img.height - size) / 2);
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
          return;
        }
        ctx.drawImage(img, sx, sy, size, size, 0, 0, 256, 256);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}
