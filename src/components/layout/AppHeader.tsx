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
          backgroundColor: c.surfaceHeader,
          borderBottomColor: c.surfaceHeaderBorder,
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
                backgroundColor: pressed ? c.surfaceHeaderControlPressed : c.surfaceHeaderControlBg,
                borderColor: c.surfaceHeaderBorder,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={tx('رجوع')}
          >
            <AppIcon name={backArrowIcon()} size={18} color={c.surfaceHeaderFg} />
          </Pressable>
        ) : null}
        <View style={styles.copy}>
          {breadcrumb ? (
            <Text style={[styles.breadcrumb, { color: c.surfaceNavyAccent }]} numberOfLines={1}>
              {breadcrumb}
            </Text>
          ) : null}
          <Text style={[styles.title, { color: c.surfaceHeaderFg }]} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: c.surfaceHeaderMuted }]} numberOfLines={2}>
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
    flexWrap: 'wrap',
    width: '100%',
    maxWidth: 1280,
    alignSelf: 'center',
    alignItems: 'center',
    gap: spacing.sm,
    rowGap: spacing.sm,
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
    minWidth: 180,
    gap: 2,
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
