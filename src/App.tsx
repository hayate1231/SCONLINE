import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { soundManager } from './audio/soundManager';
import {
  AnnouncementsDialog,
  ProfileEditDialog,
  SettingsDialog,
  TutorialDialog,
} from './components/Dialogs';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AnnouncementItem, PlayerProfile } from './data/onlineModels';
import {
  ensurePlayerProfile,
  observeAnnouncements,
  observeMyProfile,
  updateMyProfile,
} from './data/onlineRepository';
import {
  GameSettings,
  loadLocalProfile,
  loadSettings,
  LocalProfilePrefs,
  saveLocalProfile,
  saveSettings,
} from './data/settingsStore';
import { signOutGoogle } from './firebase/auth';
import { auth } from './firebase/client';
import { INITIAL_RATING } from './game/elo';
import { AuthScreen } from './screens/AuthScreen';
import { OfflineGameScreen } from './screens/OfflineGameScreen';
import { OnlineGameScreen } from './screens/OnlineGameScreen';
import { OnlineLobbyScreen } from './screens/OnlineLobbyScreen';
import { TitleScreen } from './screens/TitleScreen';

type AppRoute =
  | { name: 'title' }
  | { name: 'offline'; playerCount: number; matchKey: number }
  | { name: 'online_lobby' }
  | { name: 'online_game'; roomId: string };

