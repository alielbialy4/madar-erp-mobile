import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { flexRow, textStart } from '@/constants/layout';
import { AppText } from '@/components/ui/AppText';
import { AppScreen } from '@/components/layout';
import { AppButton, AppInput, AppBadge, AppPasswordInput } from '@/components/ui';
import { DenseRow, DocumentHeader, MadarSection, MadarSurface } from '@/components/madar';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { authAPI } from '@/api/auth';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { hasPermission } from '@/utils/permissions';
import { normalizeApiError } from '@/utils/errors';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';

export function ProfileScreen() {
  const c = useColors();
  const { t } = useTranslation();
  const toast = useToast();
  const navigation = useNavigation<any>();
  const user = useAuthStore((state) => state.user);
  const refreshMe = useAuthStore((state) => state.refreshMe);
  const logout = useAuthStore((state) => state.logout);
  const loading = useAuthStore((state) => state.loading);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [logoutConfirm, setLogoutConfirm] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name ?? '');
    setEmail(user.email ?? '');
    setPhone(user.phone ?? '');
  }, [user]);

  const permCount = user?.permissions?.length ?? 0;
  const isAdmin = Boolean(user?.is_super_admin || hasPermission(user, 'access_admin_routes'));

  const handleUpdateProfile = async () => {
    if (profileSaving) return;
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    if (trimmedName.length < 2) {
      setProfileError('الاسم يجب أن لا يقل عن حرفين');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setProfileError('أدخل بريداً إلكترونياً صحيحاً');
      return;
    }
    setProfileSaving(true);
    setProfileError(null);
    try {
      await authAPI.updateProfile({
        name: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone,
      });
      await refreshMe();
      toast.success('تم تحديث الملف الشخصي بنجاح');
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setProfileError(msg);
      toast.error(msg);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (passwordSaving) return;
    if (!currentPassword) {
      setPasswordError('أدخل كلمة المرور الحالية');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('تأكيد كلمة المرور غير مطابق');
      return;
    }
    setPasswordSaving(true);
    setPasswordError(null);
    try {
      await authAPI.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        new_password_confirmation: confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordOpen(false);
      toast.success('تم تغيير كلمة المرور بنجاح');
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setPasswordError(msg);
      toast.error(msg);
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <AppScreen
      title={t('Profile', { defaultValue: 'الملف الشخصي' })}
      onBack={navigation.canGoBack?.() ? () => navigation.goBack() : undefined}
    >
      <DocumentHeader
        title={user?.name ?? 'مستخدم'}
        subtitle={user?.email ?? user?.phone ?? undefined}
        statusLabel={user?.is_super_admin ? 'مدير أعلى' : undefined}
        statusTone="info"
        meta={activeBranch?.name ? `فرع: ${activeBranch.name}` : 'عرض عام'}
      />

      <View
        style={{
          alignSelf: 'flex-start',
          width: 56,
          height: 56,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surface,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: spacing.xs,
        }}
      >
        <AppText translate={false} align="center" style={{ color: c.accent, fontSize: typography.h2, fontFamily: fonts.extraBold, fontWeight: '800' }}>
          {user?.name?.charAt(0)?.toUpperCase() ?? 'U'}
        </AppText>
      </View>

      <MadarSection title="تحديث البيانات الشخصية">
        <MadarSurface style={{ gap: spacing.md }}>
          <AppInput label="الاسم" value={name} onChangeText={setName} required />
          <AppInput label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" required />
          <AppInput label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          {profileError ? <AppText style={[styles.error, { color: c.danger }]}>{profileError}</AppText> : null}
          <AppButton title="حفظ التعديلات" onPress={() => void handleUpdateProfile()} loading={profileSaving} fullWidth />
        </MadarSurface>
      </MadarSection>

      <MadarSection title="الأمان وكلمة المرور">
        <MadarSurface style={{ gap: spacing.md }}>
          {!passwordOpen ? (
            <AppButton title="تغيير كلمة المرور" variant="secondary" onPress={() => setPasswordOpen(true)} fullWidth />
          ) : (
            <>
              <AppPasswordInput label="كلمة المرور الحالية" value={currentPassword} onChangeText={setCurrentPassword} required />
              <AppPasswordInput label="كلمة المرور الجديدة" value={newPassword} onChangeText={setNewPassword} required />
              <AppPasswordInput label="تأكيد كلمة المرور الجديدة" value={confirmPassword} onChangeText={setConfirmPassword} required />
              {passwordError ? <AppText style={[styles.error, { color: c.danger }]}>{passwordError}</AppText> : null}
              <View style={styles.rowBtns}>
                <AppButton
                  title="إلغاء"
                  variant="secondary"
                  onPress={() => {
                    setPasswordOpen(false);
                    setPasswordError(null);
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                  }}
                  style={{ flex: 1 }}
                />
                <AppButton title="تأكيد التغيير" onPress={() => void handleChangePassword()} loading={passwordSaving} style={{ flex: 2 }} />
              </View>
            </>
          )}
        </MadarSurface>
      </MadarSection>

      <MadarSection title="بيانات المستخدم والسياق">
        <MadarSurface padded={false}>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, padding: spacing.lg }}>
            {(user?.roles ?? []).map((role) => (
              <AppBadge
                key={role}
                label={t(`labels.roles.${role}`, { defaultValue: role })}
                tone="info"
              />
            ))}
          </View>
          <DenseRow primary="الصلاحيات" secondary={`${permCount} صلاحية فعالة`} />
          <DenseRow primary="الفرع الحالي" secondary={activeBranch?.name ?? 'عرض عام'} />
          <DenseRow primary="وضع العرض" secondary={viewMode === 'global' ? 'عرض عام' : 'فرع'} showDivider={false} />
        </MadarSurface>
      </MadarSection>

        <MadarSection title="أدائي وعمولاتي">
          <MadarSurface style={{ gap: spacing.sm }}>
            <AppButton
              title="عمولاتي وسجل الأداء"
              variant="secondary"
              onPress={() => navigation.navigate('Commissions', { initialTab: 'my' })}
              fullWidth
            />
          </MadarSurface>
        </MadarSection>

        {isAdmin ? (
        <MadarSection title="إدارة النظام">
          <MadarSurface style={{ gap: spacing.sm }}>
            <AppButton title="الإعدادات" variant="secondary" onPress={() => navigation.navigate('Settings')} fullWidth />
            {hasPermission(user, 'manage_backups') && viewMode === 'global' ? (
              <AppButton title="النسخ الاحتياطي لقاعدة البيانات" variant="ghost" onPress={() => navigation.navigate('BackupInfo')} fullWidth />
            ) : null}
          </MadarSurface>
        </MadarSection>
      ) : null}

      <AppButton title="تسجيل الخروج" variant="danger" onPress={() => setLogoutConfirm(true)} loading={loading} fullWidth />

      <ConfirmDialog
        visible={logoutConfirm}
        title="تسجيل الخروج"
        message="سيتم تسجيل خروجك من التطبيق."
        confirmLabel="خروج"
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
  error: { ...textStart, fontSize: typography.small, fontFamily: fonts.bold },
  rowBtns: { ...flexRow, gap: spacing.sm },
});
