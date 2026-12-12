import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import type { AppColors } from '@/constants/colors';
import { elevation } from '@/constants/elevation';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { haptics } from '@/utils/haptics';

type Tab = { key: string; label: string; count?: number };

type Props = {
  tabs: Tab[];
  activeKey: string;
  onChange: (key: string) => void;
};

export function AppTabs({ tabs, activeKey, onChange }: Props) {
  const c = useColors();
  const s = useSurface();
  const styles = useMemo(() => createStyles(c, s.isDark), [c, s.isDark]);

  return (
    <View style={styles.trackWrap} accessibilityRole="tablist">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {tabs.map((tab) => {
          const active = tab.key === activeKey;
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                if (!active) haptics.selection();
                onChange(tab.key);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.tab,
                active
                  ? [styles.tabActive, elevation(c, 'sm')]
                  : pressed
                    ? { backgroundColor: s.pressedBg }
                    : undefined,
              ]}
            >
              <Text style={[styles.label, active ? styles.labelActive : undefined]} numberOfLines={1}>
                {tab.label}
              </Text>
              {tab.count != null ? (
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: active
                        ? c.primaryPressed
                        : s.isDark
                          ? c.surfaceNavyElevated
                          : c.surface,
                    },
                  ]}
                >
                  <Text
                    numeric
                    style={[
                      styles.badgeText,
                      {
                        color: active
                          ? c.primaryForeground
                          : s.isDark
                            ? c.surfaceNavySecondaryFg
                            : c.textSecondary,
                      },
                    ]}
                  >
                    {tab.count}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function createStyles(c: AppColors, isDark: boolean) {
  return StyleSheet.create({
    trackWrap: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
      backgroundColor: isDark ? c.surfaceSignature : c.surfaceSecondary,
      borderRadius: radius.control,
      borderWidth: 1,
      borderColor: isDark ? c.surfaceNavyBorder : c.border,
      padding: 3,
    },
    row: {
      ...flexRow,
      gap: 3,
      alignItems: 'center',
    },
    tab: {
      ...flexRow,
      paddingHorizontal: spacing.md + 4,
      paddingVertical: 7,
      minHeight: 38,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 2,
      borderRadius: radius.sm + 1,
      backgroundColor: 'transparent',
    },
    tabActive: {
      backgroundColor: c.primary,
      borderWidth: 1,
      borderColor: c.primary,
    },
    label: {
      fontSize: typography.controlLabel,
      lineHeight: 18,
      fontFamily: fonts.medium,
      color: isDark ? c.surfaceNavySecondaryFg : c.textSecondary,
    },
    labelActive: {
      color: c.primaryForeground,
      fontFamily: fonts.bold,
      fontWeight: '700',
    },
    badge: {
      minWidth: 20,
      height: 18,
      paddingHorizontal: 5,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: {
      fontSize: 11,
      fontFamily: fonts.numericBold,
    },
  });
}
