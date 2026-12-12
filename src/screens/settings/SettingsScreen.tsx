import React, { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { AppText } from '@/components/ui/AppText';
import { ListScreenLayout } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppIcon,
  AppInput,
  AppPasswordInput,
  AppSectionHeader,
  AppSegmentedControl,
} from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { AppInlineAlert, ConfirmDialog } from '@/components/feedback';
import { BranchSwitcherScreen } from './BranchSwitcherScreen';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useThemeStore } from '@/store/themeStore';
import { useLocaleStore } from '@/store/localeStore';
import { authAPI } from '@/api/auth';
import { normalizeApiError } from '@/utils/errors';
import { canUseGlobalView, hasFeature, hasPermission } from '@/utils/permissions';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useTu } from '@/i18n/useTu';
import { navigationRef } from '@/navigation/navigationRef';

const PREF_LABELS = {
  ar: {
    prefsTitle: 'التفضيلات والمظهر',
    langLabel: 'لغة الواجهة',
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
    couponsSub: 'إدارة أكواد الخصم وصلاحيتها',
    promotionsSub: 'إدارة العروض الترويجية التلقائية',
    giftCardsSub: 'إصدار ومتابعة أرصدة بطاقات الهدايا',
    globalViewLabel: 'العرض العام (كل الفروع)',
    superAdminLabel: 'مدير النظام',
  },
  en: {
    prefsTitle: 'Preferences & Appearance',
    langLabel: 'Interface Language',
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
    couponsSub: 'Manage discount codes and validity',
    promotionsSub: 'Configure automatic promotional offers',
    giftCardsSub: 'Issue and track gift card balances',
    globalViewLabel: 'Global View (All Branches)',
    superAdminLabel: 'Super Admin',
  },
  fr: {
    prefsTitle: 'Préférences et apparence',
    langLabel: 'Langue de l’interface',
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
    couponsSub: 'Gérer les codes promotionnels',
    promotionsSub: 'Configurer les offres promotionnelles',
    giftCardsSub: 'Émettre et suivre les cartes-cadeaux',
    globalViewLabel: 'Vue globale (toutes les succursales)',
    superAdminLabel: 'Super Admin',
  },
} as const;

type RowItem = {
  key: string;
  icon: string;
  primary: string;
  secondary?: string;
  onPress: () => void;
};

function SettingsIconWell({ icon, accent = false }: { icon: string; accent?: boolean }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.iconWell,
        {
          backgroundColor: accent ? c.softPrimary : c.surfaceMuted,
          borderColor: accent ? c.softPrimaryBorder : c.borderSubtle,
        },
      ]}
    >
      <AppIcon name={icon} size={18} color={accent ? c.accent : c.textMuted} weight="duotone" />
    </View>
  );
}

