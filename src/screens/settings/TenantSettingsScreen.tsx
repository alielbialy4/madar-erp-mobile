import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { tenantAPI } from '@/api/tenant';
import { FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms';
import { AppButton, AppInput } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { TENANT_THEME_PRESETS } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { useThemeStore } from '@/store/themeStore';
import { usePermissions } from '@/hooks/usePermissions';
import { hapticSuccess } from '@/utils/haptics';

function FieldRow({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 4, paddingVertical: spacing.xs }}>
      <Text style={{ ...textStart, color: c.textMuted, fontSize: 12 }}>{label}</Text>
      <Text style={{ ...textStart, color: c.text, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}

export function TenantSettingsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { t } = useTranslation();
  const toast = useToast();
  const { can } = usePermissions();
  const canManageBranches = can(['manage_branches', 'access_admin_routes']);

  const [info, setInfo] = useState<Record<string, unknown> | null>(null);
  const [themeHex, setThemeHex] = useState(c.darkNavy);
  const [initialHex, setInitialHex] = useState<string | null>(null);
  const [themeMessage, setThemeMessage] = useState<string | null>(null);
  const [savingTheme, setSavingTheme] = useState(false);
  const [resetPrefsOpen, setResetPrefsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, themeRes] = await Promise.all([
        tenantAPI.info(),
        tenantAPI.getTheme().catch(() => null),
      ]);
      const data = extractData(res) as { tenant?: Record<string, unknown> } | undefined;
      setInfo(data?.tenant ?? (data as Record<string, unknown>) ?? null);
      const themeData = themeRes ? extractData<Record<string, unknown>>(themeRes) : null;
      const primary = String(themeData?.primary_hex ?? '').trim();
      if (/^#([0-9a-fA-F]{6})$/.test(primary)) {
        const clean = primary.toUpperCase();
        setThemeHex(clean);
        setInitialHex(clean);
        useThemeStore.getState().setPrimaryHex(clean);
      }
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
  const canSaveTheme = /^#([0-9a-fA-F]{6})$/.test(themeHex.trim());
  const hasUnsavedTheme = Boolean(initialHex && initialHex.toUpperCase() !== themeHex.trim().toUpperCase());

  const saveTheme = async (overrideHex?: string) => {
    const candidate = (overrideHex ?? themeHex).trim().toUpperCase();
    if (!/^#([0-9a-fA-F]{6})$/.test(candidate)) {
      setThemeMessage(`لون غير صالح. اكتب Hex مثل ${c.darkNavy}.`);
      return;
    }
    setThemeHex(candidate);
    setSavingTheme(true);
    setThemeMessage(null);
    try {
      const response = await tenantAPI.updateTheme(candidate);
      setInitialHex(candidate);
      useThemeStore.getState().setPrimaryHex(candidate);
      setThemeMessage(response.message || t('settings.theme.saveSuccess', { defaultValue: 'تم حفظ لون الواجهة.' }));
      toast.success(t('settings.theme.saveSuccess', { defaultValue: 'تم حفظ لون الواجهة' }));
      void hapticSuccess();
    } catch (err) {
      setThemeMessage(normalizeApiError(err).message);
    } finally {
      setSavingTheme(false);
    }
  };

  const handleResetPreferences = () => {
    useThemeStore.getState().setTheme('light');
    setResetPrefsOpen(false);
    toast.success(t('settings.preferences.resetComplete', { defaultValue: 'تمت إعادة تعيين تفضيلات الواجهة' }));
  };

  return (
    <FormScreenLayout
      title={t('settings.tabs.general', { defaultValue: 'إعدادات المنشأة' })}
      subtitle="بيانات المنشأة، الهوية اللونية، وتفضيلات الواجهة"
      onBack={navigation.goBack}
    >
      {loading && !info ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}
      {info ? (
        <>
          <FormSection title={t('settings.tabs.general', { defaultValue: 'بيانات المنشأة' })} icon="business">
            <FieldRow
              label={t('settings.company.name', { defaultValue: 'اسم المنشأة' })}
              value={String(info.name ?? contact.company_name ?? '—')}
            />
            <FieldRow
              label={t('settings.company.slug', { defaultValue: 'معرّف المنشأة' })}
              value={String(info.slug ?? '—')}
            />
            <FieldRow
              label={t('settings.company.crNumber', { defaultValue: 'السجل التجاري' })}
              value={String(contact.cr_number ?? '—')}
            />
          </FormSection>

          <FormSection title={t('settings.theme.title', { defaultValue: 'الهوية اللونية للمنشأة' })} icon="palette">
            <Text style={{ ...textStart, color: c.textMuted, fontSize: 13 }}>
              {t('settings.theme.description', {
                defaultValue: 'اختر لون الهوية الأساسي لواجهة النظام عبر الويب والجوال أو أدخل كود Hex مخصص.',
              })}
            </Text>
            <View style={{ gap: spacing.xs }}>
              <Text style={{ ...textStart, color: c.text, fontSize: 13, fontWeight: '600' }}>
                {t('settings.theme.presetColors', { defaultValue: 'ألوان جاهزة' })}
              </Text>
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                {TENANT_THEME_PRESETS.map((preset) => {
                  const active = preset.hex.toUpperCase() === themeHex.trim().toUpperCase();
                  return (
                    <Pressable
                      key={preset.hex}
                      disabled={loading || savingTheme}
                      onPress={() => {
                        useThemeStore.getState().setPrimaryHex(preset.hex);
                        void saveTheme(preset.hex);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={preset.name}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: radius.md,
                        backgroundColor: preset.hex,
                        borderWidth: active ? 3 : 1,
                        borderColor: active ? c.text : c.border,
                      }}
                    />
                  );
                })}
              </View>
            </View>

            <View style={{ ...flexRow, alignItems: 'center', gap: spacing.md }}>
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: radius.md,
                  backgroundColor: canSaveTheme ? themeHex.trim() : c.darkNavy,
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              />
              <View style={{ flex: 1 }}>
                <AppInput
                  label={t('settings.theme.customHex', { defaultValue: 'لون مخصص (Hex)' })}
                  value={themeHex}
                  onChangeText={setThemeHex}
                  placeholder={c.darkNavy}
                  autoCapitalize="none"
                />
              </View>
            </View>

            {hasUnsavedTheme ? (
              <Text style={{ ...textStart, color: c.warning, fontSize: 12 }}>
                {t('settings.theme.unsaved', { defaultValue: 'تغييرات غير محفوظة' })}
              </Text>
            ) : null}
            {themeMessage ? <Text style={{ ...textStart, color: c.info, fontSize: 13 }}>{themeMessage}</Text> : null}

            <View style={{ ...flexRow, gap: spacing.sm }}>
              <AppButton
                title={t('settings.theme.preview', { defaultValue: 'معاينة' })}
                variant="outline"
                disabled={!canSaveTheme || savingTheme}
                onPress={() => {
                  if (canSaveTheme) useThemeStore.getState().setPrimaryHex(themeHex.trim().toUpperCase());
                }}
                style={{ flex: 1 }}
              />
              <AppButton
                title={t('Save', { defaultValue: 'حفظ اللون' })}
                loading={savingTheme}
                disabled={!canSaveTheme}
                onPress={() => void saveTheme()}
                style={{ flex: 1 }}
              />
            </View>
          </FormSection>

          {canManageBranches ? (
            <FormSection
              title={t('settings.branchesLink.title', { defaultValue: 'إعدادات الفروع ونقطة البيع' })}
              icon="store"
            >
              <Text style={{ ...textStart, color: c.textMuted, fontSize: 13 }}>
                {t('settings.branchesLink.description', {
                  defaultValue: 'إدارة ضريبة الفرع، الإيصال، صناديق النقد، وطابعات المطبخ من شاشة الفروع.',
                })}
              </Text>
              <AppButton
                title={t('nav.branches', { defaultValue: 'إدارة الفروع' })}
                variant="secondary"
                onPress={() => navigation.navigate('BranchesList')}
              />
            </FormSection>
          ) : null}

          <FormSection
            title={t('settings.preferences.resetTitle', { defaultValue: 'إعادة تعيين تفضيلات الواجهة' })}
            icon="restore"
          >
            <Text style={{ ...textStart, color: c.textMuted, fontSize: 13 }}>
              {t('settings.preferences.resetDescription', {
                defaultValue: 'إرجاع إعدادات العرض المحلية والمظهر إلى الوضع الافتراضي.',
              })}
            </Text>
            <AppButton
              title={t('settings.preferences.resetAction', { defaultValue: 'إعادة تعيين التفضيلات' })}
              variant="outline"
              onPress={() => setResetPrefsOpen(true)}
            />
          </FormSection>
        </>
      ) : !loading && !error ? (
        <AppEmptyState title="لا توجد بيانات" />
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
