import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { ApiEnvelope } from '@/types/api';
import { AppScreen } from './AppScreen';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppText } from '@/components/ui/AppText';
import { AppErrorState, AppSkeletonDetailHero } from '@/components/feedback';
import { useAsyncResource } from '@/hooks/useAsyncResource';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { asText } from '@/utils/format';

type Field<T> = {
  label: string;
  value: (item: T) => string | number | null | undefined;
  ltr?: boolean;
};

type Section<T> = { title: string; fields: Field<T>[] };

type Props<T extends Record<string, unknown>> = {
  title: string;
  loader: () => Promise<ApiEnvelope<T>>;
  sections?: Section<T>[];
  fields?: Field<T>[];
  onBack?: () => void;
  headerRight?: React.ReactNode;
  badge?: (item: T) => { label: string; tone?: 'default' | 'success' | 'warning' | 'danger' | 'info' } | undefined;
  heroTitle?: (item: T) => string;
  heroAmount?: (item: T) => string | undefined;
  actions?: (item: T, refresh: () => void) => React.ReactNode;
  children?: (item: T, actions: { refresh: () => void }) => React.ReactNode;
  embedded?: boolean;
  hideIdentityCard?: boolean;
};

export function DetailScreenLayout<T extends Record<string, unknown>>({
  title,
  loader,
  sections,
  fields,
  onBack,
  headerRight,
  badge,
  heroTitle,
  heroAmount,
  actions,
  children,
  embedded = false,
  hideIdentityCard = false,
}: Props<T>) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const tabInset = useTabBarBottomInset(spacing.xxl);
  const { data, loading, error, refresh, refreshing } = useAsyncResource<T>(loader);
  const allSections = (sections ?? (fields && fields.length > 0 ? [{ title: 'البيانات', fields }] : [])).filter(
    (s) => s.fields.length > 0,
  );
  const actionContent = data ? actions?.(data, refresh) : null;

  const body = (
    <>
      {loading && !data ? <AppSkeletonDetailHero /> : null}
      {error && !data ? <AppErrorState message={error} onRetry={refresh} /> : null}
      {data ? (
        <View style={[styles.frame, { maxWidth: embedded ? undefined : tablet ? 980 : undefined }]}>
          {!hideIdentityCard ? (
            <View
              style={[
                styles.identityCard,
                { backgroundColor: c.surface, borderColor: c.borderSubtle },
                elevation(c, 'sm'),
              ]}
            >
              <View style={styles.identityRow}>
                <View style={styles.identityCopy}>
                  {badge?.(data) ? (
                    <View style={styles.badgeSlot}>
                      <AppBadge {...badge(data)!} />
                    </View>
                  ) : null}
                  <AppText style={[styles.identityTitle, { color: c.text }]}>
                    {heroTitle?.(data) ?? asText(data.name ?? data.invoice_number ?? data.id)}
                  </AppText>
                </View>
                {heroAmount?.(data) ? (
                  <AppText numeric style={[styles.primaryValue, { color: c.text }]}>{heroAmount(data)}</AppText>
                ) : null}
              </View>
              {actionContent ? (
                <View style={[styles.actions, { borderTopColor: c.borderSubtle }]}>{actionContent}</View>
              ) : null}
            </View>
          ) : null}

          {allSections.map((section) => (
            <View
              key={section.title}
              style={[
                styles.section,
                { backgroundColor: c.surface, borderColor: c.borderSubtle },
                elevation(c, 'sm'),
              ]}
            >
              <View style={[styles.sectionHeader, { borderBottomColor: c.borderSubtle }]}>
                <AppText style={[styles.sectionTitle, { color: c.text }]}>{section.title}</AppText>
              </View>
              <View>
                {section.fields.map((field, index) => (
                  <View
                    key={field.label}
                    style={[
                      styles.fieldRow,
                      index < section.fields.length - 1 && {
                        borderBottomColor: c.borderSubtle,
                        borderBottomWidth: 1,
                      },
                    ]}
                  >
                    <AppText style={[styles.fieldLabel, { color: c.textMuted }]}>{field.label}</AppText>
                    <AppText numeric={field.ltr} align="end" style={[styles.fieldValue, { color: c.text }]}>
                      {field.ltr ? `\u2066${asText(field.value(data))}\u2069` : asText(field.value(data))}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
          ))}

          {children?.(data, { refresh })}
        </View>
      ) : null}
    </>
  );

  return (
    <AppScreen
      title={title}
      onBack={embedded ? undefined : onBack}
      headerRight={embedded ? undefined : headerRight}
      onRefresh={refresh}
      refreshing={refreshing}
      noHeader={embedded}
      safeEdges={embedded ? [] : undefined}
      contentStyle={embedded ? { padding: spacing.md, paddingTop: spacing.sm } : { paddingBottom: tabInset }}
    >
      {body}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', alignSelf: 'center', gap: spacing.lg },
  identityCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  identityRow: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.lg,
  },
  identityCopy: { flex: 1, minWidth: 0, gap: spacing.xs + 2 },
  badgeSlot: { alignSelf: 'flex-start' },
  identityTitle: {
    ...textStart,
    fontFamily: fonts.extraBold,
    fontWeight: '800',
    fontSize: typography.pageTitle,
    lineHeight: 30,
  },
  primaryValue: {
    ...textLtr,
    fontFamily: fonts.extraBold,
    fontWeight: '800',
    fontSize: typography.metric,
    lineHeight: 32,
  },
  actions: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  section: {
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sectionHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  sectionTitle: {
    ...textStart,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontSize: typography.cardTitle,
  },
  fieldRow: {
    ...flexRow,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
  },
  fieldLabel: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.small,
    minWidth: 112,
  },
  fieldValue: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
});
