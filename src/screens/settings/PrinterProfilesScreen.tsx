import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ListScreenLayout } from '@/components/layout';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';
import { AppButton, AppChip, AppIcon, AppSectionHeader, AppText as Text } from '@/components/ui';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppEmptyState, AppInlineAlert, AppSkeletonList, useAppDialog, useToast } from '@/components/feedback';
import { DenseRow, MadarSurface } from '@/components/madar';
import {
  claimLegacyPrinterProfiles,
  deletePrinterProfile,
  getLegacyPrinterProfileSummaries,
  getPrinterProfiles,
  upsertPrinterProfile,
} from '@/services/printing/printerProfiles';
import { resolveReceiptProfile } from '@/services/printing/branchPrintBinding';
import { printEngine } from '@/services/printing/printEngine';
import { classifyPrinterTestError } from '@/services/printing/printerTestError';
import { getPrintDiagnostics } from '@/services/printing/printDiagnostics';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import type { PrinterProfile } from '@/types/printing';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';

type Props = NativeStackScreenProps<MoreStackParamList, 'PrinterProfiles'>;

export function PrinterProfilesScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const dialog = useAppDialog();
  const toast = useToast();
  const routeBranchId = route.params?.branchId;
  const branches = useBranchStore((state) => state.branches);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const branchId = routeBranchId ?? activeBranch?.id ?? '';
  const resolvedBranchName =
    branches.find((b) => String(b.id) === String(branchId))?.name ??
    activeBranch?.name ??
    'الطباعة المحلية';
  const user = useAuthStore((state) => state.user);
  const tenantSlug = useAuthStore((state) => state.tenantSlug);
  const canManage = hasPermission(user, ['manage_branches', 'manage_settings']);
  const canRecoverLegacy = canManage;
  const legacyReviewScope = `${tenantSlug ?? ''}:${user?.id ?? ''}`;
  const c = useColors();
  const { width } = useWindowDimensions();
  const stackBadges = width < 560;
  const tabBarInset = useTabBarBottomInset(spacing.xl);

  const [profiles, setProfiles] = useState<PrinterProfile[]>([]);
  const [legacy, setLegacy] = useState<Awaited<ReturnType<typeof getLegacyPrinterProfileSummaries>>>([]);
  const [selectedLegacy, setSelectedLegacy] = useState<Set<string>>(new Set());
  const [reviewedLegacyScope, setReviewedLegacyScope] = useState('');
  const [defaultId, setDefaultId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [lastSuccess, setLastSuccess] = useState<{ profileId: string | null; at: string | null }>({
    profileId: null,
    at: null,
  });

  const load = useCallback(async () => {
    if (!branchId) {
      setProfiles([]);
      setLegacy([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [printerRows, recoveredRows, resolved, diagnostics] = await Promise.all([
        getPrinterProfiles(branchId),
        canRecoverLegacy && reviewedLegacyScope === legacyReviewScope
          ? getLegacyPrinterProfileSummaries(true)
          : Promise.resolve([]),
        resolveReceiptProfile(branchId),
        getPrintDiagnostics(),
      ]);
      setProfiles(printerRows);
      setLegacy(recoveredRows.filter((profile) => !profile.branch_id || profile.branch_id === branchId));
      setDefaultId(resolved?.id ?? null);
      setLastSuccess({ profileId: diagnostics.last_profile_id, at: diagnostics.last_success_at });
    } finally {
      setLoading(false);
    }
  }, [branchId, canRecoverLegacy, legacyReviewScope, reviewedLegacyScope]);

  React.useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      void load();
    });
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [navigation, load]);

  const branchMismatch = Boolean(routeBranchId && activeBranch?.id && routeBranchId !== activeBranch.id);

  const toggleEnabled = async (profile: PrinterProfile) => {
    if (profile.enabled) {
      const confirmed = await dialog.confirm({
        title: t('printerManagement.disableTitle'),
        message: t('printerManagement.disableBody'),
        confirmLabel: t('printerManagement.disable'),
        cancelLabel: t('printerSetup.cancel'),
        destructive: true,
      });
      if (!confirmed) return;
    }
    try {
      await upsertPrinterProfile({ ...profile, enabled: !profile.enabled }, branchId);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('printerSetup.saveFailed'));
    }
  };

  const removeProfile = async (profile: PrinterProfile) => {
    const confirmed = await dialog.confirm({
      title: 'حذف ملف الطابعة',
      message: `هل أنت متأكد من حذف ملف الطابعة «${profile.name}» من هذا الجهاز؟`,
      confirmLabel: 'حذف',
      cancelLabel: t('printerSetup.cancel'),
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await deletePrinterProfile(profile.id);
      toast.success('تم حذف ملف الطابعة');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('printerSetup.saveFailed'));
    }
  };

  const testPrinter = async (profile: PrinterProfile) => {
    const start = await dialog.confirm({
      title: t('printerSetup.testTitle'),
      message: t('printerSetup.testBody'),
      confirmLabel: t('printerSetup.printTest'),
      cancelLabel: t('printerSetup.cancel'),
      icon: 'print',
    });
    if (!start) return;
    setTestingId(profile.id);
    try {
      await printEngine.printTestPage(profile);
      const printed = await dialog.confirm({
        title: t('printerSetup.physicalConfirmed'),
        message: t('printerSetup.testSentExplain'),
        confirmLabel: t('printerSetup.physicalConfirmed'),
        cancelLabel: t('printerSetup.cancel'),
        icon: 'task-alt',
      });
      await upsertPrinterProfile(
        {
          ...profile,
          test_evidence: {
            status: printed ? 'physical_confirmed' : 'sent',
            tested_at: new Date().toISOString(),
          },
        },
        branchId,
      );
      toast.success(t('printerSetup.testSent'));
      await load();
    } catch (error) {
      try {
        await upsertPrinterProfile(
          { ...profile, test_evidence: { status: 'failed', tested_at: new Date().toISOString() } },
          branchId,
        );
      } catch {
        /* Keep existing configuration even if test evidence cannot be written. */
      }
      toast.error(t(`printerSetup.error.${classifyPrinterTestError(error)}`));
      await load();
    } finally {
      setTestingId(null);
    }
  };

  const claimSelectedLegacy = async () => {
    const ids = [...selectedLegacy];
    if (!ids.length) {
      toast.show(t('printerManagement.legacy.none'), 'info');
      return;
    }
    const accepted = await dialog.confirm({
      title: t('printerManagement.legacy.confirmTitle'),
      message: t('printerManagement.legacy.confirmBody'),
      confirmLabel: t('printerManagement.legacy.claim'),
      cancelLabel: t('printerSetup.cancel'),
      destructive: false,
    });
    if (!accepted) return;
    try {
      const result = await claimLegacyPrinterProfiles(ids, true);
      toast.success(t('printerManagement.legacy.claimed', { count: result.claimed }));
      setSelectedLegacy(new Set());
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('printerSetup.saveFailed'));
    }
  };

  const reviewLegacy = async () => {
    const accepted = await dialog.confirm({
      title: t('printerManagement.legacy.reviewTitle'),
      message: t('printerManagement.legacy.reviewBody'),
      confirmLabel: t('printerManagement.legacy.review'),
      cancelLabel: t('printerSetup.cancel'),
    });
    if (accepted) setReviewedLegacyScope(legacyReviewScope);
  };

  if (!branchId) {
    return (
      <ListScreenLayout title={t('printerManagement.title')} onBack={navigation.goBack}>
        <AppInlineAlert message={t('printerManagement.branchMissing')} />
        <View style={{ alignSelf: 'flex-start' }}>
          <AppButton
            title="اختيار الفرع"
            variant="secondary"
            leftIcon="store"
            onPress={() => navigation.navigate('BranchesList')}
          />
        </View>
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title={t('printerManagement.title')}
      subtitle={t('printerManagement.subtitle')}
      onBack={navigation.goBack}
      onRefresh={load}
      refreshing={loading}
      fab={
        canManage
          ? {
              onPress: () => navigation.navigate('PrinterProfileForm', { branchId }),
              label: t('printerManagement.add'),
            }
          : undefined
      }
      hero={{
        eyebrow: `\u2068${resolvedBranchName}\u2069`,
        title: t('printerManagement.title'),
        subtitle: t('printerManagement.subtitle'),
        stats: [{ label: t('printerManagement.title'), value: profiles.length }],
        compact: true,
      }}
    >
      <ScrollView
        contentContainerStyle={{ gap: spacing.lg, paddingBottom: tabBarInset }}
        showsVerticalScrollIndicator={false}
      >
        {branchMismatch ? <AppInlineAlert tone="warning" message={t('printerManagement.branchMismatch')} /> : null}

        <MadarSurface style={styles.toolbarCard}>
        <View style={styles.toolbarRow}>
          <AppButton
            title={t('printerManagement.queue')}
            variant="secondary"
            size="sm"
            leftIcon="list"
            onPress={() => navigation.navigate('PrintQueue')}
          />
          <AppButton
            title={t('printerManagement.troubleshooting')}
            variant="secondary"
            size="sm"
            leftIcon="tune"
            onPress={() => navigation.navigate('PrinterDiagnostics', { branchId })}
          />
          {canRecoverLegacy && reviewedLegacyScope !== legacyReviewScope ? (
            <AppButton
              title={t('printerManagement.legacy.review')}
              variant="ghost"
              size="sm"
              leftIcon="history"
              onPress={() => void reviewLegacy()}
            />
          ) : null}
        </View>
      </MadarSurface>

      {profiles.length === 0 && !loading ? (
        <MadarSurface>
          <AppEmptyState
            title={t('printerManagement.emptyTitle')}
            message={t('printerManagement.emptyBody')}
            ctaLabel={canManage ? t('printerManagement.add') : undefined}
            onCtaPress={canManage ? () => navigation.navigate('PrinterProfileForm', { branchId }) : undefined}
          />
        </MadarSurface>
      ) : null}

      {profiles.map((profile) => {
        const statusKey =
          profile.test_evidence?.status === 'failed'
            ? 'failed'
            : profile.test_evidence?.status === 'physical_confirmed'
              ? 'confirmed'
              : profile.test_evidence?.status === 'sent'
                ? 'sent'
                : 'unverified';
        const isDefault = defaultId === profile.id;
        const addressDetail =
          profile.connection_type === 'network_tcp' && profile.ip
            ? `\u2066${profile.ip}:${profile.port ?? 9100}\u2069`
            : profile.connection_type === 'bluetooth_android' && profile.bluetoothAddress
              ? `\u2066${profile.bluetoothAddress}\u2069`
              : null;

        const profileBadges = (
          <View style={[styles.badgesCol, !stackBadges && styles.badgesColEnd]}>
            {isDefault ? <AppBadge label={t('printerManagement.status.default')} tone="success" dot /> : null}
            <AppBadge
              label={t(`printerManagement.status.${profile.enabled ? 'enabled' : 'disabled'}`)}
              tone={profile.enabled ? 'info' : 'warning'}
              dot
            />
          </View>
        );

        return (
          <MadarSurface key={profile.id} padded={false}>
            <DenseRow
              primary={`\u2068${profile.name}\u2069`}
              secondary={[
                t(`printerSetup.role.${profile.role}`),
                t(`printerSetup.connection.${profile.connection_type}`),
                addressDetail,
                t(`printerSetup.paper.${profile.paper_width}`),
                t(profile.branch_id ? 'printerManagement.scope.branch' : 'printerManagement.scope.shared'),
              ]
                .filter(Boolean)
                .join(' · ')}
              meta={
                lastSuccess.profileId === profile.id && lastSuccess.at
                  ? `${t(`printerManagement.status.${statusKey}`)} · ${t('printerManagement.status.lastSuccess', { date: new Date(lastSuccess.at).toLocaleString('ar-EG-u-nu-latn') })}`
                  : t(`printerManagement.status.${statusKey}`)
              }
              leading={
                <View
                  style={[
                    styles.iconWell,
                    {
                      backgroundColor: profile.enabled ? c.softPrimary : c.surfaceMuted,
                      borderColor: profile.enabled ? c.softPrimaryBorder : c.borderSubtle,
                    },
                  ]}
                >
                  <AppIcon
                    name="print"
                    size={18}
                    color={profile.enabled ? c.accent : c.textMuted}
                    weight="duotone"
                  />
                </View>
              }
              inlineStatus={stackBadges ? profileBadges : undefined}
              status={!stackBadges ? profileBadges : undefined}
              showDivider={canManage}
              onPress={canManage ? () => navigation.navigate('PrinterProfileForm', { id: profile.id, branchId }) : undefined}
            />
            {canManage ? (
              <View style={[styles.cardActions, { backgroundColor: c.surfaceMuted }]}>
                <AppButton
                  title={t('printerManagement.test')}
                  variant="secondary"
                  size="sm"
                  leftIcon="print"
                  onPress={() => void testPrinter(profile)}
                  loading={testingId === profile.id}
                />
                <AppButton
                  title={t('printerManagement.edit')}
                  variant="secondary"
                  size="sm"
                  leftIcon="edit"
                  onPress={() => navigation.navigate('PrinterProfileForm', { id: profile.id, branchId })}
                />
                <AppButton
                  title={t(profile.enabled ? 'printerManagement.disable' : 'printerManagement.enable')}
                  variant="secondary"
                  size="sm"
                  onPress={() => void toggleEnabled(profile)}
                />
                <AppButton
                  title="حذف"
                  variant="dangerGhost"
                  size="sm"
                  onPress={() => void removeProfile(profile)}
                />
              </View>
            ) : null}
          </MadarSurface>
        );
      })}

      {canRecoverLegacy && reviewedLegacyScope === legacyReviewScope && legacy.length ? (
        <MadarSurface style={{ gap: spacing.md }}>
          <AppSectionHeader title={t('printerManagement.legacy.title')} />
          <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.small }}>
            {t('printerManagement.legacy.body')}
          </Text>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs + 2 }}>
            {legacy.map((profile) => (
              <AppChip
                key={profile.id}
                label={`${t(`printerSetup.connection.${profile.connection_type}`)} · ${t(`printerSetup.role.${profile.role}`)} · ${t(`printerSetup.paper.${profile.paper_width}`)}`}
                active={selectedLegacy.has(profile.id)}
                onPress={() =>
                  setSelectedLegacy((current) => {
                    const next = new Set(current);
                    if (next.has(profile.id)) next.delete(profile.id);
                    else next.add(profile.id);
                    return next;
                  })
                }
              />
            ))}
          </View>
          <View style={{ alignSelf: 'flex-start' }}>
            <AppButton
              title={t('printerManagement.legacy.claim')}
              variant="secondary"
              size="sm"
              onPress={() => void claimSelectedLegacy()}
            />
          </View>
        </MadarSurface>
      ) : null}

        {profiles.length === 0 && loading ? <AppSkeletonList rows={3} /> : null}
      </ScrollView>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  toolbarCard: {
    paddingVertical: spacing.sm + 2,
  },
  toolbarRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  badgesCol: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  badgesColEnd: {
    justifyContent: 'flex-end',
  },
  cardActions: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
