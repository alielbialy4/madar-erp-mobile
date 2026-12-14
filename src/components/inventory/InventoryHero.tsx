import React from 'react';
import { View } from 'react-native';
import { ModuleHeader } from '@/components/layout';
import { AppButton } from '@/components/ui';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

type Stat = { label: string; value: string | number; tone?: 'default' | 'success' | 'warning' | 'danger' };

type Chip = {
  label: string;
  icon: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
};

type Props = {
  eyebrow: string;
  title: string;
  subtitle: string;
  stats?: Stat[];
  chips?: Chip[];
  metaLabel?: string;
  isLoading?: boolean;
  onRefresh?: () => void;
  compact?: boolean;
  statsOnly?: boolean;
  showActions?: boolean;
  onBack?: () => void;
};

function statTone(tone?: Stat['tone']): 'default' | 'success' | 'warning' | 'danger' {
  if (tone === 'success' || tone === 'warning' || tone === 'danger') return tone;
  return 'default';
}

export function InventoryHero({
  eyebrow,
  title,
  subtitle,
  stats = [],
  chips = [],
  isLoading,
  onRefresh,
  compact = true,
  onBack,
}: Props) {
  const actions =
    chips.length > 0 ? (
      <View style={{ ...flexRow, gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' }}>
        {chips.map((chip) => {
          const variant = chip.danger ? 'dangerGhost' : chip.primary ? 'primary' : 'secondary';
          return (
            <AppButton
              key={chip.label}
              title={chip.label}
              variant={variant}
              size="sm"
              onPress={chip.onPress}
              leftIcon={chip.icon}
            />
          );
        })}
      </View>
    ) : undefined;

  return (
    <ModuleHeader
      eyebrow={eyebrow}
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      stats={stats.map((s) => ({ label: s.label, value: s.value, tone: statTone(s.tone) }))}
      onRefresh={onRefresh}
      refreshing={isLoading}
      compact={compact}
      actions={actions}
    />
  );
}
