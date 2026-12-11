import React, { useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { AppText } from '@/components/ui/AppText';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppInput, AppSectionHeader, AppSegmentedControl } from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { ConfirmDialog } from '@/components/feedback';
import { BranchSwitcherScreen } from './BranchSwitcherScreen';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useThemeStore } from '@/store/themeStore';
import { useLocaleStore } from '@/store/localeStore';
import { authAPI } from '@/api/auth';
import { normalizeApiError } from '@/utils/errors';
import { canUseGlobalView, hasFeature, hasPermission } from '@/utils/permissions';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useTu } from '@/i18n/useTu';
import { navigationRef } from '@/navigation/navigationRef';

const PREF_LABELS = {
  ar: {
    prefsTitle: 'التفضيلات والمظهر',
    themeLabel: 'المظهر',
    light: 'فاتح',
    dark: 'داكن',
    diagnosticsTitle: 'تشخيص وأعطال العملاء',
    diagnosticsSub: 'أعطال الأجهزة والمزامنة والطباعة',
    backupSub: 'إنشاء وتنزيل نسخة احتياطية لقاعدة البيانات',
    printerFilesSub: 'إعداد الطابعات والاختبارات وقائمة الطباعة',
    branchSwitchSub: 'التبديل بين الفروع أو تفعيل العرض العام لكل الفروع',
    rolesSub: 'عرض مصفوفة الصلاحيات للأدوار',
    tenantSub: 'بيانات المنشأة وتفضيلات الواجهة',
    importExportTitle: 'الاستيراد والتصدير',
    importExportSub: 'استيراد وتصدير البيانات (CSV / Excel)',
  },
  en: {
    prefsTitle: 'Preferences & Appearance',
    themeLabel: 'Appearance',
    light: 'Light',
    dark: 'Dark',
    diagnosticsTitle: 'Client Diagnostics',
    diagnosticsSub: 'Device, sync, and print error logs',
    backupSub: 'Create and download database backups',
    printerFilesSub: 'Printer profiles, tests, and print queue',
    branchSwitchSub: 'Switch active branch or enable global all-branches view',
    rolesSub: 'View role permission matrix',
    tenantSub: 'Business identity, branding, and workspace preferences',
    importExportTitle: 'Import & Export',
    importExportSub: 'Import and export operational data (CSV / Excel)',
  },
  fr: {
    prefsTitle: 'Préférences et apparence',
    themeLabel: 'Apparence',
    light: 'Clair',
    dark: 'Sombre',
    diagnosticsTitle: 'Diagnostics client',
    diagnosticsSub: 'Journaux d’erreurs appareil, synchro et impression',
    backupSub: 'Créer et télécharger une sauvegarde de la base',
    printerFilesSub: 'Profils d’imprimantes, tests et file d’impression',
    branchSwitchSub: 'Changer de succursale ou activer la vue globale',
    rolesSub: 'Consulter la matrice des autorisations par rôle',
    tenantSub: 'Identité de l’entreprise, marque et préférences',
    importExportTitle: 'Importation et exportation',
    importExportSub: 'Importer et exporter les données (CSV / Excel)',
  },
} as const;

