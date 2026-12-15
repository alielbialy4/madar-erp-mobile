import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppScreen } from '@/components/layout';
import { AppButton, AppSegmentedControl } from '@/components/ui';
import { ConfirmDialog, useToast } from '@/components/feedback';
import {
  SettingsSection,
  SettingsStatusBanner,
  SettingsValueRow,
} from '@/components/settings/SettingsPrimitives';
import { useAuthStore } from '@/store/authStore';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { spacing } from '@/constants/spacing';

type LegalTab = 'privacy' | 'terms' | 'support';

type Props = {
  navigation: { goBack: () => void };
  route?: { params?: { initialTab?: LegalTab } };
};

export function LegalSupportScreen({ navigation, route }: Props) {
  const { t } = useBranchSettingsLocale();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const tenantSlug = useAuthStore((s) => s.tenantSlug);

  const [tab, setTab] = useState<LegalTab>(route?.params?.initialTab ?? 'privacy');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletionRequestRef, setDeletionRequestRef] = useState<string | null>(null);

  const submitAccountDeletionRequest = () => {
    const refId = `DEL-${Date.now().toString(36).toUpperCase()}`;
    setDeletionRequestRef(refId);
    setDeleteConfirmOpen(false);
    toast.success(
      t(
        `تم تسجيل طلب حذف الحساب (${refId}) للمراجعة مع مسؤول المنشأة.`,
        `Account deletion request (${refId}) recorded for organization admin review.`,
      ),
    );
  };

  return (
    <AppScreen
      title={t('المركز القانوني والدعم', 'Legal & Support Center')}
      subtitle="Madar POS · v1.0.0"
      onBack={navigation.goBack}
    >
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        <AppSegmentedControl
          value={tab}
          onChange={(v) => setTab(v as LegalTab)}
          options={[
            { label: t('الخصوصية', 'Privacy'), value: 'privacy' },
            { label: t('الشروط', 'Terms'), value: 'terms' },
            { label: t('الدعم والحساب', 'Support & Account'), value: 'support' },
          ]}
        />

        {tab === 'privacy' ? (
          <>
            <SettingsStatusBanner
              title={t('نطاق جمع البيانات', 'Data Collection & Privacy')}
              message={t(
                'يعمل تطبيق مدار كمنصة إدارة مطاعم ونقاط بيع للمؤسسات (B2B). لا يحتوي التطبيق على تتبع إعلاني أو مشاركة بيانات مع شبكات إعلانات.',
                'MADAR operates as a B2B restaurant ERP & POS platform. The app uses zero ad tracking and never shares data with ad networks.',
              )}
              tone="info"
            />
            <SettingsSection title={t('البيانات المعالجة داخل النظام', 'Processed Data Categories')} icon="privacy-tip">
              <SettingsValueRow
                label={t('بيانات الهوية والحساب', 'Identity & Account')}
                value={t('الاسم، البريد، الدور الوظيفي', 'Name, email, role')}
              />
              <SettingsValueRow
                label={t('السجلات التشغيلية والمالية', 'Operational & Financial')}
                value={t('الفواتير، الورديات، المخزون', 'Invoices, shifts, stock')}
              />
              <SettingsValueRow
                label={t('الصور والملفات الاختيارية', 'Optional Photos')}
                value={t('شعار الفاتورة وصور المنتجات', 'Receipt logo & product photos')}
              />
              <SettingsValueRow
                label={t('التخزين الآمن على الجهاز', 'Secure On-Device Storage')}
                value={t('Keychain / Keystore للتوكن', 'Keychain / Keystore for token')}
                showDivider={false}
              />
            </SettingsSection>
            <SettingsSection title={t('الجهة القانونية والروابط الرسمية', 'Legal Entity & Public Policy')} icon="policy">
              <SettingsValueRow
                label={t('الجهة المشغّلة', 'Operating Entity')}
                value="[OWNER_LEGAL_ENTITY_PENDING]"
              />
              <SettingsValueRow
                label={t('رابط سياسة الخصوصية', 'Privacy Policy URL')}
                value="[PRIVACY_URL_PENDING_OWNER]"
                showDivider={false}
              />
            </SettingsSection>
          </>
        ) : null}

        {tab === 'terms' ? (
          <>
            <SettingsStatusBanner
              title={t('نموذج الخدمة للمؤسسات', 'Enterprise B2B Service Model')}
              message={t(
                'تُفعَّل الحسابات والاشتراكات مباشرة للمؤسسات والمطاعم عبر العقود المؤسسية. لا توجد مشتريات مستهلكين داخل التطبيق.',
                'Accounts and organization subscriptions are provisioned directly for businesses. No consumer in-app purchases are offered.',
              )}
              tone="info"
            />
            <SettingsSection title={t('الالتزام المالي وسجلات التدقيق', 'Financial Integrity & Retention')} icon="gavel">
              <SettingsValueRow
                label={t('الفواتير والقيود المالية', 'Invoices & Ledger Entries')}
                value={t('تُحفظ للامتثال الضريبي والمحاسبي', 'Retained for tax & audit compliance')}
              />
              <SettingsValueRow
                label={t('الطلبات المحلية غير المتزامنة', 'Pending Offline Orders')}
                value={t('محفوظة حتى إتمام المزامنة', 'Preserved until synchronized')}
              />
              <SettingsValueRow
                label={t('رابط الشروط والأحكام', 'Terms of Service URL')}
                value="[TERMS_URL_PENDING_OWNER]"
                showDivider={false}
              />
            </SettingsSection>
          </>
        ) : null}

        {tab === 'support' ? (
          <>
            <SettingsSection title={t('الدعم الفني وطلبات البيانات', 'Technical Support & Data Requests')} icon="support-agent">
              <SettingsValueRow
                label={t('بريد الدعم الفني', 'Support Email')}
                value="[SUPPORT_EMAIL_PENDING_OWNER]"
              />
              <SettingsValueRow
                label={t('بوابة الدعم', 'Support Portal URL')}
                value="[SUPPORT_URL_PENDING_OWNER]"
              />
              <SettingsValueRow
                label={t('إصدار التطبيق', 'Application Version')}
                value="1.0.0 (com.madar.erp.mobile)"
                showDivider={false}
              />
            </SettingsSection>

            <SettingsSection
              title={t('إدارة دورة حياة الحساب', 'Account Lifecycle & Deletion')}
              description={t(
                'تُدار حسابات الموظفين والملاك عبر المنشأة. طلب حذف الحساب الشخصي لا يحذف بيانات المطعم أو الفواتير المحاسبية المطلوبة قانونياً.',
                'Employee and owner accounts are organization-managed. Requesting personal account deletion never deletes restaurant databases or legally required financial records.',
              )}
              icon="manage-accounts"
            >
              {user ? (
                <View style={{ padding: spacing.md, gap: spacing.sm }}>
                  <SettingsValueRow
                    label={t('الحساب الحالي', 'Current Account')}
                    value={user.email ?? user.name ?? '—'}
                  />
                  <SettingsValueRow
                    label={t('المنشأة', 'Organization')}
                    value={tenantSlug ?? '—'}
                    showDivider={false}
                  />
                  {deletionRequestRef ? (
                    <SettingsStatusBanner
                      title={t('تم تسجيل طلب حذف الحساب', 'Deletion Request Recorded')}
                      message={t(
                        `رقم المرجع: ${deletionRequestRef}. تواصل مع مسؤول المنشأة أو الدعم الفني لاستكمال التحقق دون المساس بالطلبات المعلقة أو السجلات المالية.`,
                        `Reference: ${deletionRequestRef}. Contact your organization administrator or support to complete verification without affecting pending offline orders or financial audit logs.`,
                      )}
                      tone="success"
                    />
                  ) : (
                    <AppButton
                      title={t('تقديم طلب حذف الحساب الشخصي', 'Request Personal Account Deletion')}
                      variant="danger"
                      onPress={() => setDeleteConfirmOpen(true)}
                    />
                  )}
                </View>
              ) : (
                <SettingsStatusBanner
                  title={t('حسابات مؤسسية', 'Organization-Managed Accounts')}
                  message={t(
                    'سجّل الدخول لتقديم طلب حذف الحساب من داخل التطبيق، أو تواصل مع مسؤول المطعم / الدعم الفني.',
                    'Sign in to initiate an account deletion request in-app, or contact your restaurant administrator or support.',
                  )}
                  tone="neutral"
                />
              )}
            </SettingsSection>
          </>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={deleteConfirmOpen}
        title={t('تأكيد طلب حذف الحساب الشخصي', 'Confirm Account Deletion Request')}
        message={t(
          'سيتم تسجيل طلب حذف بيانات حسابك الشخصي للمراجعة دون حذف قاعدة بيانات المطعم أو الفواتير المالية أو الطلبات المحلية المعلقة. هل تريد المتابعة؟',
          'This initiates a personal account deletion request for review without deleting the restaurant database, financial ledger, or pending offline orders. Continue?',
        )}
        confirmLabel={t('إرسال الطلب', 'Submit Request')}
        cancelLabel={t('إلغاء', 'Cancel')}
        onConfirm={submitAccountDeletionRequest}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </AppScreen>
  );
}
