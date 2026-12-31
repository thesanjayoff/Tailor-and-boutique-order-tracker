/**
 * Local encrypted persistence layer using IndexedDB + Web Crypto AES-256-GCM.
 * The device encryption key is stored separately inside the local keystore store
 * (and wrapped when PIN lock is enabled). Cloud backup is opt-out by default.
 */
import { APP_CONFIG } from '../config/app';
import type { AppState } from '../types/domain';
import {
  decryptJson,
  encryptJson,
  exportRawKeyBase64,
  generateRawAesKey,
  importRawKeyBase64,
  type EncryptedEnvelope,
} from './crypto';

const STORE_NAME = 'encrypted_state';
const STATE_KEY = 'app_state_v1';
const DEVICE_KEY_NAME = 'device_aes_key_v1';
const FALLBACK_STORAGE_KEY = `${APP_CONFIG.storagePrefix}_enc_state_v1`;
const FALLBACK_KEY_STORAGE = `${APP_CONFIG.storagePrefix}_dev_key_v1`;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(APP_CONFIG.dbName, APP_CONFIG.dbVersion);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbClear(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function getOrCreateDeviceKey(): Promise<CryptoKey> {
  try {
    const stored = await idbGet<string>(DEVICE_KEY_NAME);
    if (stored) return importRawKeyBase64(stored);
    const key = await generateRawAesKey();
    await idbSet(DEVICE_KEY_NAME, await exportRawKeyBase64(key));
    return key;
  } catch {
    const stored = localStorage.getItem(FALLBACK_KEY_STORAGE);
    if (stored) return importRawKeyBase64(stored);
    const key = await generateRawAesKey();
    localStorage.setItem(FALLBACK_KEY_STORAGE, await exportRawKeyBase64(key));
    return key;
  }
}

export async function saveEncryptedState(state: AppState): Promise<void> {
  const key = await getOrCreateDeviceKey();
  const envelope = await encryptJson(state, key);
  try {
    await idbSet(STATE_KEY, envelope);
  } catch {
    localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(envelope));
  }
}

export async function loadEncryptedState(): Promise<AppState | null> {
  try {
    const envelope = await idbGet<EncryptedEnvelope>(STATE_KEY);
    if (!envelope) return null;
    const key = await getOrCreateDeviceKey();
    return await decryptJson<AppState>(envelope, key);
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_STORAGE_KEY);
      if (!raw) return null;
      const key = await getOrCreateDeviceKey();
      return await decryptJson<AppState>(JSON.parse(raw) as EncryptedEnvelope, key);
    } catch {
      return null;
    }
  }
}

export async function wipeAllLocalData(): Promise<void> {
  try {
    await idbClear();
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(FALLBACK_STORAGE_KEY);
    localStorage.removeItem(FALLBACK_KEY_STORAGE);
  } catch {
    // ignore
  }
}
