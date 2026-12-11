import { designColors } from '@/constants/colors';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText as Text } from '@/components/ui/AppText';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { authCopy } from '@/constants/authCopy';
import { HERO_MUTED_FG, HERO_PANEL_BG } from '@/constants/dashboardHeroTheme';
import { SIDEBAR_BORDER, SIDEBAR_FOOTER_BTN_BG } from '@/constants/sidebarLayout';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type Props = {
  compact?: boolean;
};

const HIGHLIGHTS = [
  { icon: 'point-of-sale' as const, key: 'auth.highlightPos', fallback: 'نقطة بيع سريعة ومتزامنة مع الوردية والطاولات والمطبخ' },
  { icon: 'account-balance-wallet' as const, key: 'auth.highlightFinance', fallback: 'رقابة مالية دقيقة على الخزائن والحسابات والمصروفات' },
  { icon: 'inventory-2' as const, key: 'auth.highlightInventory', fallback: 'إدارة مخزون ووصفات وتصنيع ومشتريات متعددة الفروع' },
];

export function LoginHeroPanel({ compact = false }: Props) {
  const { t } = useTranslation();
  const styles = useMemo(
    () =>
      StyleSheet.create({
        root: {
          flex: 1,
          backgroundColor: HERO_PANEL_BG,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: spacing.xxl,
          paddingVertical: compact ? spacing.xxl : spacing.xxxl,
        },
        inner: {
          width: '100%',
          maxWidth: 440,
          gap: spacing.lg,
        },
        logoCard: {
          width: 72,
          height: 72,
          borderRadius: radius.xxl,
          backgroundColor: SIDEBAR_FOOTER_BTN_BG,
          borderWidth: 1,
          borderColor: SIDEBAR_BORDER,
          alignItems: 'center',
          justifyContent: 'center',
        },
        title: {
          ...textStart,
          color: designColors.white,
          fontSize: 28,
          lineHeight: 36,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
        },
        tagline: {
          ...textStart,
          color: HERO_MUTED_FG,
          fontSize: typography.body + 1,
          fontFamily: fonts.regular,
          lineHeight: 24,
        },
        highlights: {
          gap: spacing.sm + 2,
          marginTop: spacing.xs,
        },
        highlightRow: {
          ...flexRow,
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm + 2,
          borderRadius: radius.card,
          backgroundColor: SIDEBAR_FOOTER_BTN_BG,
          borderWidth: 1,
          borderColor: SIDEBAR_BORDER,
        },
        highlightIcon: {
          width: 32,
          height: 32,
          borderRadius: radius.md,
          backgroundColor: 'rgba(59, 130, 246, 0.22)',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        },
        highlightText: {
          ...textStart,
          flex: 1,
          color: designColors.slate100,
          fontSize: typography.small,
          fontFamily: fonts.medium,
          lineHeight: 19,
        },
        divider: {
          marginTop: spacing.sm,
          width: '100%',
          height: 1,
          backgroundColor: SIDEBAR_BORDER,
        },
        secureRow: {
          ...flexRow,
          alignItems: 'center',
          gap: spacing.xs + 2,
        },
        secureNote: {
          ...textStart,
          color: HERO_MUTED_FG,
          fontSize: typography.tiny,
          fontFamily: fonts.medium,
        },
      }),
    [compact],
  );

  return (
    <LinearGradient
      colors={[HERO_PANEL_BG, designColors.deepPanel, designColors.deepNavy]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.root}
    >
      <View style={styles.inner}>
        <View style={styles.logoCard}>
          <BrandLogo height={compact ? 38 : 44} inverted />
        </View>
        <View style={{ gap: spacing.xs + 2 }}>
          <Text style={styles.title}>{authCopy.brandName}</Text>
          <Text style={styles.tagline}>{authCopy.heroTagline}</Text>
        </View>

        {!compact ? (
          <>
            <View style={styles.highlights}>
              {HIGHLIGHTS.map((item) => (
                <View key={item.icon} style={styles.highlightRow}>
                  <View style={styles.highlightIcon}>
                    <AppIcon name={item.icon} size={17} color={designColors.cobaltDarkMode} weight="duotone" />
                  </View>
                  <Text style={styles.highlightText} translate={false}>
                    {t(item.key, { defaultValue: item.fallback })}
                  </Text>
                </View>
              ))}
            </View>
            <View style={styles.divider} />
            <View style={styles.secureRow}>
              <AppIcon name="verified-user" size={16} color={designColors.cobaltDarkMode} weight="fill" />
              <Text style={styles.secureNote}>{authCopy.heroSecureNote}</Text>
            </View>
          </>
        ) : null}
      </View>
    </LinearGradient>
  );
}
