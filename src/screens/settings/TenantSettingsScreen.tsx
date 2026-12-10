import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { tenantAPI } from '@/api/tenant';
import { FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms';
import { AppButton } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { useThemeStore } from '@/store/themeStore';
import { useLocaleStore } from '@/store/localeStore';
import { usePermissions } from '@/hooks/usePermissions';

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
                defaultValue: 'إرجاع إعدادات العرض المحلية واللغة والمظهر إلى الوضع الافتراضي.',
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
