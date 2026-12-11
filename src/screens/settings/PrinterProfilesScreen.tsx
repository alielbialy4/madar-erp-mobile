import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppChip, AppIcon, AppSectionHeader, AppText as Text } from '@/components/ui';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppInlineAlert, AppSkeletonList, useAppDialog, useToast } from '@/components/feedback';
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
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';

type Props = NativeStackScreenProps<MoreStackParamList, 'PrinterProfiles'>;

export function PrinterProfilesScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const dialog = useAppDialog();
  const toast = useToast();
  const routeBranchId = route.params?.branchId;
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const branchId = routeBranchId ?? activeBranch?.id ?? '';
  const user = useAuthStore((state) => state.user);
  const tenantSlug = useAuthStore((state) => state.tenantSlug);
  const canManage = hasPermission(user, ['manage_branches', 'manage_settings']);
  const canRecoverLegacy = canManage;
  const legacyReviewScope = `${tenantSlug ?? ''}:${user?.id ?? ''}`;
  const c = useColors();
  const [profiles, setProfiles] = useState<PrinterProfile[]>([]);
  const [legacy, setLegacy] = useState<Awaited<ReturnType<typeof getLegacyPrinterProfileSummaries>>>([]);
  const [selectedLegacy, setSelectedLegacy] = useState<Set<string>>(new Set());
  const [reviewedLegacyScope, setReviewedLegacyScope] = useState('');
  const [defaultId, setDefaultId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [lastSuccess, setLastSuccess] = useState<{ profileId: string | null; at: string | null }>({ profileId: null, at: null });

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
    const unsub = navigation.addListener('focus', () => { void load(); });
    const timer = setTimeout(() => { void load(); }, 0);
    return () => { clearTimeout(timer); unsub(); };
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
      await upsertPrinterProfile({
        ...profile,
        test_evidence: { status: printed ? 'physical_confirmed' : 'sent', tested_at: new Date().toISOString() },
      }, branchId);
      toast.success(t('printerSetup.testSent'));
      await load();
    } catch (error) {
      try {
        await upsertPrinterProfile({ ...profile, test_evidence: { status: 'failed', tested_at: new Date().toISOString() } }, branchId);
      } catch { /* Keep the existing configuration even if test evidence cannot be written. */ }
      toast.error(t(`printerSetup.error.${classifyPrinterTestError(error)}`));
      await load();
    } finally {
      setTestingId(null);
    }
  };

  const claimSelectedLegacy = async () => {
    const ids = [...selectedLegacy];
    if (!ids.length) { toast.show(t('printerManagement.legacy.none'), 'info'); return; }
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
        <AppButton title={t('printerManagement.add')} variant="secondary" onPress={() => navigation.navigate('BranchesList')} />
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
      fab={canManage ? { onPress: () => navigation.navigate('PrinterProfileForm', { branchId }), label: t('printerManagement.add') } : undefined}
      hero={{ eyebrow: activeBranch?.name ?? '', title: t('printerManagement.title'), stats: [{ label: t('printerManagement.title'), value: profiles.length }], compact: true }}
    >
      {branchMismatch ? <AppInlineAlert tone="warning" message={t('printerManagement.branchMismatch')} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {canRecoverLegacy && reviewedLegacyScope !== legacyReviewScope ? (
          <AppButton title={t('printerManagement.legacy.review')} variant="secondary" size="sm" onPress={() => void reviewLegacy()} />
        ) : null}
        <AppButton title={t('printerManagement.queue')} variant="secondary" size="sm" leftIcon="list" onPress={() => navigation.navigate('PrintQueue')} />
        <AppButton title={t('printerManagement.troubleshooting')} variant="secondary" size="sm" leftIcon="tune" onPress={() => navigation.navigate('PrinterDiagnostics', { branchId })} />
      </View>

      {profiles.length === 0 && !loading ? (
        <MadarSurface style={{ gap: spacing.md }}>
          <AppSectionHeader title={t('printerManagement.emptyTitle')} />
          <Text style={{ color: c.textMuted }}>{t('printerManagement.emptyBody')}</Text>
          {canManage ? (
            <View style={{ alignSelf: 'flex-start' }}>
              <AppButton title={t('printerManagement.add')} onPress={() => navigation.navigate('PrinterProfileForm', { branchId })} />
            </View>
          ) : null}
        </MadarSurface>
      ) : null}

      {profiles.map((profile) => {
        const statusKey = profile.test_evidence?.status === 'failed'
          ? 'failed'
          : profile.test_evidence?.status === 'physical_confirmed'
            ? 'confirmed'
            : profile.test_evidence?.status === 'sent'
              ? 'sent'
              : 'unverified';
        const isDefault = defaultId === profile.id;
        return (
          <MadarSurface key={profile.id} padded={false}>
            <DenseRow
              primary={profile.name}
              secondary={`${t(`printerSetup.role.${profile.role}`)} · ${t(`printerSetup.connection.${profile.connection_type}`)} · ${t(`printerSetup.paper.${profile.paper_width}`)} · ${t(profile.branch_id ? 'printerManagement.scope.branch' : 'printerManagement.scope.shared')}`}
              leading={
                <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: c.selectedSurface, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon name="print" size={18} color={c.accent} weight="duotone" />
                </View>
              }
              status={<AppBadge label={t(`printerManagement.status.${profile.enabled ? 'enabled' : 'disabled'}`)} tone={profile.enabled ? 'info' : 'warning'} dot />}
              onPress={canManage ? () => navigation.navigate('PrinterProfileForm', { id: profile.id, branchId }) : undefined}
            />
            <View style={{ gap: spacing.xs, paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.md }}>
              <Text style={{ color: c.textMuted }}>{t(`printerManagement.status.${statusKey}`)}</Text>
              {lastSuccess.profileId === profile.id && lastSuccess.at ? (
                <Text style={{ color: c.textMuted }}>{t('printerManagement.status.lastSuccess', { date: new Date(lastSuccess.at).toLocaleString() })}</Text>
              ) : null}
              {isDefault ? <AppBadge label={t('printerManagement.status.default')} tone="success" dot /> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {canManage ? <AppButton title={t('printerManagement.test')} variant="secondary" size="sm" leftIcon="print" onPress={() => void testPrinter(profile)} loading={testingId === profile.id} /> : null}
                {canManage ? <AppButton title={t('printerManagement.edit')} variant="secondary" size="sm" leftIcon="edit" onPress={() => navigation.navigate('PrinterProfileForm', { id: profile.id, branchId })} /> : null}
                {canManage ? <AppButton title={t(profile.enabled ? 'printerManagement.disable' : 'printerManagement.enable')} variant="ghost" size="sm" onPress={() => void toggleEnabled(profile)} /> : null}
                {canManage ? <AppButton title="حذف" variant="dangerGhost" size="sm" onPress={() => void removeProfile(profile)} /> : null}
              </View>
            </View>
          </MadarSurface>
        );
      })}

      {canRecoverLegacy && reviewedLegacyScope === legacyReviewScope && legacy.length ? (
        <MadarSurface>
          <AppSectionHeader title={t('printerManagement.legacy.title')} />
          <Text style={{ color: c.textMuted }}>{t('printerManagement.legacy.body')}</Text>
          {legacy.map((profile) => (
            <AppChip
              key={profile.id}
              label={`${t(`printerSetup.connection.${profile.connection_type}`)} · ${t(`printerSetup.role.${profile.role}`)} · ${t(`printerSetup.paper.${profile.paper_width}`)}`}
              active={selectedLegacy.has(profile.id)}
              onPress={() => setSelectedLegacy((current) => {
                const next = new Set(current);
                if (next.has(profile.id)) next.delete(profile.id); else next.add(profile.id);
                return next;
              })}
            />
          ))}
          <AppButton title={t('printerManagement.legacy.claim')} variant="secondary" onPress={() => void claimSelectedLegacy()} />
        </MadarSurface>
      ) : null}

      {profiles.length === 0 && loading ? <AppSkeletonList rows={3} /> : null}
    </ListScreenLayout>
  );
}
