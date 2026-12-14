import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { HEADER_CHROME } from '@/constants/headerChrome';
import { fonts } from '@/constants/fonts';
import { radius } from '@/constants/spacing';

type Props = {
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
  badge?: number;
  disabled?: boolean;
  selected?: boolean;
};

export function HeaderGhostIcon({ label, icon, onPress, badge, disabled, selected }: Props) {
  const c = useColors();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled), selected: Boolean(selected) }}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: pressed || selected ? c.surfaceMuted : 'transparent',
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <MaterialIcons
        name={icon}
        size={HEADER_CHROME.actionIconSize}
        color={selected ? c.primarySoftForeground : c.text}
      />
      {typeof badge === 'number' && badge > 0 ? (
        <View
          pointerEvents="none"
          style={[
            styles.badge,
            {
              backgroundColor: c.brandAccent,
              borderColor: c.surfaceHeader,
            },
          ]}
        >
          <AppText
            allowFontScaling={false}
            numberOfLines={1}
            style={[styles.badgeText, badge > 99 && styles.badgeTextCompact]}
          >
            {badge > 99 ? '99+' : String(badge)}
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
    borderRadius: HEADER_CHROME.actionRadius,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'visible',
  },
  badge: {
    position: 'absolute',
    top: 0,
    end: -2,
    width: 18,
    height: 18,
    borderRadius: 999,
    borderWidth: 1.5,
    paddingHorizontal: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    fontSize: 8.5,
    lineHeight: 10,
    writingDirection: 'ltr',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  badgeTextCompact: {
    fontSize: 7.5,
    lineHeight: 9,
  },
});
