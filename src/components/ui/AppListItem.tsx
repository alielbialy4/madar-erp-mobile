import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { chevronForwardIcon } from '@/utils/rtl';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { Text } from '@/components/ui/AppText';
import { createListRowChrome } from '@/styles/listRowChrome';

type Props = {
  title: string;
  subtitle?: string;
  meta?: string;
  metaLtr?: boolean;
  badge?: React.ReactNode;
  leading?: React.ReactNode;
  onPress?: () => void;
  onPressIn?: () => void;
  onLongPress?: () => void;
  showChevron?: boolean;
  /** Entity rows are data — keep false (default). Pass true only for static UI labels. */
  translate?: boolean;
};

export function AppListItem({
  title,
  subtitle,
  meta,
  metaLtr,
  badge,
  leading,
  onPress,
  onPressIn,
  onLongPress,
  showChevron = !!onPress,
  translate = false,
}: Props) {
  const c = useColors();
  const chrome = useMemo(() => createListRowChrome(c), [c]);
  const styles = useMemo(
    () =>
      StyleSheet.create({
        titleText: {
          ...textStart,
          color: c.text,
          fontSize: typography.rowPrimary,
          fontFamily: fonts.bold,
          fontWeight: '700',
        },
        subtitleText: {
          ...textStart,
          color: c.textMuted,
          fontSize: typography.rowSecondary,
          fontFamily: fonts.regular,
        },
        trailingCluster: {
          ...flexRow,
          alignItems: 'center',
          gap: spacing.sm,
          flexShrink: 0,
        },
        metaText: {
          ...textStart,
          color: c.text,
          fontSize: typography.small,
          fontFamily: fonts.bold,
        },
      }),
    [c],
  );

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onLongPress={onLongPress}
      disabled={!onPress && !onPressIn && !onLongPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        chrome.card,
        pressed && onPress ? chrome.cardPressed : undefined,
      ]}
    >
      {leading ? <View>{leading}</View> : null}
      <View style={chrome.content}>
        <Text style={styles.titleText} numberOfLines={1} translate={translate}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitleText} numberOfLines={2} translate={translate}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {meta || badge || (showChevron && onPress) ? (
        <View style={styles.trailingCluster}>
          {meta ? (
            <Text
              style={[styles.metaText, metaLtr ? textLtr : undefined]}
              numberOfLines={1}
              translate={translate}
            >
              {meta}
            </Text>
          ) : null}
          {badge ? <View>{badge}</View> : null}
          {showChevron && onPress ? (
            <MaterialIcons name={chevronForwardIcon()} size={18} color={c.textCaption} />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}
