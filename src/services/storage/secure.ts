import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { storageDeleteRaw, storageGetRaw, storageSetRaw, withStorageLock } from './async';

export async function secureGetRaw<T>(key: string): Promise<T | null> {
  if (Platform.OS === 'web') return storageGetRaw<T>(key);
  const raw = await SecureStore.getItemAsync(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function secureSetRaw<T>(key: string, value: T): Promise<void> {
  if (Platform.OS === 'web') {
    await storageSetRaw(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, JSON.stringify(value));
}

export async function secureDeleteRaw(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    await storageDeleteRaw(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function secureGet<T>(key: string): Promise<T | null> {
  return withStorageLock(() => secureGetRaw<T>(key));
}

export async function secureSet<T>(key: string, value: T): Promise<void> {
  return withStorageLock(() => secureSetRaw(key, value));
}

export async function secureDelete(key: string): Promise<void> {
  return withStorageLock(() => secureDeleteRaw(key));
}
