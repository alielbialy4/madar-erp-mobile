import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { elevation } from '@/constants/elevation';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';

type Tab = { key: string; label: string };

type Props = {
  tabs: Tab[];
  activeKey: string;
  onChange: (key: string) => void;
};

export function AppTabs({ tabs, activeKey, onChange }: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);

  return (
    <View style={styles.trackWrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {tabs.map((tab) => {
          const active = tab.key === activeKey;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onChange(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tab, active ? [styles.tabActive, elevation(c, 'sm')] : undefined]}
            >
              <Text style={[styles.label, active ? styles.labelActive : undefined]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function createStyles(c: AppColors) {
  return StyleSheet.create({
    trackWrap: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: c.border,
      padding: 3,
    },
    row: {
      ...flexRow,
      gap: 3,
      alignItems: 'center',
    },
    tab: {
      paddingHorizontal: spacing.md + 2,
      paddingVertical: 6,
      minHeight: 34,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm,
      backgroundColor: 'transparent',
    },
    tabActive: {
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    label: {
      fontSize: typography.controlLabel,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    labelActive: {
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
    },
  });
}
