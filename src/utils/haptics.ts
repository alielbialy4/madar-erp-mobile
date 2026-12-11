import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

let lastHapticTimestamp = 0;
const MIN_SELECTION_INTERVAL_MS = 70;

function canTrigger(minIntervalMs = 0): boolean {
  if (Platform.OS === 'web') return false;
  const now = Date.now();
  if (minIntervalMs > 0 && now - lastHapticTimestamp < minIntervalMs) {
    return false;
  }
  lastHapticTimestamp = now;
  return true;
}

/**
 * MADAR SIGNATURE Haptic Vocabulary
 * Web-safe no-op fallbacks and rate-limited selection feedback so rapid cashier
 * cart/quantity taps remain crisp without continuous vibration fatigue.
 */
export const haptics = {
  /** Light tactile tick for tabs, chips, switches, checkboxes, and pickers */
  selection(): void {
    if (!canTrigger(MIN_SELECTION_INTERVAL_MS)) return;
    void Haptics.selectionAsync().catch(() => {});
  },

  /** Medium confirmation for primary operational actions (checkout open, send to kitchen, shift action) */
  confirm(): void {
    if (!canTrigger(40)) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  },

  /** Subtle completion for gesture snap or swipe action threshold */
  gestureComplete(): void {
    if (!canTrigger(60)) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },

  /** Authoritative business mutation succeeded (completed sale, saved record, synced batch) */
  success(): void {
    if (!canTrigger(120)) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },

  /** Validation alert, discount cap, stock warning, or offline transition */
  warning(): void {
    if (!canTrigger(120)) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },

  /** Failed mutation, permission block, or destructive warning */
  error(): void {
    if (!canTrigger(120)) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  },
} as const;

export const hapticLight = () => {
  haptics.selection();
};
export const hapticMedium = () => {
  haptics.confirm();
};
export const hapticSuccess = () => {
  haptics.success();
};
export const hapticWarning = () => {
  haptics.warning();
};
export const hapticError = () => {
  haptics.error();
};
