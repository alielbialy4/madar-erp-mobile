import AsyncStorage from '@react-native-async-storage/async-storage';
import { storageDeleteRaw, storageGetRaw, storageSetRaw, withStorageLock } from './async';
import { secureDeleteRaw, secureGetRaw, secureSetRaw } from './secure';

export type StorageTransaction = {
  get: typeof storageGetRaw;
  set: typeof storageSetRaw;
  delete: typeof storageDeleteRaw;
  secureGet: typeof secureGetRaw;
  secureSet: typeof secureSetRaw;
  secureDelete: typeof secureDeleteRaw;
  allKeys: () => Promise<string[]>;
  multiRemove: (keys: string[]) => Promise<void>;
};

const rawStorage: StorageTransaction = {
  get: storageGetRaw,
  set: storageSetRaw,
  delete: storageDeleteRaw,
  secureGet: secureGetRaw,
  secureSet: secureSetRaw,
  secureDelete: secureDeleteRaw,
  allKeys: async () => [...await AsyncStorage.getAllKeys()],
  multiRemove: (keys) => AsyncStorage.multiRemove(keys),
};

/** Use raw transaction methods only inside this callback; wrapped storage calls would re-enter the lock. */
export function withStorageTransaction<T>(task: (storage: StorageTransaction) => Promise<T>): Promise<T> {
  return withStorageLock(() => task(rawStorage));
}
