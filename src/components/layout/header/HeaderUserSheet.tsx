import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as Updates from 'expo-updates';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { useAppDialog, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { clearLocalSessionData } from '@/services/session/clearLocalSessionData';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { chevronForwardIcon } from '@/utils/rtl';

type Props = {
  visible: boolean;
  onClose: () => void;
  onNavigate: (action: SidebarNavAction) => void;
};

function Row({
  icon,
  label,
  onPress,
  tone = 'default',
  trailing,
  showChevron = false,
  disabled,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  tone?: 'default' | 'warning' | 'danger';
  trailing?: React.ReactNode;
  showChevron?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  const color = tone === 'danger' ? c.danger : tone === 'warning' ? c.warning : c.text;
  const wellBg =
    tone === 'danger'
      ? c.softDanger
      : tone === 'warning'
        ? c.softWarning
        : c.softPrimary;
  const wellBorder =
    tone === 'danger'
      ? c.softDangerBorder
      : tone === 'warning'
        ? c.softWarningBorder
        : c.softPrimaryBorder;
  const iconColor =
    tone === 'danger' ? c.danger : tone === 'warning' ? c.warning : c.accent;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? c.surfaceMuted : c.surface,
          borderColor: pressed ? c.softPrimaryBorder : c.borderSubtle,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <View style={[styles.rowIconWell, { backgroundColor: wellBg, borderColor: wellBorder }]}>
        <AppIcon name={icon} size={18} color={iconColor} weight="duotone" />
      </View>
      <AppText style={[styles.rowLabel, { color }]} numberOfLines={1}>
        {label}
      </AppText>
      {trailing ?? (showChevron ? <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} /> : null)}
    </Pressable>
  );
}

export function HeaderUserSheet({ visible, onClose, onNavigate }: Props) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const dialog = useAppDialog();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const [checkingUpdates, setCheckingUpdates] = useState(false);

  const name = user?.name?.trim() || t('header.defaultUser');
  const email = user?.email?.trim() || null;
  const rawRole = String(
    typeof user?.roles?.[0] === 'string'
      ? user.roles[0]
      : (user?.roles?.[0] as { name?: string } | undefined)?.name ?? '',
  );
  const roleKeyExact = `labels.roles.${rawRole}`;
  const roleKeyLower = `labels.roles.${rawRole.toLowerCase().replace(/[\s-]+/g, '_')}`;
  const role = rawRole
    ? i18n.exists(roleKeyExact)
      ? t(roleKeyExact)
      : i18n.exists(roleKeyLower)
        ? t(roleKeyLower)
        : rawRole
    : '';
  const showTenantSettings = Boolean(
    user?.is_super_admin || hasPermission(user, 'manage_settings'),
  );
  const initial = name.charAt(0).toUpperCase() || 'U';
  const branchBadgeLabel =
    viewMode === 'global' ? t('All Branches') : activeBranch?.name ?? null;

  const handleClearCache = async () => {
    const ok = await dialog.confirm({
      title: t('header.clearCache'),
      message: t('header.clearCacheDescription'),
      confirmLabel: t('header.clearCache'),
      cancelLabel: t('header.cancel'),
      tone: 'warning',
      icon: 'delete-sweep',
    });
    if (!ok) return;
    onClose();
    try {
      await clearLocalSessionData();
      await logout();
    } catch {
      toast.error(t('header.clearCache'));
    }
  };

  const handleLogout = async () => {
    const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
    const logoutPrompt =
      lang === 'fr'
        ? 'Voulez-vous vraiment vous déconnecter de cette session ?'
        : lang === 'en'
          ? 'Are you sure you want to sign out of this session?'
          : 'هل أنت متأكد من تسجيل الخروج من هذا الحساب؟';
    const ok = await dialog.confirm({
      title: t('header.logout'),
      message: logoutPrompt,
      confirmLabel: t('header.logout'),
      cancelLabel: t('header.cancel'),
      destructive: true,
      icon: 'logout',
    });
    if (!ok) return;
    onClose();
    await logout();
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true);
    try {
      if (!Updates.isEnabled) {
        toast.show(t('header.updatesUnavailable'), 'warning');
        return;
      }
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) {
        toast.show(t('header.noUpdates'), 'info');
        return;
      }
      await Updates.fetchUpdateAsync();
      toast.success(t('header.updateReady'));
      await Updates.reloadAsync();
    } catch {
      toast.show(t('header.updatesUnavailable'), 'warning');
    } finally {
      setCheckingUpdates(false);
    }
  };

  return (
    <AppBottomSheet visible={visible} onClose={onClose} title={t('header.defaultUser')}>
      <View style={styles.sheetStack}>
        <View
          style={[
            styles.profileCard,
            { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
          ]}
        >
          <View style={[styles.avatar, { backgroundColor: c.primary }]}>
            <AppText translate={false} style={[styles.avatarText, { color: c.onPrimary }]}>
              {initial}
            </AppText>
          </View>
          <View style={styles.headerCopy}>
            <AppText style={[styles.name, { color: c.text }]} numberOfLines={1}>
              {name}
            </AppText>
            {email ? (
              <AppText translate={false} style={[styles.email, { color: c.textMuted }]} numberOfLines={1}>
                {email}
              </AppText>
            ) : null}
            <View style={styles.badgesRow}>
              {role ? <AppBadge label={role} tone="info" /> : null}
              {branchBadgeLabel ? <AppBadge label={branchBadgeLabel} tone="neutral" /> : null}
            </View>
          </View>
        </View>

        <View style={styles.actionsGroup}>
          <Row
            icon="person-outline"
            label={t('header.profile')}
            showChevron
            onPress={() => {
              onClose();
              onNavigate({ kind: 'more', screen: 'Profile' });
            }}
          />
          {showTenantSettings ? (
            <Row
              icon="settings"
              label={t('header.tenantSettings')}
              showChevron
              onPress={() => {
                onClose();
                onNavigate({ kind: 'more', screen: 'TenantSettings' });
              }}
            />
          ) : null}
          <Row
            icon="system-update"
            label={t('header.checkForUpdates')}
            disabled={checkingUpdates}
            showChevron={!checkingUpdates}
            trailing={checkingUpdates ? <ActivityIndicator size="small" color={c.textMuted} /> : undefined}
            onPress={() => void handleCheckUpdates()}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: c.borderSubtle }]} />

        <View style={styles.actionsGroup}>
          <Row
            icon="delete-sweep"
            label={t('header.clearCache')}
            tone="warning"
            onPress={() => void handleClearCache()}
          />
          <Row
            icon="logout"
            label={t('header.logout')}
            tone="danger"
            onPress={() => void handleLogout()}
          />
        </View>
      </View>
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetStack: {
    gap: spacing.sm + 2,
  },
  profileCard: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md + 2,
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    fontFamily: fonts.extraBold,
    fontSize: typography.cardTitle,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  name: {
    ...textStart,
    fontFamily: fonts.extraBold,
    fontSize: typography.cardTitle,
  },
  email: {
    ...textStart,
    fontFamily: fonts.regular,
    fontSize: typography.caption,
  },
  badgesRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
    marginTop: 2,
  },
  actionsGroup: {
    gap: spacing.xs + 2,
  },
  row: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 3,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  rowIconWell: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowLabel: {
    ...textStart,
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: typography.small,
  },
  divider: {
    height: 1,
    marginVertical: spacing.xxs,
  },
});
