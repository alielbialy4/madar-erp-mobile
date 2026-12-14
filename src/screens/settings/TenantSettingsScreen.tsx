import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { tenantAPI } from '@/api/tenant';
import { FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms';
import { AppButton, AppIcon } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { AppEmptyState, AppErrorState, AppSkeletonFormSection, ConfirmDialog, useToast } from '@/components/feedback';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { TENANT_THEME_PRESETS } from '@/constants/colors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { useThemeStore } from '@/store/themeStore';
import { useLocaleStore } from '@/store/localeStore';
import { usePermissions } from '@/hooks/usePermissions';

const PRESET_LABELS: Record<string, { ar: string; en: string; fr: string }> = {
  'Signature Navy': { ar: 'كحلي مدار الرسمي', en: 'Signature Navy', fr: 'Bleu marine Signature' },
  'Royal Blue': { ar: 'أزرق ملكي', en: 'Royal Blue', fr: 'Bleu royal' },
  Blue: { ar: 'أزرق كلاسيكي', en: 'Blue', fr: 'Bleu' },
  Indigo: { ar: 'نيلي عميق', en: 'Indigo', fr: 'Indigo' },
  Cyan: { ar: 'سماوي صافي', en: 'Cyan', fr: 'Cyan' },
  Teal: { ar: 'فيروزي', en: 'Teal', fr: 'Sarcelle' },
  Emerald: { ar: 'زمردي', en: 'Emerald', fr: 'Émeraude' },
  Amber: { ar: 'عنبري دافئ', en: 'Amber', fr: 'Ambre' },
  Orange: { ar: 'برتقالي مشرق', en: 'Orange', fr: 'Orange' },
  Rose: { ar: 'ياقوتي', en: 'Rose', fr: 'Rubis' },
  Slate: { ar: 'رمادي صخري', en: 'Slate', fr: 'Ardoise' },
};

function localizedPresetName(name: string, lang: string): string {
  const entry = PRESET_LABELS[name];
  if (!entry) return name;
  if (lang.startsWith('fr')) return entry.fr;
  if (lang.startsWith('en')) return entry.en;
  return entry.ar;
}

function IdentityCell({
  label,
  value,
  ltr = false,
  icon,
}: {
  label: string;
  value: string;
  ltr?: boolean;
  icon: string;
}) {
  const c = useColors();
  return (
    <View
      style={[
        styles.identityCell,
        { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
      ]}
    >
      <View style={styles.identityHeader}>
        <AppIcon name={icon} size={15} color={c.accent} weight="duotone" />
        <Text style={[styles.identityLabel, { color: c.textMuted }]}>{label}</Text>
      </View>
      <Text
        translate={false}
        style={[
          styles.identityValue,
          ltr ? styles.identityValueLtr : null,
          { color: c.text },
        ]}
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}

export function TenantSettingsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isWide = width >= 680;
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const primaryHex = useThemeStore((s) => s.primaryHex);
  const setPrimaryHex = useThemeStore((s) => s.setPrimaryHex);
  const { can } = usePermissions();
  const canManageBranches = can(['manage_branches', 'access_admin_routes']);

  const [info, setInfo] = useState<Record<string, unknown> | null>(null);
  const [resetPrefsOpen, setResetPrefsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantAPI.info();
      const data = extractData(res) as { tenant?: Record<string, unknown> } | undefined;
      setInfo(data?.tenant ?? (data as Record<string, unknown>) ?? null);
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const contact = (info?.contact_info as Record<string, unknown>) ?? {};

  const handleResetPreferences = () => {
    useThemeStore.getState().setTheme('light');
    useThemeStore.getState().setPrimaryHex(null);
    void useLocaleStore.getState().setLanguage('ar');
    setResetPrefsOpen(false);
    toast.success(
      t('settings.preferences.resetComplete', {
        defaultValue: 'تمت إعادة تعيين تفضيلات الواجهة إلى الوضع الافتراضي',
      }),
    );
  };

  return (
    <FormScreenLayout
      title={t('settings.tabs.general', { defaultValue: 'إعدادات المنشأة' })}
      subtitle={t('Settings page description', { defaultValue: 'بيانات المنشأة وتفضيلات الواجهة' })}
      onBack={navigation.goBack}
    >
      {loading && !info ? (
        <View style={{ gap: spacing.md }}>
          <AppSkeletonFormSection />
          <AppSkeletonFormSection />
        </View>
      ) : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}
      {info ? (
        <>
          <FormSection title={t('settings.tabs.general', { defaultValue: 'بيانات المنشأة' })} icon="business">
            <View style={isWide ? styles.identityGridWide : styles.identityGridStack}>
              <IdentityCell
                icon="buildings"
                label={t('settings.company.name', { defaultValue: 'اسم المنشأة' })}
                value={String(info.name ?? contact.company_name ?? '—')}
              />
              <IdentityCell
                icon="link"
                label={t('settings.company.slug', { defaultValue: 'معرّف المنشأة' })}
                value={String(info.slug ?? '—')}
                ltr
              />
              <IdentityCell
                icon="badge"
                label={t('settings.company.crNumber', { defaultValue: 'السجل التجاري' })}
                value={String(contact.cr_number ?? '—')}
                ltr={Boolean(contact.cr_number)}
              />
            </View>
          </FormSection>

          {canManageBranches ? (
            <FormSection
              title={t('settings.branchesLink.title', { defaultValue: 'إعدادات الفروع ونقطة البيع' })}
              icon="store"
            >
              <Text style={[styles.sectionCopy, { color: c.textMuted }]}>
                {t('settings.branchesLink.description', {
                  defaultValue: 'إدارة ضريبة الفرع، الإيصال، صناديق النقد، وطابعات المطبخ من شاشة الفروع.',
                })}
              </Text>
              <View style={styles.constrainedBtn}>
                <AppButton
                  title={t('nav.branches', { defaultValue: 'إدارة الفروع' })}
                  variant="secondary"
                  leftIcon="store"
                  onPress={() => navigation.navigate('BranchesList')}
                />
              </View>
            </FormSection>
          ) : null}

          <FormSection
            title={t('settings.branding.title', {
              defaultValue: lang.startsWith('fr')
                ? "Couleur d'accentuation de l'entreprise"
                : lang.startsWith('en')
                  ? 'Organization Brand Color'
                  : 'الهوية اللونية للمنشأة',
            })}
            icon="palette"
          >
            <Text style={[styles.sectionCopy, { color: c.textMuted }]}>
              {t('settings.branding.description', {
                defaultValue: lang.startsWith('fr')
                  ? 'Choisissez la couleur officielle de votre établissement tout en préservant le contraste en mode clair et sombre.'
                  : lang.startsWith('en')
                    ? 'Choose your official organization accent color while maintaining contrast in Light and Dark modes.'
                    : 'اختر لون التمييز الرسمي لمنشأتك مع الحفاظ على تباين الوضعين الفاتح والداكن.',
              })}
            </Text>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              {TENANT_THEME_PRESETS.map((preset) => {
                const selected = (primaryHex ?? TENANT_THEME_PRESETS[0].hex).toUpperCase() === preset.hex.toUpperCase();
                const displayName = localizedPresetName(preset.name, lang);
                return (
                  <Pressable
                    key={preset.name}
                    onPress={() => {
                      setPrimaryHex(preset.hex === TENANT_THEME_PRESETS[0].hex ? null : preset.hex);
                      toast.success(displayName);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={displayName}
                    accessibilityState={{ selected }}
                    style={{
                      ...flexRow,
                      alignItems: 'center',
                      gap: spacing.xs + 4,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      borderRadius: radius.control,
                      borderWidth: selected ? 1.5 : 1,
                      borderColor: selected ? c.accent : c.borderSubtle,
                      backgroundColor: selected ? c.selectedSurface : c.surfaceMuted,
                    }}
                  >
                    <View
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: radius.pill,
                        backgroundColor: preset.hex,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {selected ? <AppIcon name="check" size={11} color={c.onPrimary} weight="bold" /> : null}
                    </View>
                    <Text style={{ fontSize: typography.small, fontFamily: selected ? fonts.bold : fonts.medium, color: selected ? c.accent : c.text }}>
                      {displayName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </FormSection>

          <FormSection
            title={t('settings.preferences.resetTitle', { defaultValue: 'إعادة تعيين تفضيلات الواجهة' })}
            icon="restore"
          >
            <Text style={[styles.sectionCopy, { color: c.textMuted }]}>
              {t('settings.preferences.resetDescription', {
                defaultValue: 'إرجاع إعدادات العرض المحلية واللغة والمظهر إلى الوضع الافتراضي.',
              })}
            </Text>
            <View style={styles.constrainedBtn}>
              <AppButton
                title={t('settings.preferences.resetAction', { defaultValue: 'إعادة تعيين التفضيلات' })}
                variant="secondary"
                leftIcon="restore"
                onPress={() => setResetPrefsOpen(true)}
              />
            </View>
          </FormSection>
        </>
      ) : !loading && !error ? (
        <AppEmptyState title={t('common.noData', { defaultValue: 'لا توجد بيانات' })} />
      ) : null}

      <ConfirmDialog
        visible={resetPrefsOpen}
        title={t('settings.preferences.confirmTitle', { defaultValue: 'إعادة تعيين التفضيلات' })}
        message={t('settings.preferences.confirmDescription', {
          defaultValue: 'هل تريد إعادة تعيين تفضيلات العرض المحلية إلى الوضع الافتراضي؟',
        })}
        confirmLabel={t('settings.preferences.resetAction', { defaultValue: 'إعادة تعيين' })}
        onConfirm={handleResetPreferences}
        onCancel={() => setResetPrefsOpen(false)}
      />
    </FormScreenLayout>
  );
}

const styles = StyleSheet.create({
  identityGridWide: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
  },
  identityGridStack: {
    gap: spacing.sm,
  },
  identityCell: {
    flex: 1,
    minWidth: 200,
    padding: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: 6,
  },
  identityHeader: {
    ...flexRow,
    alignItems: 'center',
    gap: 6,
  },
  identityLabel: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  identityValue: {
    ...textStart,
    fontSize: typography.body,
    fontFamily: fonts.bold,
  },
  identityValueLtr: {
    ...textLtr,
    alignSelf: 'flex-start',
  },
  sectionCopy: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.regular,
    lineHeight: 20,
  },
  constrainedBtn: {
    alignSelf: 'flex-start',
  },
});
