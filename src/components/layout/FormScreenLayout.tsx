import React, { RefObject } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppScreen } from './AppScreen';
import { AppButton } from '@/components/ui/AppButton';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { radius, spacing } from '@/constants/spacing';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';
import { AppText as ProductText } from '@/components/ui/AppText';
import { FinancialValue } from '@/components/madar/FinancialValue';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';

type Props = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  heroTitle?: string;
  heroSubtitle?: string;
  heroAmount?: string;
  heroBadge?: React.ReactNode;
  headerRight?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  saveLabel?: string;
  onSave?: () => void;
  saveLoading?: boolean;
  saveDisabled?: boolean;
  cancelLabel?: string;
  onCancel?: () => void;
  deleteLabel?: string;
  onDelete?: () => void;
  scroll?: boolean;
  scrollRef?: RefObject<ScrollView | null>;
};

export function FormScreenLayout({
  title,
  subtitle,
  onBack,
  heroTitle,
  heroSubtitle,
  heroAmount,
  heroBadge,
  headerRight,
  actions,
  children,
  footer,
  saveLabel,
  onSave,
  saveLoading,
  saveDisabled,
  cancelLabel,
  onCancel,
  deleteLabel,
  onDelete,
  scroll = true,
  scrollRef,
}: Props) {
  const c = useColors();
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const defaultSaveLabel =
    saveLabel ?? (lang.startsWith('fr') ? 'Enregistrer' : lang.startsWith('en') ? 'Save' : 'حفظ');
  const defaultCancelLabel =
    cancelLabel ?? (lang.startsWith('fr') ? 'Annuler' : lang.startsWith('en') ? 'Cancel' : 'إلغاء');
  const defaultDeleteLabel =
    deleteLabel ?? (lang.startsWith('fr') ? 'Supprimer' : lang.startsWith('en') ? 'Delete' : 'حذف');

  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const tabInset = useTabBarBottomInset(spacing.md);
  const showFooter = Boolean(footer ?? onSave ?? onCancel ?? onDelete);

  const formInner = (
    <View
      style={[
        styles.formFrame,
        !scroll && styles.formFrameFill,
        {
          maxWidth: tablet ? 1120 : undefined,
          paddingHorizontal: tablet ? spacing.xxl : spacing.lg,
          paddingBottom: scroll ? spacing.xxl : 0,
        },
      ]}
    >
      {heroTitle || heroSubtitle || heroAmount || heroBadge ? (
        <View
          style={[
            styles.contextCard,
            { backgroundColor: c.surface, borderColor: c.borderSubtle },
            elevation(c, 'sm'),
          ]}
        >
          <View style={styles.contextCopy}>
            {typeof heroBadge === 'string' ? (
              <ProductText style={[styles.contextBadgeText, { color: c.accent }]}>{heroBadge}</ProductText>
            ) : (
              heroBadge
            )}
            {heroTitle ? (
              <ProductText style={[styles.contextTitle, { color: c.text }]}>{heroTitle}</ProductText>
            ) : null}
            {heroSubtitle ? (
              <ProductText style={[styles.contextSubtitle, { color: c.textMuted }]}>
                {heroSubtitle}
              </ProductText>
            ) : null}
          </View>
          {heroAmount ? (() => {
            const moneyMatch = /^([+-]?[\d,]+(?:\.\d+)?)\s*(ج\.م|ر\.س|د\.إ|د\.ك|EGP|SAR|AED|KWD|USD|EUR|\$)$/i.exec(
              heroAmount.trim(),
            );
            if (moneyMatch) {
              const numericAmount = Number(moneyMatch[1].replace(/,/g, ''));
              if (Number.isFinite(numericAmount)) {
                return <FinancialValue amount={numericAmount} currency={moneyMatch[2]} level="large" />;
              }
            }
            const hasArabic = /[\u0600-\u06FF]/.test(heroAmount);
            return (
              <ProductText
                numeric={!hasArabic}
                style={[
                  styles.contextAmount,
                  hasArabic ? textStart : textLtr,
                  { color: c.text },
                ]}
              >
                {heroAmount}
              </ProductText>
            );
          })() : null}
        </View>
      ) : null}
      {actions ? <View style={styles.contextActions}>{actions}</View> : null}
      <View style={[styles.sections, !scroll && styles.sectionsFill]}>{children}</View>
    </View>
  );

  return (
    <AppScreen
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      headerRight={headerRight}
      scroll={false}
      contentStyle={{ padding: 0, gap: 0, maxWidth: undefined }}
    >
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          style={styles.scrollViewport}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: showFooter ? spacing.xxxl : tabInset + spacing.md }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {formInner}
        </ScrollView>
      ) : (
        formInner
      )}

      {showFooter ? (
        <View
          style={[
            styles.footerDocked,
            {
              borderTopColor: c.border,
              backgroundColor: c.surface,
              paddingHorizontal: tablet ? spacing.xxl : spacing.lg,
              paddingBottom: Math.max(tabInset, spacing.md),
            },
          ]}
        >
          <View style={[styles.footerInner, { maxWidth: tablet ? 1120 : undefined }]}>
            {footer ?? (
              <>
                {onDelete ? (
                  <AppButton title={defaultDeleteLabel} variant="dangerGhost" onPress={onDelete} />
                ) : (
                  <View />
                )}
                <View style={styles.footerPrimaryGroup}>
                  {onCancel ? (
                    <AppButton
                      title={defaultCancelLabel}
                      variant="secondary"
                      onPress={onCancel}
                      style={styles.cancelButton}
                    />
                  ) : null}
                  {onSave ? (
                    <AppButton
                      title={defaultSaveLabel}
                      onPress={onSave}
                      loading={saveLoading}
                      disabled={saveDisabled}
                      style={tablet ? styles.saveButtonTablet : styles.saveButtonPhone}
                      fullWidth={!tablet}
                    />
                  ) : null}
                </View>
              </>
            )}
          </View>
        </View>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  scrollViewport: {
    flex: 1,
    minHeight: 0,
  },
  formFrame: {
    width: '100%',
    alignSelf: 'center',
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  formFrameFill: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  contextCard: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
  },
  contextCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  contextBadgeText: { ...textStart, fontFamily: fonts.bold, fontSize: typography.tiny },
  contextTitle: { ...textStart, fontFamily: fonts.bold, fontSize: typography.h4 },
  contextSubtitle: { ...textStart, fontFamily: fonts.regular, fontSize: typography.small, lineHeight: 20 },
  contextAmount: { ...textLtr, fontFamily: fonts.extraBold, fontSize: typography.metric, lineHeight: 32 },
  contextActions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  sections: { gap: spacing.lg },
  sectionsFill: { flex: 1, minHeight: 0, overflow: 'hidden' },
  footerShell: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingTop: spacing.md,
  },
  footerDocked: {
    borderTopWidth: 1,
    paddingTop: spacing.md,
    flexShrink: 0,
  },
  footerInner: {
    width: '100%',
    alignSelf: 'center',
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  footerPrimaryGroup: {
    flex: 1,
    ...flexRow,
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  cancelButton: { minWidth: 104, flexShrink: 0 },
  saveButtonPhone: { flex: 1 },
  saveButtonTablet: { minWidth: 164 },
});
