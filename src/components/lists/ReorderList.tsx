import React from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { AppEmptyState } from '@/components/feedback';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText as Text } from '@/components/ui/AppText';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { numberText } from '@/utils/format';
import { flexRow, textStart } from '@/constants/layout';

type Props<T> = {
  items: T[];
  keyExtractor: (item: T) => string;
  title: (item: T) => string;
  subtitle?: (item: T) => string | undefined;
  trailing?: (item: T) => React.ReactNode;
  header?: React.ReactNode;
  onChange: (items: T[]) => void;
  emptyMessage?: string;
};

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  const tmp = next[index];
  next[index] = next[target];
  next[target] = tmp;
  return next;
}

export function ReorderList<T>({
  items,
  keyExtractor,
  title,
  subtitle,
  trailing,
  header,
  onChange,
  emptyMessage,
}: Props<T>) {
  const c = useColors();

  return (
    <FlatList
      data={items}
      keyExtractor={(item, index) => `${keyExtractor(item)}-${index}`}
      contentContainerStyle={styles.list}
      ListHeaderComponent={header ? <View style={{ marginBottom: spacing.sm }}>{header}</View> : undefined}
      ItemSeparatorComponent={() => <View style={{ height: spacing.xs }} />}
      ListEmptyComponent={
        <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}>
          <AppEmptyState title={emptyMessage ?? 'لا توجد عناصر للترتيب'} />
        </View>
      }
      renderItem={({ item, index }) => {
        const sub = subtitle?.(item);
        return (
          <View
            style={[
              styles.row,
              elevation(c, 'sm'),
              { borderColor: c.borderSubtle, backgroundColor: c.surface },
            ]}
          >
            <View
              style={[
                styles.rankBadge,
                { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
              ]}
            >
              <Text numeric style={[styles.rankText, { color: c.primary }]}>
                {numberText(index + 1)}
              </Text>
            </View>

            <View style={styles.body}>
              <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>
                {title(item)}
              </Text>
              {sub ? (
                <Text style={[styles.sub, { color: c.textMuted }]} numberOfLines={1}>
                  {sub}
                </Text>
              ) : null}
            </View>

            {trailing ? <View style={styles.trailingWrap}>{trailing(item)}</View> : null}

            <View style={styles.actions}>
              <Pressable
                onPress={() => onChange(moveItem(items, index, -1))}
                disabled={index === 0}
                style={({ pressed }) => [
                  styles.btn,
                  { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                  pressed && { opacity: 0.75 },
                  index === 0 && styles.btnDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="تحريك لأعلى"
              >
                <AppIcon
                  name="keyboard-arrow-up"
                  size={20}
                  color={index === 0 ? c.textCaption : c.text}
                  weight="bold"
                />
              </Pressable>
              <Pressable
                onPress={() => onChange(moveItem(items, index, 1))}
                disabled={index === items.length - 1}
                style={({ pressed }) => [
                  styles.btn,
                  { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                  pressed && { opacity: 0.75 },
                  index === items.length - 1 && styles.btnDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="تحريك لأسفل"
              >
                <AppIcon
                  name="keyboard-arrow-down"
                  size={20}
                  color={index === items.length - 1 ? c.textCaption : c.text}
                  weight="bold"
                />
              </Pressable>
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    paddingBottom: spacing.xl,
  },
  row: {
    ...flexRow,
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: spacing.md,
  },
  rankBadge: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rankText: {
    fontFamily: fonts.extraBold,
    fontSize: typography.small,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  sub: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  trailingWrap: {
    flexShrink: 0,
  },
  actions: {
    ...flexRow,
    gap: spacing.xs,
    flexShrink: 0,
  },
  btn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.35 },
  emptyCard: {
    padding: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
  },
});
