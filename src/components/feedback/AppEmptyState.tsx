import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { appWritingDirection } from '@/constants/layout';

export type EmptyStateKind =
  | 'no-records'
  | 'no-search'
  | 'no-filter'
  | 'no-permission'
  | 'feature-disabled'
  | 'offline';

type Props = {
  kind?: EmptyStateKind;
  title?: string;
  message?: string;
  icon?: string;
  action?: React.ReactNode;
  ctaLabel?: string;
  onCtaPress?: () => void;
};

const KIND_ICON: Record<EmptyStateKind, string> = {
  'no-records': 'package',
  'no-search': 'search-off',
  'no-filter': 'filter-list',
  'no-permission': 'lock-outline',
  'feature-disabled': 'shield',
  offline: 'wifi-off',
};

export function AppEmptyState({
  kind = 'no-records',
  title,
  message,
  icon,
  action,
  ctaLabel,
  onCtaPress,
}: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const resolvedTitle = title ?? t('mobile.common.emptyTitle');
  const resolvedIcon = icon ?? KIND_ICON[kind] ?? 'package';
  const isWarningTone = kind === 'offline' || kind === 'no-permission';

  const cta =
    action ??
    (ctaLabel && onCtaPress ? (
      <AppButton title={ctaLabel} onPress={onCtaPress} variant="primary" size="default" />
    ) : null);

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.iconBg,
          {
            backgroundColor: isWarningTone ? c.softWarning : c.softPrimary,
            borderColor: isWarningTone ? c.softWarningBorder : c.softPrimaryBorder,
          },
        ]}
      >
        <AppIcon
          name={resolvedIcon}
          size={26}
          weight="duotone"
          color={isWarningTone ? c.warning : c.accent}
        />
      </View>
      <AppText
        style={{
          fontSize: typography.subtitle,
          fontFamily: fonts.bold,
          color: c.text,
          textAlign: 'center',
          writingDirection: appWritingDirection,
        }}
      >
        {resolvedTitle}
      </AppText>
      {message ? (
        <AppText
          style={{
            fontSize: typography.body,
            color: c.textMuted,
            textAlign: 'center',
            writingDirection: appWritingDirection,
            lineHeight: 22,
            maxWidth: 320,
          }}
        >
          {message}
        </AppText>
      ) : null}
      {cta ? <View style={styles.ctaWrap}>{cta}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
  },
  iconBg: {
    width: 56,
    height: 56,
    borderRadius: radius.card,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xxs,
  },
  ctaWrap: {
    marginTop: spacing.xs,
  },
});
