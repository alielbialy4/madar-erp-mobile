import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { backArrowIcon } from '@/utils/rtl';
import { useColors } from '@/hooks/useColors';
import { spacing, radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { Text } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { useTu } from '@/i18n/useTu';

type Props = {
  title: string;
  subtitle?: string;
  breadcrumb?: string;
  onBack?: () => void;
  right?: React.ReactNode;
};

export function AppHeader({ title, subtitle, breadcrumb, onBack, right }: Props) {
  const c = useColors();
  const tx = useTu();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: c.surface,
          borderBottomColor: c.border,
          paddingHorizontal: tablet ? spacing.xxl : spacing.lg,
        },
      ]}
    >
      <View style={styles.inner}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [
              styles.backBtn,
              {
                backgroundColor: pressed ? c.surfaceElement : c.surfaceMuted,
                borderColor: c.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={tx('رجوع')}
          >
            <AppIcon name={backArrowIcon()} size={18} color={c.text} />
          </Pressable>
        ) : null}
        <View style={styles.copy}>
          {breadcrumb ? (
            <Text style={[styles.breadcrumb, { color: c.accent }]} numberOfLines={1}>
              {breadcrumb}
            </Text>
          ) : null}
          <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: c.textMuted }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: 1,
    paddingVertical: spacing.md,
  },
  inner: {
    ...flexRow,
    width: '100%',
    maxWidth: 1280,
    alignSelf: 'center',
    alignItems: 'center',
    gap: spacing.md,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  breadcrumb: {
    ...textStart,
    fontSize: 11,
    fontFamily: fonts.bold,
    letterSpacing: 0.4,
  },
  title: {
    ...textStart,
    fontSize: 19,
    lineHeight: 25,
    fontFamily: fonts.extraBold,
    fontWeight: '800',
  },
  subtitle: {
    ...textStart,
    fontSize: typography.metadata,
    lineHeight: 17,
    fontFamily: fonts.regular,
  },
  right: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
});
