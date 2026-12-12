import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { elevation } from '@/constants/elevation';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { textStyle } from '@/constants/textStyles';

type Item = {
  id: string;
  title: string;
  detail?: string;
  tone?: 'warning' | 'danger' | 'info';
  onPress?: () => void;
};

type Props = {
  title?: string;
  items: Item[];
};

/** Command-center exceptions strip — louder than vanity metrics */
export function AttentionBand({ title, items }: Props) {
  const c = useColors();
  const { i18n } = useTranslation();
  if (!items.length) return null;
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const resolvedTitle =
    title ??
    (lang.startsWith('fr')
      ? 'Nécessite votre attention'
      : lang.startsWith('en')
        ? 'Needs your attention'
        : 'يتطلب انتباهك');

  return (
    <SurfaceProvider tier="light">
      <View
        style={[
          styles.root,
          { backgroundColor: c.surface, borderColor: c.borderSubtle },
          elevation(c, 'sm'),
        ]}
      >
        <AppText style={[textStyle('sectionTitle'), { color: c.text }]}>{resolvedTitle}</AppText>
        {items.map((item) => {
          const toneColor =
            item.tone === 'danger' ? c.danger
              : item.tone === 'info' ? c.info
                : c.warning;
          return (
            <Pressable
              key={item.id}
              onPress={item.onPress}
              style={({ pressed }) => [
                styles.item,
                { borderColor: c.borderSubtle, opacity: pressed ? 0.78 : 1 },
              ]}
            >
              <View style={[styles.rail, { backgroundColor: toneColor }]} />
              <View style={styles.body}>
                <AppText style={[textStyle('rowPrimary'), { color: c.text }]} numberOfLines={1}>
                  {item.title}
                </AppText>
                {item.detail ? (
                  <AppText style={[textStyle('metadata'), { color: c.textMuted }]} numberOfLines={2}>
                    {item.detail}
                  </AppText>
                ) : null}
              </View>
              <AppIcon name="caret-right" size={16} color={c.textCaption} />
            </Pressable>
          );
        })}
      </View>
    </SurfaceProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    borderRadius: radius.surface,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  item: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rail: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  body: { flex: 1, gap: 2 },
});
