import { storageGet, storageKeys, storageSet } from '@/services/storage';
import type { PrinterOwner } from './printerScope';

export type LegacyPrinterRecoveryClaims = {
  profiles: Record<string, Pick<PrinterOwner, 'tenant_slug' | 'device_id'>>;
  jobs: Record<string, PrinterOwner>;
};

const EMPTY_CLAIMS: LegacyPrinterRecoveryClaims = { profiles: {}, jobs: {} };
let recoveryLock: Promise<void> = Promise.resolve();

export async function getLegacyPrinterRecoveryClaims(): Promise<LegacyPrinterRecoveryClaims> {
  const raw = await storageGet<Partial<LegacyPrinterRecoveryClaims>>(storageKeys.printerRecoveryClaims);
  return {
    profiles: raw?.profiles && typeof raw.profiles === 'object' ? raw.profiles : {},
    jobs: raw?.jobs && typeof raw.jobs === 'object' ? raw.jobs : {},
  };
}

/** Serialize local recovery claims so two rapid account actions cannot claim one legacy row. */
export async function withLegacyPrinterRecoveryLock<T>(work: () => Promise<T>): Promise<T> {
  const previous = recoveryLock;
  let release!: () => void;
  recoveryLock = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  try { return await work(); } finally { release(); }
}

export async function saveLegacyPrinterRecoveryClaims(claims: LegacyPrinterRecoveryClaims): Promise<void> {
  await storageSet(storageKeys.printerRecoveryClaims, claims ?? EMPTY_CLAIMS);
}
