import React from 'react';
import { ScrollView } from 'react-native';
import { AppChip } from '@/components/ui';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

type Tab = { id: string; label: string };

type Props = {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (tab: string) => void;
};

export function ReportTabBar({ tabs, activeTab, onTabChange }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ ...flexRow, gap: spacing.xs + 2, paddingVertical: 2 }}
    >
      {tabs.map((tab) => (
        <AppChip
          key={tab.id}
          label={tab.label}
          active={tab.id === activeTab}
          onPress={() => onTabChange(tab.id)}
        />
      ))}
    </ScrollView>
  );
}
