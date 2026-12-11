import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { appWritingDirection, flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';

type Props = {
  metaText?: string;
  onRefresh?: () => void;
  isLoading?: boolean;
  refreshLabel?: string;
};

export function HeroRefreshFooter({
  metaText,
  onRefresh,
  isLoading,
  refreshLabel,
}: Props) {
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const resolvedRefreshLabel =
    refreshLabel ?? (lang === 'en' ? 'Refresh' : lang === 'fr' ? 'Actualiser' : 'تحديث');
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);

  if (!metaText && !onRefresh) return null;

  return (
    <View style={styles.row}>
      {metaText ? (
        <View style={styles.metaPill}>
          <AppText style={styles.meta}>{metaText}</AppText>
        </View>
      ) : null}
      {onRefresh ? (
        <Pressable
          onPress={onRefresh}
          disabled={isLoading}
          style={({ pressed }) => [styles.refreshBtn, flexRow, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel={resolvedRefreshLabel}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={c.textMuted} />
          ) : (
            <AppIcon name="refresh" size={15} color={c.textMuted} />
          )}
          <AppText style={styles.refreshLabel}>{resolvedRefreshLabel}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    row: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      width: '100%',
      flexWrap: 'wrap',
    },
    metaPill: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      maxWidth: '100%',
    },
    meta: {
      ...textStart,
      fontSize: 11,
      fontFamily: fonts.medium,
      color: c.textCaption,
      writingDirection: appWritingDirection,
    },
    refreshBtn: {
      gap: spacing.xs,
      paddingHorizontal: spacing.sm + 2,
      minHeight: 34,
      borderRadius: radius.control,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      alignItems: 'center',
    },
    refreshLabel: {
      fontSize: 12,
      fontFamily: fonts.bold,
      color: c.textMuted,
    },
  });
}
