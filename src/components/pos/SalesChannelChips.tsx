import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppInput, AppText as Text } from '@/components/ui';
import { usePosStore } from '@/store/posStore';
import { useColors } from '@/hooks/useColors';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

type Props = {
  disabled?: boolean;
  showExternalReferenceInput?: boolean;
};

export function SalesChannelChips({ disabled, showExternalReferenceInput = true }: Props) {
  const c = useColors();
  const salesChannels = usePosStore((s) => s.salesChannels);
  const salesChannelId = usePosStore((s) => s.salesChannelId);
  const externalOrderReference = usePosStore((s) => s.externalOrderReference);
  const channelError = usePosStore((s) => s.error);
  const setSalesChannel = usePosStore((s) => s.setSalesChannel);
  const setExternalOrderReference = usePosStore((s) => s.setExternalOrderReference);

  const selected = useMemo(
    () => salesChannels.find((channel) => channel.id === salesChannelId) ?? null,
    [salesChannelId, salesChannels],
  );

  const chipStyles = useMemo(
    () =>
      StyleSheet.create({
        chip: {
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: radius.lg,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: c.surface,
        },
        active: {
          borderColor: c.accent,
          backgroundColor: c.accentSoft,
        },
      }),
    [c.accent, c.accentSoft, c.border, c.surface],
  );

  if (!salesChannels.length) return null;

  const styles = chipStyles;

  return (
    <View style={{ gap: spacing.sm }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ ...flexRow, gap: spacing.sm }}>
        <Pressable
          disabled={disabled}
          onPress={() => setSalesChannel(null)}
          style={[styles.chip, !salesChannelId && styles.active]}
        >
          <Text style={{ color: !salesChannelId ? c.accent : c.text }}>محلي</Text>
        </Pressable>
        {salesChannels.map((channel) => {
          const active = salesChannelId === channel.id;
          return (
            <Pressable
              key={channel.id}
              disabled={disabled}
              onPress={() => setSalesChannel(channel.id)}
              style={[styles.chip, active && styles.active]}
            >
              <Text style={{ color: active ? c.accent : c.text }}>{channel.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {channelError ? <Text style={{ color: c.danger, fontSize: 12 }}>{channelError}</Text> : null}
      {showExternalReferenceInput && selected ? (
        <AppInput
          label={selected.requires_external_reference ? 'مرجع خارجي (مطلوب)' : 'مرجع خارجي (اختياري)'}
          value={externalOrderReference}
          onChangeText={setExternalOrderReference}
          editable={!disabled}
          autoCapitalize="none"
        />
      ) : null}
    </View>
  );
}
