import React, { useEffect, useState } from 'react';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import {
  Award,
  Check,
  Coins,
  Lock,
  LogOut,
  Palette,
  Settings,
  Shield,
  Smartphone,
  Trophy,
} from 'lucide-react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ACHIEVEMENTS_DEF,
  AVATAR_CATALOG,
  AVATAR_SWATCHES,
  GAMES_CATALOG,
  computeLevelAndRemainder,
} from '../data/catalog';
import {
  adminToggleSuspendUser,
  subscribeReportsForAdmin,
  updateProfileDetails,
  updateReportStatus,
  updateUsernameUnique,
} from '../services/firestoreService';
import {
  AvatarConfig,
  MatchRecord,
  PrivacySettings,
  UserPrivateAccount,
  UserProfile,
  UserReport,
} from '../types/vikku';
import { AvatarSvg } from './AvatarSvg';

interface ProfileViewProps {
  profile: UserProfile;
  privateAccount: UserPrivateAccount | null;
  friendsCount: number;
  recentMatches: MatchRecord[];
  onOpenAndroidGuide: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  privateAccount,
  friendsCount,
  recentMatches,
  onOpenAndroidGuide,
}) => {
  const [tab, setTab] = useState<'avatar' | 'stats' | 'settings' | 'moderation'>('avatar');
  const [draftAvatar, setDraftAvatar] = useState<AvatarConfig>(profile.avatarConfig);
  const [avatarCat, setAvatarCat] = useState<'hairStyle' | 'outfit' | 'accessory' | 'frame'>('hairStyle');
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState('');

  // Settings state
  const [newUsername, setNewUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio || '');
  const [privacy, setPrivacy] = useState<PrivacySettings>(profile.privacy);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Admin moderation state
  const isAdminUser = privateAccount?.email === 'vivekguildglorybot2@gmail.com';
  const [reports, setReports] = useState<UserReport[]>([]);

  useEffect(() => {
    setDraftAvatar(profile.avatarConfig);
    setNewUsername(profile.username);
    setBio(profile.bio || '');
    setPrivacy(profile.privacy);
  }, [profile]);

  useEffect(() => {
    if (!isAdminUser) return;
    const unsub = subscribeReportsForAdmin(setReports);
    return () => unsub();
  }, [isAdminUser]);

  const levelInfo = computeLevelAndRemainder(profile.xp);
  const xpPct = Math.min(100, Math.round((levelInfo.currentLevelXp / levelInfo.nextLevelXp) * 100));
  const winRate = profile.gamesPlayed > 0 ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0;

  const handleSaveAvatar = async () => {
    setSavingAvatar(true);
    setAvatarMsg('');
    try {
      await updateProfileDetails(profile.uid, { avatarConfig: draftAvatar });
      setAvatarMsg('Avatar appearance saved.');
    } catch (err) {
      setAvatarMsg(err instanceof Error ? err.message : 'Failed to save avatar.');
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleUnlockItem = async (itemId: string) => {
    setSavingAvatar(true);
    setAvatarMsg('');
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/avatar/unlock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          itemId,
          currentCoins: profile.coins,
          currentLevel: profile.level,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAvatarMsg(data.error || 'Could not unlock item.');
        return;
      }

      const nextUnlocked = Array.from(new Set([...profile.unlockedItems, itemId]));
      const nextAchievements = profile.achievements.includes('collector')
        ? profile.achievements
        : [...profile.achievements, 'collector'];
      const cat = AVATAR_CATALOG.find((x) => x.id === itemId)?.category;
      const nextConfig = cat ? { ...draftAvatar, [cat]: itemId } : draftAvatar;
      setDraftAvatar(nextConfig);

      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          coins: Math.max(0, profile.coins - data.cost),
          unlockedItems: nextUnlocked,
          achievements: nextAchievements,
          avatarConfig: nextConfig,
          updatedAt: serverTimestamp(),
        });
        setAvatarMsg('Unlocked and equipped!');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
      }
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg('');
    try {
      if (newUsername.trim() !== profile.username) {
        await updateUsernameUnique(profile, newUsername);
      }
      await updateProfileDetails(profile.uid, { bio, privacy });
      setSettingsMsg('Account settings saved.');
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!privateAccount?.email) return;
    setSettingsMsg('');
    try {
      await sendPasswordResetEmail(auth, privateAccount.email);
      setSettingsMsg(`Password reset email sent to ${privateAccount.email}.`);
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : 'Could not send reset email.');
    }
  };

  const handleLogout = async () => {
    try {
      await updateProfileDetails(profile.uid, { online: false, currentRoomId: '', currentGame: '' });
    } catch {
      // ignore
    }
    await signOut(auth);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header Profile Card */}
      <section className="p-6 rounded-3xl bg-[#131728] border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <AvatarSvg config={tab === 'avatar' ? draftAvatar : profile.avatarConfig} size={84} />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold font-display text-white">{profile.username}</h1>
              <span className="text-xs font-mono-nums text-violet-300">{profile.vikkuId}</span>
            </div>
            <p className="text-sm text-slate-400">{profile.bio || 'Social party gamer on VikkuPlay'}</p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 pt-1">
              <span>Level {levelInfo.level}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums">{profile.coins} Coins</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums">{friendsCount} Friends</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenAndroidGuide}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4 text-blue-400" />
            Android APK Setup
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </section>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setTab('avatar')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            tab === 'avatar' ? 'bg-violet-600 text-white' : 'bg-[#131728] text-slate-300 border border-white/10'
          }`}
        >
          <Palette className="w-4 h-4" />
          Avatar Studio
        </button>
        <button
          type="button"
          onClick={() => setTab('stats')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            tab === 'stats' ? 'bg-violet-600 text-white' : 'bg-[#131728] text-slate-300 border border-white/10'
          }`}
        >
          <Trophy className="w-4 h-4" />
          Stats &amp; Achievements
        </button>
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            tab === 'settings' ? 'bg-violet-600 text-white' : 'bg-[#131728] text-slate-300 border border-white/10'
          }`}
        >
          <Settings className="w-4 h-4" />
          Account &amp; Privacy
        </button>
        {isAdminUser && (
          <button
            type="button"
            onClick={() => setTab('moderation')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
              tab === 'moderation' ? 'bg-pink-600 text-white' : 'bg-[#131728] text-slate-300 border border-white/10'
            }`}
          >
            <Shield className="w-4 h-4" />
            Moderation ({reports.filter((r) => r.status === 'open').length})
          </button>
        )}
      </div>

      {/* TAB 1: AVATAR STUDIO */}
      {tab === 'avatar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 p-6 rounded-2xl bg-[#131728] border border-white/10 flex flex-col items-center gap-5">
            <AvatarSvg config={draftAvatar} size={150} />
            <div className="w-full space-y-3">
              <div>
                <p className="text-xs font-semibold text-slate-400 mb-2">Skin Tone</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_SWATCHES.skin.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setDraftAvatar((a) => ({ ...a, skinColor: hex }))}
                      className={`w-8 h-8 rounded-full border-2 ${
                        draftAvatar.skinColor === hex ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Skin color ${hex}`}
                    />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 mb-2">Hair Color</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_SWATCHES.hair.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setDraftAvatar((a) => ({ ...a, hairColor: hex }))}
                      className={`w-8 h-8 rounded-full border-2 ${
                        draftAvatar.hairColor === hex ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Hair color ${hex}`}
                    />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 mb-2">Outfit Accent</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_SWATCHES.outfit.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setDraftAvatar((a) => ({ ...a, outfitColor: hex }))}
                      className={`w-8 h-8 rounded-full border-2 ${
                        draftAvatar.outfitColor === hex ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Outfit color ${hex}`}
                    />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 mb-2">Backdrop</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_SWATCHES.bg.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setDraftAvatar((a) => ({ ...a, bgColor: hex }))}
                      className={`w-8 h-8 rounded-full border-2 ${
                        draftAvatar.bgColor === hex ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Background color ${hex}`}
                    />
                  ))}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={savingAvatar}
              onClick={handleSaveAvatar}
              className="w-full min-h-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
            >
              {savingAvatar ? 'Saving...' : 'Save Avatar Look'}
            </button>
            {avatarMsg && <p className="text-xs text-emerald-400 text-center">{avatarMsg}</p>}
          </div>

          <div className="lg:col-span-8 p-6 rounded-2xl bg-[#131728] border border-white/10 space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2 overflow-x-auto">
                {(
                  [
                    ['hairStyle', 'Hairstyles'],
                    ['outfit', 'Outfits'],
                    ['accessory', 'Accessories'],
                    ['frame', 'Profile Frames'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAvatarCat(key)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
                      avatarCat === key ? 'bg-violet-600 text-white' : 'bg-[#0B0D17] text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="text-xs font-mono-nums text-amber-300 inline-flex items-center gap-1.5">
                <Coins className="w-4 h-4" />
                {profile.coins} Coins
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {AVATAR_CATALOG.filter((item) => item.category === avatarCat).map((item) => {
                const isUnlocked = item.cost === 0 || profile.unlockedItems.includes(item.id);
                const isEquipped = draftAvatar[item.category] === item.id;
                const previewConfig = { ...draftAvatar, [item.category]: item.id };

                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                      isEquipped
                        ? 'bg-violet-600/15 border-violet-500/60'
                        : 'bg-[#0B0D17] border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <AvatarSvg config={previewConfig} size={48} />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{item.name}</div>
                        <div className="text-xs text-slate-400">
                          {isUnlocked ? 'Unlocked' : `${item.cost} Coins · Lvl ${item.minLevel}+`}
                        </div>
                      </div>
                    </div>

                    {isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => setDraftAvatar((a) => ({ ...a, [item.category]: item.id }))}
                        className={`min-h-[38px] w-full rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                          isEquipped
                            ? 'bg-violet-600 text-white'
                            : 'bg-white/5 hover:bg-white/10 text-slate-200'
                        }`}
                      >
                        {isEquipped && <Check className="w-3.5 h-3.5" />}
                        {isEquipped ? 'Equipped' : 'Equip'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={savingAvatar || profile.coins < item.cost || profile.level < item.minLevel}
                        onClick={() => handleUnlockItem(item.id)}
                        className="min-h-[38px] w-full rounded-xl bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-45 border border-amber-500/40 text-amber-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Unlock ({item.cost})
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STATS & ACHIEVEMENTS */}
      {tab === 'stats' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-[#131728] border border-white/10">
              <p className="text-xs text-slate-400">Level &amp; XP</p>
              <p className="text-2xl font-extrabold font-mono-nums text-white mt-1">Lvl {levelInfo.level}</p>
              <div className="h-1.5 rounded-full bg-white/10 mt-2 overflow-hidden">
                <div className="h-full bg-violet-500" style={{ width: `${xpPct}%` }} />
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-[#131728] border border-white/10">
              <p className="text-xs text-slate-400">Games Played</p>
              <p className="text-2xl font-extrabold font-mono-nums text-white mt-1">{profile.gamesPlayed}</p>
              <p className="text-xs text-slate-400 mt-1 font-mono-nums">{profile.weeklyXp} Weekly XP</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#131728] border border-white/10">
              <p className="text-xs text-slate-400">Victories</p>
              <p className="text-2xl font-extrabold font-mono-nums text-white mt-1">{profile.wins}</p>
              <p className="text-xs text-emerald-400 mt-1 font-mono-nums">{winRate}% Win Rate</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#131728] border border-white/10">
              <p className="text-xs text-slate-400">Login Streak</p>
              <p className="text-2xl font-extrabold font-mono-nums text-white mt-1">{profile.streakDays} Days</p>
              <p className="text-xs text-amber-300 mt-1 font-mono-nums">{profile.coins} Coins</p>
            </div>
          </div>

          <section className="p-6 rounded-2xl bg-[#131728] border border-white/10 space-y-4">
            <h2 className="text-lg font-bold font-display text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-violet-400" />
              Achievements
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.entries(ACHIEVEMENTS_DEF).map(([id, def]) => {
                const earned = profile.achievements.includes(id);
                return (
                  <div
                    key={id}
                    className={`p-4 rounded-xl border ${
                      earned
                        ? 'bg-violet-600/10 border-violet-500/40'
                        : 'bg-[#0B0D17] border-white/5 opacity-60'
                    }`}
                  >
                    <div className="text-sm font-bold text-white">{def.title}</div>
                    <div className="text-xs text-slate-400 mt-1">{def.description}</div>
                    <div className="text-xs mt-2 font-semibold text-violet-300">
                      {earned ? 'Earned' : 'Locked'}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="p-6 rounded-2xl bg-[#131728] border border-white/10 space-y-4">
            <h2 className="text-lg font-bold font-display text-white">Recent Match History</h2>
            {recentMatches.length === 0 ? (
              <p className="text-sm text-slate-400">Play a multiplayer match to record your match history.</p>
            ) : (
              <div className="space-y-2.5">
                {recentMatches.map((m) => {
                  const g = GAMES_CATALOG.find((x) => x.id === m.gameType);
                  const myRes = m.results.find((r) => r.uid === profile.uid);
                  return (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-xl bg-[#0B0D17] border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-bold text-white">{g?.title || m.gameType}</div>
                        <div className="text-xs text-slate-400">
                          Room {m.roomId} · Winner: {m.winnerUsername}
                        </div>
                      </div>
                      {myRes && (
                        <div className="text-right font-mono-nums text-xs">
                          <div className="text-white font-semibold">Rank #{myRes.rank} · {myRes.score} pts</div>
                          <div className="text-emerald-400">+{myRes.xpEarned} XP · +{myRes.coinsEarned} Coins</div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: ACCOUNT & PRIVACY */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="p-6 rounded-2xl bg-[#131728] border border-white/10 space-y-5 max-w-2xl">
          <h2 className="text-lg font-bold font-display text-white">Account &amp; Privacy Settings</h2>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 block">Unique Username</label>
            <input
              type="text"
              minLength={3}
              maxLength={24}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 block">Player Bio</label>
            <input
              type="text"
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">Last Seen Visibility</label>
              <select
                value={privacy.showLastSeen}
                onChange={(e) =>
                  setPrivacy((p) => ({ ...p, showLastSeen: e.target.value as PrivacySettings['showLastSeen'] }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white"
              >
                <option value="everyone">Everyone</option>
                <option value="friends">Friends Only</option>
                <option value="nobody">Hidden</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">Room Invites</label>
              <select
                value={privacy.allowInvites}
                onChange={(e) =>
                  setPrivacy((p) => ({ ...p, allowInvites: e.target.value as PrivacySettings['allowInvites'] }))
                }
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white"
              >
                <option value="everyone">Everyone</option>
                <option value="friends">Friends Only</option>
                <option value="nobody">Disable Invites</option>
              </select>
            </div>
          </div>

          {settingsMsg && <p className="text-xs text-violet-300">{settingsMsg}</p>}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
            >
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>
            {privateAccount?.email && (
              <button
                type="button"
                onClick={handlePasswordReset}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-sm font-semibold"
              >
                Send Password Reset Email
              </button>
            )}
          </div>
        </form>
      )}

      {/* TAB 4: ADMIN MODERATION */}
      {tab === 'moderation' && isAdminUser && (
        <section className="p-6 rounded-2xl bg-[#131728] border border-white/10 space-y-4">
          <h2 className="text-lg font-bold font-display text-white">Moderation Queue</h2>
          {reports.length === 0 ? (
            <p className="text-sm text-slate-400">No user reports submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-xl bg-[#0B0D17] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-white">
                      Target: {rep.targetUsername || rep.targetUid} · {rep.reason}
                    </div>
                    {rep.details && <p className="text-xs text-slate-400">{rep.details}</p>}
                    <p className="text-xs text-slate-500">Status: {rep.status}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {rep.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => updateReportStatus(rep.id, 'resolved')}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                      >
                        Resolve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => adminToggleSuspendUser(rep.targetUid, true)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-semibold"
                    >
                      Suspend User
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