export function SettingsScreen({ navigation }: { navigation: any }) {
  const tx = useTu();
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const user = useAuthStore((state) => state.user);
  const refreshMe = useAuthStore((state) => state.refreshMe);
  const logout = useAuthStore((state) => state.logout);
  const viewMode = useBranchStore((state) => state.viewMode);
  const activeBranch = useBranchStore((state) => state.activeBranch);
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
  const [profileMessage, setProfileMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);

  if (branchMode) return <BranchSwitcherScreen onDone={() => setBranchMode(false)} />;

  const handleUpdateProfile = async () => {
    setBusy(true);
    setProfileMessage(null);
    try {
      await authAPI.updateProfile({ name: name.trim(), email: email.trim(), phone: phone.trim() });
      await refreshMe({ skipBranchBootstrap: true }).catch(() => {});
      setProfileMessage({ text: tx('تم تحديث البيانات بنجاح'), tone: 'success' });
      setEditingProfile(false);
    } catch (err) {
      setProfileMessage({ text: normalizeApiError(err).message, tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ text: tx('كلمة المرور الجديدة غير متطابقة'), tone: 'danger' });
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
      setPasswordMessage({ text: tx('تم تغيير كلمة المرور بنجاح'), tone: 'success' });
      setEditingPassword(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordMessage({ text: normalizeApiError(err).message, tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const adminRows: RowItem[] = [
    ...(canUsers
      ? [
          {
            key: 'users',
            icon: 'people',
            primary: tx('المستخدمون'),
            secondary: tx('إدارة الحسابات والأدوار'),
            onPress: () => navigation.navigate('Users'),
          },
          {
            key: 'roles',
            icon: 'shield',
            primary: tx('الأدوار والصلاحيات'),
            secondary: l.rolesSub,
            onPress: () => navigation.navigate('Roles'),
          },
        ]
      : []),
    ...(canBranches
      ? [
          {
            key: 'branches',
            icon: 'store',
            primary: tx('الفروع'),
            secondary: tx('إعدادات POS والضريبة لكل فرع'),
            onPress: () => {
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
            },
          },
        ]
      : []),
    ...(canSalesChannels
      ? [
          {
            key: 'sales-channels',
            icon: 'storefront',
            primary: tx('قنوات البيع'),
            secondary: tx('إعدادات وأسعار تطبيقات التوصيل والقنوات'),
            onPress: () => navigation.navigate('SalesChannels'),
          },
        ]
      : []),
    ...(canTenantSettings
      ? [
          {
            key: 'tenant',
            icon: 'business',
            primary: tx('إعدادات المنشأة'),
            secondary: l.tenantSub,
            onPress: () => navigation.navigate('TenantSettings'),
          },
        ]
      : []),
    ...(canActivityLogs
      ? [
          {
            key: 'activity',
            icon: 'history',
            primary: tx('سجل النشاط'),
            secondary: tx('بحث وتصفية الأحداث'),
            onPress: () => navigation.navigate('ActivityLogs'),
          },
        ]
      : []),
    ...(canImportExport
      ? [
          {
            key: 'import-export',
            icon: 'import-export',
            primary: l.importExportTitle,
            secondary: l.importExportSub,
            onPress: () => navigation.navigate('ImportExport'),
          },
        ]
      : []),
    ...(canBackup
      ? [
          {
            key: 'backup',
            icon: 'storage',
            primary: tx('النسخ الاحتياطي'),
            secondary: l.backupSub,
            onPress: () => navigation.navigate('BackupInfo'),
          },
        ]
      : []),
    ...(canCoupons
      ? [
          {
            key: 'coupons',
            icon: 'confirmation-number',
            primary: tx('الكوبونات'),
            secondary: l.couponsSub,
            onPress: () => navigation.navigate('Coupons'),
          },
        ]
      : []),
    ...(canPromotions
      ? [
          {
            key: 'promotions',
            icon: 'campaign',
            primary: tx('العروض'),
            secondary: l.promotionsSub,
            onPress: () => navigation.navigate('Promotions'),
          },
        ]
      : []),
    ...(canGiftCards
      ? [
          {
            key: 'gift-cards',
            icon: 'card-giftcard',
            primary: tx('بطاقات الهدايا'),
            secondary: l.giftCardsSub,
            onPress: () => navigation.navigate('GiftCards'),
          },
        ]
      : []),
  ];

  const systemRows: RowItem[] = [
    {
      key: 'profile',
      icon: 'person',
      primary: tx('الملف الشخصي'),
      secondary: tx('عرض الحساب والأدوار'),
      onPress: () => navigation.navigate('Profile'),
    },
    {
      key: 'sync',
      icon: 'sync',
      primary: tx('حالة المزامنة'),
      secondary: tx('اطلع على حالة الاتصال والمزامنة'),
      onPress: () => navigation?.navigate('SyncStatus'),
    },
    {
      key: 'printers',
      icon: 'print',
      primary: tx('ملفات الطابعات'),
      secondary: l.printerFilesSub,
      onPress: () => {
        const activeId = useBranchStore.getState().activeBranch?.id;
        if (activeId) navigation.navigate('PrinterProfiles', { branchId: activeId });
        else navigation.navigate('BranchesList');
      },
    },
    {
      key: 'notifications',
      icon: 'notifications',
      primary: tx('الإشعارات'),
      secondary: tx('الإشعارات غير المقروءة'),
      onPress: () => navigation?.navigate('Notifications'),
    },
    ...(canDiagnostics
      ? [
          {
            key: 'diagnostics',
            icon: 'bug-report',
            primary: l.diagnosticsTitle,
            secondary: l.diagnosticsSub,
            onPress: () => navigation.navigate('ClientDiagnostics'),
          },
        ]
      : []),
    ...(__DEV__
      ? [
          {
            key: 'design-lab',
            icon: 'auto-awesome',
            primary: 'MADAR SIGNATURE — Design Lab',
            secondary: 'Dev-Only Interactive Component & Motion System',
            onPress: () => navigation.navigate('MadarSignatureDesignLab'),
          },
        ]
      : []),
  ];

  const branchLabel =
    viewMode === 'global'
      ? l.globalViewLabel
      : activeBranch?.name
        ? `\u2068${activeBranch.name}\u2069`
        : '—';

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
          {profileMessage && !editingProfile ? (
            <AppInlineAlert tone={profileMessage.tone} message={profileMessage.text} />
          ) : null}
          {!editingProfile ? (
            <MadarSurface style={styles.accountCard}>
              <View style={styles.accountTopRow}>
                <View
                  style={[
                    styles.avatarWell,
                    { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
                  ]}
                >
                  <AppText
                    translate={false}
                    align="center"
                    style={{ color: c.accent, fontSize: typography.h3, fontFamily: fonts.extraBold }}
                  >
                    {user?.name?.charAt(0)?.toUpperCase() ?? 'U'}
                  </AppText>
                </View>

                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View style={styles.nameBadgeRow}>
                    <AppText style={[styles.accountName, { color: c.text }]} numberOfLines={1}>
                      {user?.name ?? '—'}
                    </AppText>
                    {user?.is_super_admin ? (
                      <AppBadge label={l.superAdminLabel} tone="info" />
                    ) : null}
                  </View>
                  <AppText translate={false} style={[styles.accountMeta, { color: c.textMuted }]} numberOfLines={1}>
                    {[user?.email, user?.phone].filter(Boolean).join(' · ') || '—'}
                  </AppText>
                  <View style={styles.contextChipRow}>
                    <AppBadge label={branchLabel} tone={viewMode === 'global' ? 'info' : 'success'} dot />
                  </View>
                </View>
              </View>

              <View style={[styles.accountFooter, { borderTopColor: c.borderSubtle }]}>
                <AppButton
                  title={tx('تعديل البيانات')}
                  variant="secondary"
                  size="sm"
                  leftIcon="edit"
                  onPress={() => {
                    setName(user?.name ?? '');
                    setEmail(user?.email ?? '');
                    setPhone(user?.phone ?? '');
                    setProfileMessage(null);
                    setEditingProfile(true);
                  }}
                />
                <AppButton
                  title={tx('الملف الشخصي')}
                  variant="ghost"
                  size="sm"
                  leftIcon="person"
                  onPress={() => navigation.navigate('Profile')}
                />
              </View>
            </MadarSurface>
          ) : (
            <MadarSurface style={{ gap: spacing.md }}>
              <View style={tablet ? styles.twoCol : styles.stackCol}>
                <View style={tablet ? styles.col : undefined}>
                  <AppInput label={tx('الاسم')} value={name} onChangeText={setName} required />
                </View>
                <View style={tablet ? styles.col : undefined}>
                  <AppInput label={tx('الهاتف')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                </View>
              </View>
              <AppInput label={tx('البريد')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" required />
              {profileMessage ? (
                <AppInlineAlert tone={profileMessage.tone} message={profileMessage.text} />
              ) : null}
              <View style={styles.formActions}>
                <AppButton title={tx('حفظ')} onPress={() => void handleUpdateProfile()} loading={busy} />
                <AppButton title={tx('إلغاء')} variant="secondary" onPress={() => setEditingProfile(false)} />
              </View>
            </MadarSurface>
          )}
        </View>

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title={tx('الأمان')} />
          {passwordMessage && !editingPassword ? (
            <AppInlineAlert tone={passwordMessage.tone} message={passwordMessage.text} />
          ) : null}
          {!editingPassword ? (
            <MadarSurface padded={false}>
              <DenseRow
                leading={<SettingsIconWell icon="lock" />}
                primary={tx('تغيير كلمة المرور')}
                secondary={tx('تحديث كلمة مرور الحساب')}
                onPress={() => {
                  setPasswordMessage(null);
                  setEditingPassword(true);
                }}
                showDivider={false}
              />
            </MadarSurface>
          ) : (
            <MadarSurface style={{ gap: spacing.md }}>
              <AppPasswordInput label={tx('كلمة المرور الحالية')} value={currentPassword} onChangeText={setCurrentPassword} required />
              <View style={tablet ? styles.twoCol : styles.stackCol}>
                <View style={tablet ? styles.col : undefined}>
                  <AppPasswordInput label={tx('كلمة المرور الجديدة')} value={newPassword} onChangeText={setNewPassword} required />
                </View>
                <View style={tablet ? styles.col : undefined}>
                  <AppPasswordInput label={tx('تأكيد كلمة المرور')} value={confirmPassword} onChangeText={setConfirmPassword} required />
                </View>
              </View>
              {passwordMessage ? (
                <AppInlineAlert tone={passwordMessage.tone} message={passwordMessage.text} />
              ) : null}
              <View style={styles.formActions}>
                <AppButton title={tx('تغيير')} onPress={() => void handleChangePassword()} loading={busy} />
                <AppButton
                  title={tx('إلغاء')}
                  variant="secondary"
                  onPress={() => {
                    setEditingPassword(false);
                    setPasswordMessage(null);
                  }}
                />
              </View>
            </MadarSurface>
          )}
        </View>

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title={l.prefsTitle} />
          <MadarSurface>
            <View style={tablet ? styles.twoCol : styles.stackCol}>
              <View style={{ flex: 1.25, gap: spacing.xs }}>
                <AppText style={[styles.prefLabel, { color: c.textMuted }]}>{l.langLabel}</AppText>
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
              <View style={{ flex: 1, gap: spacing.xs }}>
                <AppText style={[styles.prefLabel, { color: c.textMuted }]}>{l.themeLabel}</AppText>
                <AppSegmentedControl
                  value={theme}
                  onChange={(v) => setTheme(v as 'light' | 'dark')}
                  options={[
                    { value: 'light', label: l.light },
                    { value: 'dark', label: l.dark },
                  ]}
                />
              </View>
            </View>
          </MadarSurface>
        </View>

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title={tx('الفروع')} />
          <MadarSurface padded={false}>
            <DenseRow
              leading={<SettingsIconWell icon="store" accent />}
              primary={tx('تغيير الفرع / العرض العام')}
              secondary={l.branchSwitchSub}
              status={<AppBadge label={branchLabel} tone={viewMode === 'global' ? 'info' : 'success'} />}
              onPress={() => setBranchMode(true)}
              showDivider={false}
            />
          </MadarSurface>
        </View>

        {adminRows.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <AppSectionHeader title={tx('الإدارة')} />
            <MadarSurface padded={false}>
              {adminRows.map((row, idx) => (
                <DenseRow
                  key={row.key}
                  leading={<SettingsIconWell icon={row.icon} />}
                  primary={row.primary}
                  secondary={row.secondary}
                  onPress={row.onPress}
                  showDivider={idx < adminRows.length - 1}
                />
              ))}
            </MadarSurface>
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title={tx('النظام')} />
          <MadarSurface padded={false}>
            {systemRows.map((row, idx) => (
              <DenseRow
                key={row.key}
                leading={<SettingsIconWell icon={row.icon} />}
                primary={row.primary}
                secondary={row.secondary}
                onPress={row.onPress}
                showDivider={idx < systemRows.length - 1}
              />
            ))}
          </MadarSurface>
        </View>

        <View style={{ alignSelf: tablet ? 'flex-start' : 'stretch', minWidth: tablet ? 220 : undefined }}>
          <AppButton
            title={tx('تسجيل الخروج')}
            variant="danger"
            leftIcon="logout"
            onPress={() => setLogoutConfirm(true)}
            loading={busy}
            fullWidth={!tablet}
          />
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

const styles = StyleSheet.create({
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  accountCard: {
    gap: spacing.md,
  },
  accountTopRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarWell: {
    width: 54,
    height: 54,
    borderRadius: radius.card,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  nameBadgeRow: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  accountName: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  accountMeta: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
  contextChipRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingTop: 2,
  },
  accountFooter: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.sm + 2,
    borderTopWidth: 1,
  },
  twoCol: {
    ...flexRow,
    gap: spacing.md,
  },
  stackCol: {
    gap: spacing.md,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
  formActions: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  prefLabel: {
    ...textStart,
    fontSize: typography.controlLabel,
    fontFamily: fonts.bold,
  },
});
