import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { HEADER_CHROME } from '@/constants/headerChrome';
import { fonts } from '@/constants/fonts';
import { radius } from '@/constants/spacing';

type Props = {
  label: string;
  icon: string;
  onPress: () => void;
  badge?: number;
  disabled?: boolean;
  selected?: boolean;
  filled?: boolean;
};

export function HeaderGhostIcon({ label, icon, onPress, badge, disabled, selected, filled }: Props) {
  const c = useColors();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled), selected: Boolean(selected) }}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: selected
            ? c.primary
            : pressed
              ? c.surfaceHeaderControlPressed
              : filled
                ? c.surfaceHeaderControlBg
                : 'transparent',
          borderColor: selected ? c.primary : filled ? c.surfaceHeaderBorder : 'transparent',
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <AppIcon
        name={icon}
        size={HEADER_CHROME.actionIconSize - 1}
        color={selected ? c.primaryForeground : c.surfaceHeaderMuted}
        weight={selected ? 'fill' : 'regular'}
      />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: c.solidDanger, borderColor: c.surfaceHeader }]}>
          <AppText numeric style={[styles.badgeText, { color: c.primaryForeground }]}>
            {badge > 99 ? '99+' : badge}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: HEADER_CHROME.actionSize,
    height: HEADER_CHROME.actionSize,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -2,
    end: -2,
    minWidth: 16,
    height: 16,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 8.5, lineHeight: 10 },
});
