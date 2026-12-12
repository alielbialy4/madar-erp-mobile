import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { flexRow, textStart } from '@/constants/layout';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { AppText } from '@/components/ui/AppText';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppIcon, AppInput, AppPasswordInput } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppInlineAlert, ConfirmDialog, useToast } from '@/components/feedback';
import { authAPI } from '@/api/auth';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { hasPermission } from '@/utils/permissions';
import { normalizeApiError } from '@/utils/errors';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';

function ProfileRowIcon({ icon }: { icon: string }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.rowIconWell,
        { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
      ]}
    >
      <AppIcon name={icon} size={18} color={c.accent} weight="duotone" />
    </View>
  );
}

export function ProfileScreen() {
  const c = useColors();
  const { t } = useTranslation();
  const toast = useToast();
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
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
  const canBackup = hasPermission(user, 'manage_backups') && viewMode === 'global';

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

  const contextLabel =
    viewMode === 'global'
      ? 'العرض العام (كل الفروع)'
      : activeBranch?.name
        ? `\u2068${activeBranch.name}\u2069`
        : '—';

  return (
    <ListScreenLayout
      title={t('Profile', { defaultValue: 'الملف الشخصي' })}
      subtitle="إدارة الحساب الشخصي، الأدوار، والأمان"
      onBack={navigation.canGoBack?.() ? () => navigation.goBack() : undefined}
      hero={{
        eyebrow: 'الحساب والأمان',
        title: t('Profile', { defaultValue: 'الملف الشخصي' }),
        subtitle: contextLabel,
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
        {/* Integrated Executive Identity Card */}
        <MadarSurface style={styles.identityCard}>
          <View style={styles.identityRow}>
            <View
              style={[
                styles.avatarWell,
                { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
              ]}
            >
              <AppText
                translate={false}
                align="center"
                style={{ color: c.accent, fontSize: typography.h2, fontFamily: fonts.extraBold }}
              >
                {user?.name?.charAt(0)?.toUpperCase() ?? 'U'}
              </AppText>
            </View>

            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={styles.badgeRow}>
                <AppText style={[styles.userName, { color: c.text }]} numberOfLines={1}>
                  {user?.name ?? 'مستخدم'}
                </AppText>
                {user?.is_super_admin ? <AppBadge label="مدير أعلى" tone="info" /> : null}
              </View>
              <AppText translate={false} style={[styles.userContact, { color: c.textMuted }]} numberOfLines={1}>
                {[user?.email, user?.phone].filter(Boolean).join(' · ') || '—'}
              </AppText>
              <View style={styles.badgeRow}>
                {(user?.roles ?? []).map((role) => (
                  <AppBadge
                    key={role}
                    label={t(`labels.roles.${role}`, { defaultValue: role })}
                    tone="info"
                  />
                ))}
                <AppBadge label={`\u2066${permCount}\u2069 صلاحية فعالة`} tone="neutral" />
                <AppBadge label={contextLabel} tone={viewMode === 'global' ? 'info' : 'success'} dot />
              </View>
            </View>
          </View>
        </MadarSurface>

        <MadarSection title="تحديث البيانات الشخصية">
          <MadarSurface style={{ gap: spacing.md }}>
            <View style={tablet ? styles.twoCol : styles.stackCol}>
              <View style={tablet ? styles.col : undefined}>
                <AppInput label="الاسم" value={name} onChangeText={setName} required />
              </View>
              <View style={tablet ? styles.col : undefined}>
                <AppInput label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
              </View>
            </View>
            <AppInput
              label="البريد الإلكتروني"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              required
            />
            {profileError ? <AppInlineAlert tone="danger" message={profileError} /> : null}
            <View style={{ alignSelf: tablet ? 'flex-start' : 'stretch' }}>
              <AppButton
                title="حفظ التعديلات"
                onPress={() => void handleUpdateProfile()}
                loading={profileSaving}
                fullWidth={!tablet}
              />
            </View>
          </MadarSurface>
        </MadarSection>

        <MadarSection title="الأمان وكلمة المرور">
          {!passwordOpen ? (
            <MadarSurface padded={false}>
              <DenseRow
                leading={<ProfileRowIcon icon="lock" />}
                primary="تغيير كلمة المرور"
                secondary="تحديث كلمة مرور الدخول الخاصة بحسابك"
                onPress={() => setPasswordOpen(true)}
                showDivider={false}
              />
            </MadarSurface>
          ) : (
            <MadarSurface style={{ gap: spacing.md }}>
              <AppPasswordInput label="كلمة المرور الحالية" value={currentPassword} onChangeText={setCurrentPassword} required />
              <View style={tablet ? styles.twoCol : styles.stackCol}>
                <View style={tablet ? styles.col : undefined}>
                  <AppPasswordInput label="كلمة المرور الجديدة" value={newPassword} onChangeText={setNewPassword} required />
                </View>
                <View style={tablet ? styles.col : undefined}>
                  <AppPasswordInput label="تأكيد كلمة المرور الجديدة" value={confirmPassword} onChangeText={setConfirmPassword} required />
                </View>
              </View>
              {passwordError ? <AppInlineAlert tone="danger" message={passwordError} /> : null}
              <View style={styles.rowBtns}>
                <AppButton title="تأكيد التغيير" onPress={() => void handleChangePassword()} loading={passwordSaving} />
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
                />
              </View>
            </MadarSurface>
          )}
        </MadarSection>

        <MadarSection title="روابط سريعة">
          <MadarSurface padded={false}>
            <DenseRow
              leading={<ProfileRowIcon icon="insights" />}
              primary="عمولاتي وسجل الأداء"
              secondary="متابعة العمولات المستحقة ومؤشرات الأداء"
              onPress={() => navigation.navigate('Commissions', { initialTab: 'my' })}
              showDivider={isAdmin}
            />
            {isAdmin ? (
              <DenseRow
                leading={<ProfileRowIcon icon="settings" />}
                primary="الإعدادات العامة"
                secondary="تفضيلات النظام والفروع والطابعات"
                onPress={() => navigation.navigate('Settings')}
                showDivider={canBackup}
              />
            ) : null}
            {isAdmin && canBackup ? (
              <DenseRow
                leading={<ProfileRowIcon icon="storage" />}
                primary="النسخ الاحتياطي لقاعدة البيانات"
                secondary="إنشاء وتنزيل نسخة احتياطية فورية للمنشأة"
                onPress={() => navigation.navigate('BackupInfo')}
                showDivider={false}
              />
            ) : null}
          </MadarSurface>
        </MadarSection>

        <View style={{ alignSelf: tablet ? 'flex-start' : 'stretch', minWidth: tablet ? 220 : undefined }}>
          <AppButton
            title="تسجيل الخروج"
            variant="danger"
            leftIcon="logout"
            onPress={() => setLogoutConfirm(true)}
            loading={loading}
            fullWidth={!tablet}
          />
        </View>
      </ScrollView>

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
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  identityCard: {
    gap: spacing.md,
  },
  identityRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarWell: {
    width: 60,
    height: 60,
    borderRadius: radius.card,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  userName: {
    ...textStart,
    fontSize: typography.h4,
    fontFamily: fonts.bold,
  },
  userContact: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
  badgeRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingTop: 2,
  },
  rowIconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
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
  rowBtns: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
