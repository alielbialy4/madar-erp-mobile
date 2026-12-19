import React, { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { flexRow, textStart } from '@/constants/layout';
import { AppText } from '@/components/ui/AppText';
import { AppScreen } from '@/components/layout';
import { AppButton, AppInput } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { ConfirmDialog } from '@/components/feedback';
import { BranchSwitcherScreen } from './BranchSwitcherScreen';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { usePosStore } from '@/store/posStore';
import { authAPI } from '@/api/auth';
import { normalizeApiError } from '@/utils/errors';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { chevronForwardIcon } from '@/utils/rtl';
import { useTu } from '@/i18n/useTu';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { hasPermission } from '@/utils/permissions';

export function SettingsScreen({ navigation }: { navigation: any }) {
  const tx = useTu();
  const { t: tr } = useBranchSettingsLocale();
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const pendingOrdersCount = usePosStore((state) => state.pendingOrders.length);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);
  const canUsers = hasPermission(user, ['manage_users', 'view_users', 'access_admin_routes']);
  const canBranches = hasPermission(user, ['manage_branches', 'view_branches', 'access_admin_routes']);
  const canAdmin = hasPermission(user, ['access_admin_routes']);
  const canCoupons = hasPermission(user, ['manage_coupons', 'access_admin_routes']);
  const canPromotions = hasPermission(user, ['manage_promotions', 'access_admin_routes']);
  const hasAdminRows =
    canUsers ||
    (canBranches && (viewMode === 'global' || Boolean(activeBranch?.id))) ||
    (canAdmin && viewMode === 'global') ||
    canCoupons ||
    canPromotions;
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
      const res = await authAPI.updateProfile({ name, email, phone });
      const updatedUser = res.data?.user ?? (user ? { ...user, name: name.trim(), email: email.trim(), phone: phone.trim() } : null);
      if (updatedUser) {
        await useAuthStore.getState().updateUser(updatedUser);
      }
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
  const navChevron = <MaterialIcons name={chevronForwardIcon()} size={20} color={c.textCaption} />;

  return (
    <AppScreen
      title={tx('الإعدادات')}
      subtitle={tx('إعدادات الحساب والسياق')}
      contentStyle={{ padding: 0, gap: 0 }}
    >
      <View
        style={[
          styles.pageFrame,
          {
            maxWidth: tablet ? 840 : undefined,
            paddingHorizontal: tablet ? spacing.xl : spacing.lg,
          },
        ]}
      >
        <MadarSection
          title={tx('الحساب')}
          action={
            !editingProfile ? (
              <AppButton
                title={tx('تعديل البيانات')}
                variant="outline"
                size="sm"
                onPress={() => {
                  setName(user?.name ?? '');
                  setEmail(user?.email ?? '');
                  setPhone(user?.phone ?? '');
                  setEditingProfile(true);
                }}
              />
            ) : undefined
          }
        >
          {!editingProfile ? (
            <View style={styles.sectionBody}>
              <MadarSurface padded={false}>
                <DenseRow primary={tx('الاسم')} secondary={user?.name ?? '—'} showDivider />
                <DenseRow primary={tx('البريد')} secondary={user?.email ?? '—'} showDivider />
                <DenseRow primary={tx('الهاتف')} secondary={user?.phone ?? '—'} showDivider={false} />
              </MadarSurface>
              {profileMessage ? (
                <AppText style={{ ...textStart, color: c.accent, fontSize: typography.body }}>{profileMessage}</AppText>
              ) : null}
            </View>
          ) : (
            <MadarSurface style={styles.formSurface}>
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
            </MadarSurface>
          )}
        </MadarSection>

        <MadarSection title={tx('الأمان')}>
          {!editingPassword ? (
            <View style={styles.sectionBody}>
              <MadarSurface padded={false}>
                <DenseRow
                  primary={tx('تغيير كلمة المرور')}
                  secondary={tx('تحديث كلمة مرور الحساب')}
                  trailing={navChevron}
                  onPress={() => setEditingPassword(true)}
                  showDivider={false}
                />
              </MadarSurface>
              {passwordMessage ? (
                <AppText style={{ ...textStart, color: c.accent, fontSize: typography.body }}>{passwordMessage}</AppText>
              ) : null}
            </View>
          ) : (
            <MadarSurface style={styles.formSurface}>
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
            </MadarSurface>
          )}
        </MadarSection>

        <MadarSection title={tx('الفروع')}>
          <MadarSurface padded={false}>
            <DenseRow
              primary={tx('تغيير الفرع / العرض العام')}
              secondary={tx('يستخدم X-Branch-Id مثل تطبيق الويب')}
              trailing={navChevron}
              onPress={() => setBranchMode(true)}
              showDivider={false}
            />
          </MadarSurface>
        </MadarSection>

        {hasAdminRows ? (
          <MadarSection title={tx('الإدارة')}>
            <MadarSurface padded={false}>
              {canUsers ? (
                <DenseRow
                  primary={tx('المستخدمون')}
                  secondary={tx('إدارة الحسابات والأدوار')}
                  trailing={navChevron}
                  onPress={() => navigation.navigate('Users')}
                  showDivider
                />
              ) : null}
              {canBranches && (viewMode === 'global' || activeBranch?.id) ? (
                <DenseRow
                  primary={viewMode === 'global' ? tx('الفروع') : tx('إعدادات الفرع و POS')}
                  secondary={tx('إعدادات POS والضريبة لكل فرع')}
                  trailing={navChevron}
                  onPress={() => {
                    if (viewMode === 'global') navigation.navigate('BranchesList');
                    else if (activeBranch?.id) navigation.navigate('BranchPosSettings', { id: activeBranch.id });
                  }}
                  showDivider
                />
              ) : null}
              {canAdmin && viewMode === 'global' ? (
                <>
                  <DenseRow
                    primary={tx('إعدادات المستأجر')}
                    secondary={tx('قراءة بيانات الشركة')}
                    trailing={navChevron}
                    onPress={() => navigation.navigate('TenantSettings')}
                    showDivider
                  />
                  <DenseRow
                    primary={tx('سجل النشاط')}
                    secondary={tx('بحث وتصفية الأحداث')}
                    trailing={navChevron}
                    onPress={() => navigation.navigate('ActivityLogs')}
                    showDivider
                  />
                  <DenseRow
                    primary={tx('النسخ الاحتياطي')}
                    secondary={tx('ويب فقط — سبب التعطيل')}
                    trailing={navChevron}
                    onPress={() => navigation.navigate('BackupInfo')}
                    showDivider
                  />
                </>
              ) : null}
              {canCoupons ? (
                <DenseRow
                  primary={tx('الكوبونات')}
                  trailing={navChevron}
                  onPress={() => navigation.navigate('Coupons')}
                  showDivider
                />
              ) : null}
              {canPromotions ? (
                <DenseRow
                  primary={tx('العروض')}
                  trailing={navChevron}
                  onPress={() => navigation.navigate('Promotions')}
                  showDivider
                />
              ) : null}
              {canCoupons || canPromotions ? (
                <DenseRow
                  primary={tx('بطاقات الهدايا')}
                  trailing={navChevron}
                  onPress={() => navigation.navigate('GiftCards')}
                  showDivider={false}
                />
              ) : null}
            </MadarSurface>
          </MadarSection>
        ) : null}

        <MadarSection title={tx('النظام')}>
          <MadarSurface padded={false}>
            <DenseRow
              primary={tx('الملف الشخصي')}
              secondary={tx('عرض الحساب والأدوار')}
              trailing={navChevron}
              onPress={() => navigation.navigate('Profile')}
              showDivider
            />
            <DenseRow
              primary={tx('حالة المزامنة')}
              secondary={tx('اطلع على حالة الاتصال والمزامنة')}
              trailing={navChevron}
              onPress={() => navigation?.navigate('SyncStatus')}
              showDivider
            />
            <DenseRow
              primary={tx('ملفات الطابعات')}
              secondary={tx('إعداد طابعات الفرع النشط')}
              trailing={navChevron}
              onPress={() => {
                const activeId = useBranchStore.getState().activeBranch?.id;
                if (activeId) navigation.navigate('BranchDetail', { id: activeId });
                else navigation.navigate('BranchesList');
              }}
              showDivider
            />
            <DenseRow
              primary={tx('تشخيص الطباعة')}
              secondary={tx('اختبار اتصال وطباعة عربية')}
              trailing={navChevron}
              onPress={() => navigation?.navigate('PrinterDiagnostics')}
              showDivider
            />
            <DenseRow
              primary={tx('قائمة انتظار الطباعة')}
              secondary={tx('إعادة محاولة المهام الفاشلة')}
              trailing={navChevron}
              onPress={() => navigation?.navigate('PrintQueue')}
              showDivider
            />
            <DenseRow
              primary={tx('الإشعارات')}
              secondary={tx('الإشعارات غير المقروءة')}
              trailing={navChevron}
              onPress={() => navigation?.navigate('Notifications')}
              showDivider
            />
            <DenseRow
              primary={tr('الخصوصية والشروط والدعم', 'Privacy, Terms & Support')}
              secondary={tr('سياسة الخصوصية، الشروط، وطلب حذف الحساب', 'Privacy policy, terms & account deletion request')}
              trailing={navChevron}
              onPress={() => navigation?.navigate('LegalSupport')}
              showDivider={false}
            />
          </MadarSurface>
        </MadarSection>

        <View style={styles.logoutWrap}>
          <AppButton title={tx('تسجيل الخروج')} variant="danger" onPress={() => setLogoutConfirm(true)} loading={busy} fullWidth />
        </View>
      </View>

      <ConfirmDialog
        visible={logoutConfirm}
        title={tx('تأكيد الخروج')}
        message={
          pendingOrdersCount > 0
            ? `${tx('هل تريد إنهاء الجلسة الحالية من التطبيق؟')}\n\nتنبيه: يوجد ${pendingOrdersCount} طلبات أوفلاين غير مزامنة على هذا الجهاز. ستبقى محفوظة محلياً ولن تُفقد، ويُفضّل مزامنتها قبل تسجيل الخروج.`
            : tx('هل تريد إنهاء الجلسة الحالية من التطبيق؟')
        }
        confirmLabel={tx('خروج')}
        onConfirm={() => {
          setLogoutConfirm(false);
          void logout();
        }}
        onCancel={() => setLogoutConfirm(false)}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  pageFrame: {
    width: '100%',
    alignSelf: 'center',
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.xl,
  },
  sectionBody: {
    gap: spacing.sm,
  },
  formSurface: {
    gap: spacing.md,
  },
  logoutWrap: {
    paddingTop: spacing.xs,
  },
});
