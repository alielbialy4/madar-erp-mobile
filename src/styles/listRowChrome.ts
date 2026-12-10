import { StyleSheet } from 'react-native';
import type { AppColors } from '@/constants/colors';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

/** Shared operational list-row chrome — crisp Web table-row dividers with subtle hover surface. */
export function createListRowChrome(c: AppColors) {
  return StyleSheet.create({
    card: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm + 2,
      minHeight: 56,
      borderRadius: 0,
      borderBottomWidth: 1,
      borderBottomColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    cardPressed: {
      backgroundColor: c.surfaceHover,
    },
    iconWrap: {
      width: 34,
      height: 34,
      borderRadius: radius.control,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    content: { flex: 1, gap: 2, minWidth: 0 },
    trailing: { alignItems: 'flex-end', gap: spacing.xs },
  });
}
