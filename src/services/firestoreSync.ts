import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  AppVersionBounds,
  BrandRecord,
  CalibrationSessionRecord,
  DeviceProfile,
  DeviceSpec,
  PurchaseRecord,
  SavedConfigurationRecord,
  SensitivityProfilePreset,
  UserProfileRecord,
} from '../types/domain';

function tsToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function ensureUserDocument(user: User): Promise<UserProfileRecord> {
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: d.uid,
        email: d.email,
        displayName: d.displayName,
        role: d.email === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : d.role,
        isPremium: Boolean(d.isPremium),
        activeDeviceId: d.activeDeviceId,
        createdAt: tsToIso(d.createdAt),
        updatedAt: tsToIso(d.updatedAt),
      };
    }

    const payload = {
      uid: user.uid,
      email: (user.email || 'user@raizor.local').slice(0, 254),
      displayName: (user.displayName || 'RAIZOR Player').slice(0, 80),
      role: 'user',
      isPremium: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid: user.uid,
      email: payload.email,
      displayName: payload.displayName,
      role: user.email === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : 'user',
      isPremium: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function fetchCatalogFromFirestore(): Promise<{
  brands: BrandRecord[];
  devices: DeviceSpec[];
  presets: SensitivityProfilePreset[];
  appVersions: AppVersionBounds[];
}> {
  try {
    const [brandsSnap, devicesSnap, presetsSnap, versionsSnap] = await Promise.all([
      getDocs(collection(db, 'brands')),
      getDocs(collection(db, 'devices')),
      getDocs(collection(db, 'sensitivityProfiles')),
      getDocs(collection(db, 'appVersions')),
    ]);

    return {
      brands: brandsSnap.docs.map((d) => d.data() as BrandRecord),
      devices: devicesSnap.docs.map((d) => d.data() as DeviceSpec),
      presets: presetsSnap.docs.map((d) => d.data() as SensitivityProfilePreset),
      appVersions: versionsSnap.docs.map((d) => ({
        ...(d.data() as Omit<AppVersionBounds, 'id' | 'publishedAt'>),
        id: d.id,
        publishedAt: tsToIso(d.data().publishedAt),
      })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'catalog');
  }
}

export async function fetchUserConfigs(uid: string): Promise<SavedConfigurationRecord[]> {
  try {
    const q = query(
      collection(db, 'configurationHistory'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        deviceProfileId: data.deviceProfileId,
        deviceLabel: data.deviceLabel,
        profileCode: data.profileCode,
        profileName: data.profileName,
        gameVersion: data.gameVersion,
        versionNumber: data.versionNumber,
        general: data.general,
        redDot: data.redDot,
        scope2x: data.scope2x,
        scope4x: data.scope4x,
        sniperScope: data.sniperScope,
        freeCamera: data.freeCamera,
        fireButtonSize: data.fireButtonSize,
        recommendedDpi: data.recommendedDpi ?? null,
        source: data.source,
        createdAt: tsToIso(data.createdAt),
        syncState: 'synced',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'configurationHistory');
  }
}

export async function saveConfigToFirestore(uid: string, record: SavedConfigurationRecord): Promise<void> {
  const ref = doc(db, 'configurationHistory', record.id);
  try {
    await setDoc(ref, {
      userId: uid,
      ...(record.deviceProfileId ? { deviceProfileId: record.deviceProfileId } : {}),
      deviceLabel: record.deviceLabel.slice(0, 120),
      profileCode: record.profileCode,
      profileName: record.profileName.slice(0, 80),
      gameVersion: record.gameVersion.slice(0, 24),
      versionNumber: record.versionNumber,
      general: record.general,
      redDot: record.redDot,
      scope2x: record.scope2x,
      scope4x: record.scope4x,
      sniperScope: record.sniperScope,
      freeCamera: record.freeCamera,
      fireButtonSize: record.fireButtonSize,
      recommendedDpi: record.recommendedDpi,
      source: record.source,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `configurationHistory/${record.id}`);
  }
}

export async function deleteConfigFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'configurationHistory', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `configurationHistory/${id}`);
  }
}

export async function saveDeviceProfileToFirestore(uid: string, profile: DeviceProfile): Promise<void> {
  const ref = doc(db, 'deviceProfiles', profile.id);
  try {
    await setDoc(ref, {
      userId: uid,
      ...(profile.matchedDeviceId ? { matchedDeviceId: profile.matchedDeviceId } : {}),
      brandName: profile.brandName.slice(0, 64),
      modelName: profile.modelName.slice(0, 100),
      platform: profile.platform,
      osVersion: profile.osVersion.slice(0, 64),
      detectionSource: profile.detectionSource,
      screenWidth: profile.screenWidth,
      screenHeight: profile.screenHeight,
      devicePixelRatio: profile.devicePixelRatio,
      measuredRefreshRateHz: profile.measuredRefreshRateHz,
      ...(profile.ramGb ? { ramGb: profile.ramGb } : {}),
      ...(profile.processor ? { processor: profile.processor.slice(0, 100) } : {}),
      isUnknownDevice: profile.isUnknownDevice,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `deviceProfiles/${profile.id}`);
  }
}

export async function saveCalibrationToFirestore(uid: string, session: CalibrationSessionRecord): Promise<void> {
  const ref = doc(db, 'calibrationSessions', session.id);
  try {
    await setDoc(ref, {
      userId: uid,
      deviceProfileId: session.deviceProfileId,
      sensProfileCode: session.sensProfileCode,
      overshooting: session.overshooting,
      undershooting: session.undershooting,
      aimStability: session.aimStability,
      dragConsistency: session.dragConsistency,
      redDotControl: session.redDotControl,
      closeRangeScore: session.closeRangeScore,
      longRangeScore: session.longRangeScore,
      generalDelta: session.generalDelta,
      redDotDelta: session.redDotDelta,
      scope2xDelta: session.scope2xDelta,
      scope4xDelta: session.scope4xDelta,
      sniperDelta: session.sniperDelta,
      dpiDelta: session.dpiDelta,
      ...(session.notes ? { notes: session.notes.slice(0, 300) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `calibrationSessions/${session.id}`);
  }
}

export async function fetchUserPurchases(uid: string): Promise<PurchaseRecord[]> {
  try {
    const q = query(collection(db, 'purchases'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        platform: data.platform,
        productId: data.productId,
        storeTransactionId: data.storeTransactionId,
        status: data.status,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'purchases');
  }
}

export async function submitPurchasePendingToFirestore(
  uid: string,
  purchaseId: string,
  platform: PurchaseRecord['platform'],
  productId: string,
  storeTransactionId: string
): Promise<void> {
  const ref = doc(db, 'purchases', purchaseId);
  try {
    await setDoc(ref, {
      userId: uid,
      platform,
      productId: productId.slice(0, 80),
      storeTransactionId: storeTransactionId.slice(0, 160),
      status: 'pending_verification',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `purchases/${purchaseId}`);
  }
}

// --- Admin Operations ---
export async function adminUpsertBrand(brand: BrandRecord): Promise<void> {
  const ref = doc(db, 'brands', brand.id);
  try {
    await setDoc(ref, {
      ...brand,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `brands/${brand.id}`);
  }
}

export async function adminUpsertDevice(device: DeviceSpec): Promise<void> {
  const ref = doc(db, 'devices', device.id);
  try {
    await setDoc(ref, {
      ...device,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `devices/${device.id}`);
  }
}

export async function adminUpsertAppVersion(version: AppVersionBounds): Promise<void> {
  const ref = doc(db, 'appVersions', version.id);
  try {
    await setDoc(ref, {
      appVersion: version.appVersion,
      gamePatch: version.gamePatch,
      minSens: version.minSens,
      maxSens: version.maxSens,
      maxSafeDpi: version.maxSafeDpi,
      releaseNotes: version.releaseNotes,
      isCurrent: version.isCurrent,
      publishedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `appVersions/${version.id}`);
  }
}

export async function adminFetchAllUsers(): Promise<UserProfileRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: data.uid,
        email: data.email,
        displayName: data.displayName,
        role: data.role,
        isPremium: Boolean(data.isPremium),
        activeDeviceId: data.activeDeviceId,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminFetchAllPurchases(): Promise<PurchaseRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'purchases'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        platform: data.platform,
        productId: data.productId,
        storeTransactionId: data.storeTransactionId,
        status: data.status,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'purchases');
  }
}

export async function adminUpdatePurchaseStatus(
  purchaseId: string,
  status: PurchaseRecord['status'],
  userId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'purchases', purchaseId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'verified') {
      await updateDoc(doc(db, 'users', userId), {
        isPremium: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${purchaseId}`);
  }
}

export async function adminSeedCatalogToFirestore(
  brands: BrandRecord[],
  devices: DeviceSpec[],
  presets: SensitivityProfilePreset[],
  version: AppVersionBounds
): Promise<void> {
  // Write brands first so device creation satisfies exists(/brands/$(brandId))
  for (const b of brands) {
    await adminUpsertBrand(b);
  }
  for (const d of devices) {
    await adminUpsertDevice(d);
  }
  for (const p of presets) {
    await setDoc(doc(db, 'sensitivityProfiles', p.code), {
      code: p.code,
      name: p.name,
      playstyle: p.playstyle,
      gameVersion: p.gameVersion,
      isPremiumOnly: p.isPremiumOnly,
      isActive: p.isActive,
      generalBias: p.generalBias,
      redDotBias: p.redDotBias,
      scopeBias: p.scopeBias,
      fireButtonBias: p.fireButtonBias,
      updatedAt: serverTimestamp(),
    });
  }
  await adminUpsertAppVersion(version);
}