export const App: React.FC = () => {
  const [route, setRoute] = useState<AppRoute>({ name: 'title' });
  const [hasEnteredRitual, setHasEnteredRitual] = useState(false);

  const [settings, setSettings] = useState<GameSettings>(() => {
    const loaded = loadSettings();
    soundManager.setVolumes(loaded.bgmVolume, loaded.seVolume);
    return loaded;
  });
  const [localProfile, setLocalProfile] = useState<LocalProfilePrefs>(() => loadLocalProfile());

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [myRemoteProfile, setMyRemoteProfile] = useState<PlayerProfile | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  const [showProfileEdit, setShowProfileEdit] = useState(false);
  const [showAnnouncements, setShowAnnouncements] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showGlobalSettings, setShowGlobalSettings] = useState(false);

  useEffect(() => {
    const onVis = () => soundManager.onVisibilityChange(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Ensure profile + observe announcements & remote rating ONLY when authenticated
  useEffect(() => {
    if (!authReady || !currentUser) {
      setMyRemoteProfile(null);
      setAnnouncements([]);
      return;
    }

    const latestLocal = loadLocalProfile();
    void ensurePlayerProfile(latestLocal.playerName, latestLocal.avatarCardId).catch(() => {});

    const unsubProfile = observeMyProfile((remote) => {
      setMyRemoteProfile(remote);
      if (remote && remote.rating > 0) {
        setLocalProfile((prev) => {
          if (prev.cachedRating === remote.rating) return prev;
          const updated = { ...prev, cachedRating: remote.rating };
          saveLocalProfile(updated);
          return updated;
        });
      }
    });

    const unsubAnnouncements = observeAnnouncements((items) => {
      setAnnouncements(items);
    });

    return () => {
      unsubProfile();
      unsubAnnouncements();
    };
  }, [authReady, currentUser]);

  const handleEnterRitual = () => {
    soundManager.playClick();
    soundManager.startBgmIfNeeded();
    setHasEnteredRitual(true);
  };

  const handleBgmChange = (v: number) => {
    setSettings((prev) => {
      const next = { ...prev, bgmVolume: v };
      saveSettings(next);
      soundManager.setVolumes(next.bgmVolume, next.seVolume);
      return next;
    });
  };

  const handleSeChange = (v: number) => {
    setSettings((prev) => {
      const next = { ...prev, seVolume: v };
      saveSettings(next);
      soundManager.setVolumes(next.bgmVolume, next.seVolume);
      return next;
    });
  };

  const handleSaveProfile = (
    name: string,
    avatarType: 'card' | 'image',
    avatarCardId: string,
    localImagePath: string
  ) => {
    const updated: LocalProfilePrefs = {
      ...localProfile,
      playerName: name,
      avatarType,
      avatarCardId,
      localAvatarImagePath: localImagePath,
    };
    setLocalProfile(updated);
    saveLocalProfile(updated);
    setShowProfileEdit(false);

    if (currentUser) {
      void updateMyProfile(name, avatarCardId).catch(() => {});
    }
  };

  const handleOpenAnnouncements = () => {
    setShowAnnouncements(true);
    const latestId = announcements[0]?.id;
    if (latestId && latestId !== localProfile.lastReadAnnouncementId) {
      const updated = { ...localProfile, lastReadAnnouncementId: latestId };
      setLocalProfile(updated);
      saveLocalProfile(updated);
    }
  };

  const displayedRating = myRemoteProfile?.rating ?? localProfile.cachedRating ?? INITIAL_RATING;
  const latestNoticeId = announcements[0]?.id ?? '';
  const hasUnreadAnnouncements =
    Boolean(latestNoticeId) && latestNoticeId !== localProfile.lastReadAnnouncementId;

  const renderMainScreen = () => {
    if (route.name === 'offline') {
      return (
        <OfflineGameScreen
          key={route.matchKey}
          playerCount={route.playerCount}
          initialHp={settings.initialHp}
          onOpenSettings={() => {
            soundManager.playClick();
            setShowGlobalSettings(true);
          }}
          onReturnToTitle={() => setRoute({ name: 'title' })}
        />
      );
    }

    if (route.name === 'online_lobby') {
      if (!authReady) {
        return (
          <div
            className="min-h-screen w-full flex items-center justify-center text-sm text-[#E5C07B]"
            style={{ background: 'radial-gradient(circle at center, #151E3F 0%, #050811 100%)' }}
          >
            認証状態を確認中...
          </div>
        );
      }
      if (!currentUser) {
        return (
          <AuthScreen
            onBack={() => setRoute({ name: 'title' })}
            onClickSound={() => soundManager.playClick()}
          />
        );
      }
      return (
        <OnlineLobbyScreen
          currentUserId={currentUser.uid}
          userDisplayName={localProfile.playerName || currentUser.displayName || '旅人'}
          localProfile={localProfile}
          onEnteredRoom={(roomCode) => setRoute({ name: 'online_game', roomId: roomCode })}
          onSignOut={() => {
            void signOutGoogle().then(() => setRoute({ name: 'title' }));
          }}
          onBack={() => setRoute({ name: 'title' })}
          onClickSound={() => soundManager.playClick()}
        />
      );
    }

    if (route.name === 'online_game') {
      if (!authReady) {
        return (
          <div
            className="min-h-screen w-full flex items-center justify-center text-sm text-[#E5C07B]"
            style={{ background: 'radial-gradient(circle at center, #141D3D 0%, #050811 100%)' }}
          >
            ルームに接続中...
          </div>
        );
      }
      if (!currentUser) {
        return (
          <AuthScreen
            onBack={() => setRoute({ name: 'title' })}
            onClickSound={() => soundManager.playClick()}
          />
        );
      }
      return (
        <OnlineGameScreen
          roomId={route.roomId}
          currentUserId={currentUser.uid}
          settings={settings}
          onBgmChange={handleBgmChange}
          onSeChange={handleSeChange}
          onExitToLobby={() => setRoute({ name: 'online_lobby' })}
        />
      );
    }

    return (
      <TitleScreen
        hasEnteredRitual={hasEnteredRitual}
        profile={localProfile}
        displayedRating={displayedRating}
        hasUnreadAnnouncements={hasUnreadAnnouncements}
        onEnterRitual={handleEnterRitual}
        onOpenProfileEdit={() => setShowProfileEdit(true)}
        onOpenAnnouncements={handleOpenAnnouncements}
        onStartOffline={(playerCount) => {
          soundManager.playStart();
          setRoute({ name: 'offline', playerCount, matchKey: Date.now() });
        }}
        onOpenOnline={() => setRoute({ name: 'online_lobby' })}
        onOpenTutorial={() => setShowTutorial(true)}
        onOpenSettings={() => setShowGlobalSettings(true)}
        onClickSound={() => soundManager.playClick()}
      />
    );
  };

  return (
    <ErrorBoundary>
      {renderMainScreen()}

      {showProfileEdit && (
        <ProfileEditDialog
          currentProfile={localProfile}
          currentRating={displayedRating}
          onSave={handleSaveProfile}
          onDismiss={() => setShowProfileEdit(false)}
          onButtonSound={() => soundManager.playClick()}
        />
      )}

      {showAnnouncements && (
        <AnnouncementsDialog
          announcements={announcements}
          onDismiss={() => setShowAnnouncements(false)}
          onButtonSound={() => soundManager.playClick()}
        />
      )}

      {showTutorial && (
        <TutorialDialog
          onDismiss={() => setShowTutorial(false)}
          onButtonSound={() => soundManager.playClick()}
        />
      )}

      {showGlobalSettings && (
        <SettingsDialog
          settings={settings}
          inGame={route.name === 'offline'}
          onBgmChange={handleBgmChange}
          onSeChange={handleSeChange}
          onReturnOrForfeit={() => {
            setShowGlobalSettings(false);
            setRoute({ name: 'title' });
          }}
          onDismiss={() => setShowGlobalSettings(false)}
          onButtonSound={() => soundManager.playClick()}
        />
      )}
    </ErrorBoundary>
  );
};

export default App;