export function SettingsScreen({ navigation }: { navigation: any }) {
  const tx = useTu();
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const user = useAuthStore((state) => state.user);
  const refreshMe = useAuthStore((state) => state.refreshMe);
  const logout = useAuthStore((state) => state.logout);
  const viewMode = useBranchStore((state) => state.viewMode);
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const language = useLocaleStore((state) => state.language);
  const setLanguage = useLocaleStore((state) => state.setLanguage);
  const l = PREF_LABELS[language === 'en' ? 'en' : language === 'fr' ? 'fr' : 'ar'];
  const canDiagnostics = hasPermission(user, ['view_activity_logs', 'access_admin_routes']);
  const canUsers = hasPermission(user, ['manage_users', 'manage_employees']);
  const canBranches =
    (hasPermission(user, 'manage_branches') || canUseGlobalView(user)) &&
    (viewMode === 'global' || canUseGlobalView(user));
  const canSalesChannels = hasPermission(user, 'manage_sales_channels') && hasFeature(user, 'sales_channels');
  const canTenantSettings = hasPermission(user, ['manage_settings', 'manage_branches', 'access_admin_routes']);
  const canActivityLogs = hasPermission(user, 'view_activity_logs');
  const canImportExport = hasPermission(user, [
    'manage_categories',
    'manage_products',
    'manage_customers',
    'manage_suppliers',
    'manage_expenses',
    'manage_inventory',
    'manage_purchases',
    'import_data',
    'export_data',
    'access_admin_routes',
  ]);
  const canBackup = hasPermission(user, 'manage_backups') && viewMode === 'global';
  const canCoupons = hasPermission(user, 'manage_coupons') && hasFeature(user, 'coupons');
  const canPromotions = hasPermission(user, 'manage_promotions');
  const canGiftCards = hasPermission(user, 'manage_gift_cards');
  const [branchMode, setBranchMode] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingPassword, setEditingPassword] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);

  if (branchMode) return <BranchSwitcherScreen onDone={() => setBranchMode(false)} />;

  const handleUpdateProfile = async () => {
    setBusy(true);
    setProfileMessage(null);
    try {
      await authAPI.updateProfile({ name: name.trim(), email: email.trim(), phone: phone.trim() });
      await refreshMe({ skipBranchBootstrap: true }).catch(() => {});
      setProfileMessage(tx('تم تحديث البيانات بنجاح'));
      setEditingProfile(false);
    } catch (err) {
      setProfileMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      setPasswordMessage(tx('كلمة المرور الجديدة غير متطابقة'));
      return;
    }
    setBusy(true);
    setPasswordMessage(null);
    try {
      await authAPI.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        new_password_confirmation: confirmPassword,
      });
      setPasswordMessage(tx('تم تغيير كلمة المرور بنجاح'));
      setEditingPassword(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const rowActions = { ...flexRow, gap: spacing.sm };

  return (
    <ListScreenLayout
      title={tx('الإعدادات')}
      subtitle={tx('إعدادات الحساب والسياق')}
      hero={{
        eyebrow: tx('النظام'),
        title: tx('الإعدادات'),
        subtitle: tx('إعدادات الحساب والسياق'),
        compact: true,
      }}
    >
      <ScrollView
        contentContainerStyle={{
          width: '100%',
          maxWidth: 880,
          alignSelf: 'center',
          paddingHorizontal: tablet ? spacing.xxl : spacing.lg,
          gap: spacing.xl,
          paddingBottom: spacing.xxxl,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title={tx('الحساب')} />
          {!editingProfile ? (
            <>
              <MadarSurface padded={false}>
                <DenseRow primary={tx('الاسم')} secondary={user?.name ?? '—'} showDivider />
                <DenseRow primary={tx('البريد')} secondary={user?.email ?? '—'} showDivider />
                <DenseRow primary={tx('الهاتف')} secondary={user?.phone ?? '—'} showDivider={false} />
              </MadarSurface>
              <View style={{ alignSelf: tablet ? 'flex-start' : 'stretch' }}>
                <AppButton
                  title={tx('تعديل البيانات')}
                  variant="secondary"
                  onPress={() => {
                    setName(user?.name ?? '');
                    setEmail(user?.email ?? '');
                    setPhone(user?.phone ?? '');
                    setEditingProfile(true);
                  }}
                />
              </View>
            </>
          ) : (
            <>
              <AppInput label={tx('الاسم')} value={name} onChangeText={setName} />
              <AppInput label={tx('البريد')} value={email} onChangeText={setEmail} keyboardType="email-address" />
              <AppInput label={tx('الهاتف')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
              {profileMessage ? (
                <AppText style={{ ...textStart, color: c.accent, fontSize: typography.body }}>{profileMessage}</AppText>
              ) : null}
              <View style={rowActions}>
                <AppButton title={tx('حفظ')} onPress={handleUpdateProfile} loading={busy} style={{ flex: 1 }} />
                <AppButton title={tx('إلغاء')} variant="secondary" onPress={() => setEditingProfile(false)} style={{ flex: 1 }} />
              </View>
            </>
          )}
        </View>

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title={tx('الأمان')} />
          {!editingPassword ? (
            <MadarSurface padded={false}>
              <DenseRow
                primary={tx('تغيير كلمة المرور')}
                secondary={tx('تحديث كلمة مرور الحساب')}
                onPress={() => setEditingPassword(true)}
                showDivider={false}
              />
            </MadarSurface>
          ) : (
            <>
              <AppInput label={tx('كلمة المرور الحالية')} value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry />
              <AppInput label={tx('كلمة المرور الجديدة')} value={newPassword} onChangeText={setNewPassword} secureTextEntry />
              <AppInput label={tx('تأكيد كلمة المرور')} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry />
              {passwordMessage ? (
                <AppText style={{ ...textStart, color: c.accent, fontSize: typography.body }}>{passwordMessage}</AppText>
              ) : null}
              <View style={rowActions}>
                <AppButton title={tx('تغيير')} onPress={handleChangePassword} loading={busy} style={{ flex: 1 }} />
                <AppButton
                  title={tx('إلغاء')}
                  variant="secondary"
                  onPress={() => {
                    setEditingPassword(false);
                    setPasswordMessage(null);
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </>
          )}
        </View>

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title={l.prefsTitle} />
          <MadarSurface style={{ gap: spacing.md }}>
            <View style={{ gap: spacing.xs, maxWidth: tablet ? 420 : undefined }}>
              <AppText style={{ ...textStart, color: c.textMuted, fontSize: typography.small }}>{tx('Language')}</AppText>
              <AppSegmentedControl
                value={language}
                onChange={(v) => { void setLanguage(v as 'ar' | 'en' | 'fr'); }}
                options={[
                  { value: 'ar', label: 'العربية' },
                  { value: 'en', label: 'English' },
                  { value: 'fr', label: 'Français' },
                ]}
              />
            </View>
            <View style={{ gap: spacing.xs, maxWidth: tablet ? 320 : undefined }}>
              <AppText style={{ ...textStart, color: c.textMuted, fontSize: typography.small }}>{l.themeLabel}</AppText>
              <AppSegmentedControl
                value={theme}
                onChange={(v) => setTheme(v as 'light' | 'dark')}
                options={[
                  { value: 'light', label: l.light },
                  { value: 'dark', label: l.dark },
                ]}
              />
            </View>
          </MadarSurface>
        </View>

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title={tx('الفروع')} />
          <MadarSurface padded={false}>
            <DenseRow
              primary={tx('تغيير الفرع / العرض العام')}
              secondary={l.branchSwitchSub}
              onPress={() => setBranchMode(true)}
              showDivider={false}
            />
          </MadarSurface>
        </View>

        {(canUsers ||
          canBranches ||
          canSalesChannels ||
          canTenantSettings ||
          canActivityLogs ||
          canImportExport ||
          canBackup ||
          canCoupons ||
          canPromotions ||
          canGiftCards) ? (
          <View style={{ gap: spacing.sm }}>
            <AppSectionHeader title={tx('الإدارة')} />
            <MadarSurface padded={false}>
              {canUsers ? (
                <>
                  <DenseRow primary={tx('المستخدمون')} secondary={tx('إدارة الحسابات والأدوار')} onPress={() => navigation.navigate('Users')} showDivider />
                  <DenseRow primary={tx('الأدوار والصلاحيات')} secondary={l.rolesSub} onPress={() => navigation.navigate('Roles')} showDivider />
                </>
              ) : null}
              {canBranches ? (
                <DenseRow
                  primary={tx('الفروع')}
                  secondary={tx('إعدادات POS والضريبة لكل فرع')}
                  onPress={() => {
                    void (async () => {
                      if (viewMode !== 'global' && canUseGlobalView(user)) {
                        await useBranchStore.getState().switchBranch(null);
                        if (navigationRef.isReady()) {
                          navigationRef.navigate('MoreTab', { screen: 'BranchesList' });
                          return;
                        }
                      }
                      navigation.navigate('BranchesList');
                    })();
                  }}
                  showDivider
                />
              ) : null}
              {canSalesChannels ? (
                <DenseRow primary={tx('قنوات البيع')} secondary={tx('إعدادات وأسعار تطبيقات التوصيل والقنوات')} onPress={() => navigation.navigate('SalesChannels')} showDivider />
              ) : null}
              {canTenantSettings ? (
                <DenseRow primary={tx('إعدادات المستأجر')} secondary={l.tenantSub} onPress={() => navigation.navigate('TenantSettings')} showDivider />
              ) : null}
              {canActivityLogs ? (
                <DenseRow primary={tx('سجل النشاط')} secondary={tx('بحث وتصفية الأحداث')} onPress={() => navigation.navigate('ActivityLogs')} showDivider />
              ) : null}
              {canImportExport ? (
                <DenseRow primary={l.importExportTitle} secondary={l.importExportSub} onPress={() => navigation.navigate('ImportExport')} showDivider />
              ) : null}
              {canBackup ? (
                <DenseRow primary={tx('النسخ الاحتياطي')} secondary={l.backupSub} onPress={() => navigation.navigate('BackupInfo')} showDivider />
              ) : null}
              {canCoupons ? (
                <DenseRow primary={tx('الكوبونات')} onPress={() => navigation.navigate('Coupons')} showDivider />
              ) : null}
              {canPromotions ? (
                <DenseRow primary={tx('العروض')} onPress={() => navigation.navigate('Promotions')} showDivider />
              ) : null}
              {canGiftCards ? (
                <DenseRow primary={tx('بطاقات الهدايا')} onPress={() => navigation.navigate('GiftCards')} showDivider={false} />
              ) : null}
            </MadarSurface>
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title={tx('النظام')} />
          <MadarSurface padded={false}>
            <DenseRow primary={tx('الملف الشخصي')} secondary={tx('عرض الحساب والأدوار')} onPress={() => navigation.navigate('Profile')} showDivider />
            <DenseRow primary={tx('حالة المزامنة')} secondary={tx('اطلع على حالة الاتصال والمزامنة')} onPress={() => navigation?.navigate('SyncStatus')} showDivider />
            <DenseRow
              primary={tx('ملفات الطابعات')}
              secondary={l.printerFilesSub}
              onPress={() => {
                const activeId = useBranchStore.getState().activeBranch?.id;
                if (activeId) navigation.navigate('PrinterProfiles', { branchId: activeId });
                else navigation.navigate('BranchesList');
              }}
              showDivider
            />
            <DenseRow primary={tx('الإشعارات')} secondary={tx('الإشعارات غير المقروءة')} onPress={() => navigation?.navigate('Notifications')} showDivider={canDiagnostics || __DEV__} />
            {canDiagnostics ? (
              <DenseRow primary={l.diagnosticsTitle} secondary={l.diagnosticsSub} onPress={() => navigation.navigate('ClientDiagnostics')} showDivider={__DEV__} />
            ) : null}
            {__DEV__ ? (
              <DenseRow
                primary="MADAR SIGNATURE — Design Lab"
                secondary="Dev-Only Interactive Component & Motion System"
                onPress={() => navigation.navigate('MadarSignatureDesignLab')}
                showDivider={false}
              />
            ) : null}
          </MadarSurface>
        </View>

        <View style={{ alignSelf: tablet ? 'flex-start' : 'stretch', minWidth: tablet ? 220 : undefined }}>
          <AppButton title={tx('تسجيل الخروج')} variant="danger" onPress={() => setLogoutConfirm(true)} loading={busy} fullWidth={!tablet} />
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={logoutConfirm}
        title={tx('تسجيل الخروج')}
        message={tx('سيتم تسجيل خروجك من التطبيق.')}
        confirmLabel={tx('خروج')}
        onConfirm={() => {
          setLogoutConfirm(false);
          void logout();
        }}
        onCancel={() => setLogoutConfirm(false)}
      />
    </ListScreenLayout>
  );
}
