import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  AnnouncementItem,
  GameMode,
  Language,
  MatchRecord,
  PlayerDefinition,
  PublicProfile,
  ReportItem,
  StadiumDefinition,
  TournamentItem,
} from '../game/types';
import { isBootstrappedAdmin } from './auth';
import { auth, db } from './config';
import { handleFirestoreError, OperationType } from './errors';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return SAFE_ID_RE.test(cleaned) ? cleaned : fallback;
}

export function makeDefaultProfile(user: User): PublicProfile {
  return {
    uid: user.uid,
    displayName: (user.displayName || user.email?.split('@')[0] || 'Fighter').slice(0, 48),
    photoUrl: (user.photoURL || '').slice(0, 500),
    level: 1,
    xp: 0,
    points: 100,
    coins: 500, // Starter GF Coins
    wins: 0,
    losses: 0,
    goalsScored: 0,
    takedowns: 0,
    selectedPlayerId: 'titan',
    selectedStadiumId: 'pro_arena',
    equippedBallId: 'classic',
    equippedKitId: 'default',
    equippedBootsId: '#111827',
    equippedCelebrationId: 'roar',
    equippedWeaponId: 'gloves',
  };
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (isBootstrappedAdmin(user)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserProfile(user: User, lang: Language): Promise<PublicProfile> {
  const pubPath = `users/${user.uid}/public/profile`;
  const privPath = `users/${user.uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'public', 'profile'));
    if (snap.exists()) {
      const data = snap.data() as PublicProfile;
      return data;
    }
    const profile = makeDefaultProfile(user);
    await setDoc(doc(db, 'users', user.uid, 'public', 'profile'), {
      ...profile,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', user.uid, 'private', 'info'), {
      uid: user.uid,
      email: (user.email || '').slice(0, 200),
      language: lang,
      isBanned: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    // Mirror to public leaderboard
    await setDoc(doc(db, 'leaderboard', user.uid), {
      ...profile,
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (err) {
    // Allow unverified email signup sessions to continue playing gracefully while logging
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      return makeDefaultProfile(user);
    }
    handleFirestoreError(err, OperationType.WRITE, `${pubPath} / ${privPath}`);
  }
}

export async function saveProfileUpdates(
  uid: string,
  updates: Partial<Pick<PublicProfile, 'displayName' | 'photoUrl' | 'selectedPlayerId' | 'selectedStadiumId' | 'equippedBallId' | 'equippedKitId' | 'equippedBootsId' | 'equippedCelebrationId' | 'equippedWeaponId' | 'coins' | 'points' | 'wins' | 'losses' | 'goalsScored' | 'takedowns' | 'level' | 'xp'>>
) {
  const path = `users/${uid}/public/profile`;
  try {
    const safeUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) safeUpdates.displayName = updates.displayName.trim().slice(0, 48);
    if (updates.photoUrl !== undefined) safeUpdates.photoUrl = updates.photoUrl.slice(0, 500);
    if (updates.selectedPlayerId !== undefined) safeUpdates.selectedPlayerId = sanitizeId(updates.selectedPlayerId, 'titan');
    if (updates.selectedStadiumId !== undefined) safeUpdates.selectedStadiumId = sanitizeId(updates.selectedStadiumId, 'pro_arena');
    if (updates.equippedBallId !== undefined) safeUpdates.equippedBallId = sanitizeId(updates.equippedBallId, 'classic');
    if (updates.equippedKitId !== undefined) safeUpdates.equippedKitId = updates.equippedKitId.slice(0, 64);
    if (updates.equippedBootsId !== undefined) safeUpdates.equippedBootsId = updates.equippedBootsId.slice(0, 64);
    if (updates.equippedCelebrationId !== undefined) safeUpdates.equippedCelebrationId = sanitizeId(updates.equippedCelebrationId, 'roar');
    if (updates.equippedWeaponId !== undefined) safeUpdates.equippedWeaponId = sanitizeId(updates.equippedWeaponId, 'gloves');
    if (typeof updates.coins === 'number') safeUpdates.coins = Math.max(0, Math.round(updates.coins));
    if (typeof updates.points === 'number') safeUpdates.points = Math.max(0, Math.round(updates.points));
    if (typeof updates.wins === 'number') safeUpdates.wins = Math.max(0, Math.round(updates.wins));
    if (typeof updates.losses === 'number') safeUpdates.losses = Math.max(0, Math.round(updates.losses));
    if (typeof updates.goalsScored === 'number') safeUpdates.goalsScored = Math.max(0, Math.round(updates.goalsScored));
    if (typeof updates.takedowns === 'number') safeUpdates.takedowns = Math.max(0, Math.round(updates.takedowns));
    if (typeof updates.level === 'number') safeUpdates.level = Math.max(1, Math.round(updates.level));
    if (typeof updates.xp === 'number') safeUpdates.xp = Math.max(0, Math.round(updates.xp));

    await updateDoc(doc(db, 'users', uid, 'public', 'profile'), safeUpdates);
    // Keep leaderboard doc in sync when relevant
    if (
      updates.displayName !== undefined ||
      updates.points !== undefined ||
      updates.wins !== undefined ||
      updates.losses !== undefined ||
      updates.goalsScored !== undefined ||
      updates.level !== undefined
    ) {
      await setDoc(doc(db, 'leaderboard', uid), { uid, ...safeUpdates }, { merge: true });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadOwnedItems(uid: string): Promise<string[]> {
  const path = `users/${uid}/inventory`;
  try {
    const q = query(collection(db, 'users', uid, 'inventory'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function purchaseShopItem(
  uid: string,
  itemId: string,
  category: 'weapon' | 'character' | 'kit' | 'boots' | 'celebration' | 'ball' | 'stadium',
  newCoinBalance: number
) {
  const safeId = sanitizeId(itemId);
  const path = `users/${uid}/inventory/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'inventory', safeId), {
      itemId: safeId,
      category,
      ownerId: uid,
      purchasedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid, 'public', 'profile'), {
      coins: Math.max(0, Math.round(newCoinBalance)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function recordMatchResult(
  uid: string,
  record: {
    opponentName: string;
    mode: GameMode;
    stadiumId: string;
    playerScore: number;
    opponentScore: number;
    takedowns: number;
    result: 'win' | 'loss' | 'draw';
    coinsEarned: number;
    pointsDelta: number;
  }
) {
  const matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `matches/${matchId}`;
  try {
    await setDoc(doc(db, 'matches', matchId), {
      matchId,
      ownerId: uid,
      opponentName: record.opponentName.slice(0, 64),
      mode: record.mode,
      stadiumId: sanitizeId(record.stadiumId, 'pro_arena'),
      playerScore: Math.max(0, Math.round(record.playerScore)),
      opponentScore: Math.max(0, Math.round(record.opponentScore)),
      takedowns: Math.max(0, Math.round(record.takedowns)),
      result: record.result,
      coinsEarned: Math.max(0, Math.round(record.coinsEarned)),
      pointsDelta: Math.round(record.pointsDelta),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadUserMatches(uid: string): Promise<MatchRecord[]> {
  const path = 'matches';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MatchRecord);
  } catch {
    // Fallback without composite index order if index still warming
    try {
      const q2 = query(collection(db, path), where('ownerId', '==', uid), limit(25));
      const snap2 = await getDocs(q2);
      return snap2.docs.map((d) => d.data() as MatchRecord);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
}

export async function loadLeaderboard(): Promise<PublicProfile[]> {
  const path = 'leaderboard';
  try {
    const q = query(collection(db, path), orderBy('points', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch {
    return [];
  }
}

export async function loadTournaments(): Promise<TournamentItem[]> {
  try {
    const q = query(collection(db, 'tournaments'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TournamentItem);
  } catch {
    return [];
  }
}

export async function saveTournamentAdmin(item: TournamentItem) {
  const id = sanitizeId(item.tournamentId, `t_${Date.now()}`);
  const path = `tournaments/${id}`;
  try {
    await setDoc(doc(db, 'tournaments', id), {
      ...item,
      tournamentId: id,
      titleEn: item.titleEn.slice(0, 80),
      titleAr: item.titleAr.slice(0, 80),
      prizeCoins: Math.max(0, Math.round(item.prizeCoins)),
      entryFee: Math.max(0, Math.round(item.entryFee)),
      maxPlayers: Math.max(2, Math.round(item.maxPlayers)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadAnnouncements(): Promise<AnnouncementItem[]> {
  try {
    const q = query(collection(db, 'announcements'), where('active', '==', true), limit(5));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AnnouncementItem);
  } catch {
    return [];
  }
}

export async function saveAnnouncementAdmin(item: AnnouncementItem) {
  const id = sanitizeId(item.announcementId, `ann_${Date.now()}`);
  const path = `announcements/${id}`;
  try {
    await setDoc(doc(db, 'announcements', id), {
      announcementId: id,
      textEn: item.textEn.slice(0, 180),
      textAr: item.textAr.slice(0, 180),
      active: Boolean(item.active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function submitPlayerReport(uid: string, targetName: string, reason: string) {
  const reportId = `r_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reportId,
      reporterId: uid,
      targetName: targetName.trim().slice(0, 64),
      reason: reason.trim().slice(0, 300),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadReportsAdmin(): Promise<ReportItem[]> {
  const path = 'reports';
  try {
    const q = query(collection(db, path), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReportItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateReportStatusAdmin(reportId: string, status: 'open' | 'reviewed' | 'resolved') {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveCustomPlayerAdmin(p: PlayerDefinition) {
  const id = sanitizeId(p.id);
  const path = `players/${id}`;
  try {
    await setDoc(doc(db, 'players', id), {
      playerId: id,
      nameEn: p.nameEn.slice(0, 48),
      nameAr: p.nameAr.slice(0, 48),
      speed: Math.max(50, Math.min(99, Math.round(p.speed))),
      strength: Math.max(50, Math.min(99, Math.round(p.strength))),
      shooting: Math.max(50, Math.min(99, Math.round(p.shooting))),
      dribbling: Math.max(50, Math.min(99, Math.round(p.dribbling))),
      rating: Math.max(50, Math.min(99, Math.round(p.rating))),
      imageUrl: (p.imageUrl || '').slice(0, 500),
      primaryColor: p.primaryColor.slice(0, 16),
      accentColor: p.accentColor.slice(0, 16),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCustomStadiumAdmin(s: StadiumDefinition) {
  const id = sanitizeId(s.id);
  const path = `stadiums/${id}`;
  try {
    await setDoc(doc(db, 'stadiums', id), {
      stadiumId: id,
      nameEn: s.nameEn.slice(0, 64),
      nameAr: s.nameAr.slice(0, 64),
      theme: s.theme,
      imageUrl: (s.imageUrl || '').slice(0, 500),
      defaultLighting: s.defaultLighting,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteReportAdmin(reportId: string) {
  try {
    await deleteDoc(doc(db, 'reports', sanitizeId(reportId)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reports/${reportId}`);
  }
}
