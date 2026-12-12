import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { branchesManageAPI } from '@/api/branchesManage';
import { posRegistersAPI, type MobilePosRegister } from '@/api/posRegisters';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppIcon, AppInput, AppSwitch } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { AttentionBand, DenseRow, EntityRow, FinancialValue, MadarSection, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { getOrCreateMobilePosDeviceId } from '@/services/storage/registerSessionContext';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import type { MoreStackParamList } from '@/types/navigation';
import type { BranchManageRow } from '@/types/branches';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchRegisters'>;

export function BranchRegistersScreen({ route, navigation }: Props) {
  const c = useColors();
  const toast = useToast();
  const { can } = usePermissions();
  const branchId = String(route.params.id);
  const canManage = can(['configure_pos_registers', 'access_admin_routes']);

  const [branch, setBranch] = useState<BranchManageRow | null>(null);
  const [registers, setRegisters] = useState<MobilePosRegister[]>([]);
  const [deviceUuid, setDeviceUuid] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [drawerName, setDrawerName] = useState('');
  const [createActive, setCreateActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<MobilePosRegister | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [branchRes, regs, localDevice] = await Promise.all([
        branchesManageAPI.get(branchId),
        posRegistersAPI.list(branchId),
        getOrCreateMobilePosDeviceId(),
      ]);
      setBranch(extractData<BranchManageRow>(branchRes) ?? null);
      setRegisters(Array.isArray(regs) ? regs : []);
      setDeviceUuid(localDevice);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const registerMode = (branch as { register_mode?: string } | null)?.register_mode || 'legacy_shared_drawer';
  const multiRegisterActive = registerMode === 'multi_register';
  const activeCount = registers.filter((r) => r.is_active).length;
  const openSessionsCount = registers.filter((r) => Boolean(r.current_session)).length;

  const openEdit = (reg: MobilePosRegister) => {
    setEditing(reg);
    setEditCode(reg.code);
    setEditName(reg.name);
    setEditLabel((reg as { device_label?: string | null }).device_label ?? '');
  };

  const handleCreate = async () => {
    if (!code.trim() || !name.trim() || !drawerName.trim()) {
      toast.error('أدخل الكود واسم الجهاز واسم الدرج.');
      return;
    }
    setSaving(true);
    try {
      await posRegistersAPI.provisionWithDrawer(
        {
          code: code.trim(),
          name: name.trim(),
          drawer_name: drawerName.trim(),
          is_active: createActive,
        },
        branchId,
      );
      toast.success('تم إنشاء جهاز الكاشير والدرج');
      setCreateOpen(false);
      setCode('');
      setName('');
      setDrawerName('');
      setCreateActive(true);
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!editing) return;
    if (!editCode.trim() || !editName.trim()) {
      toast.error('أدخل الكود والاسم.');
      return;
    }
    setActionBusy(true);
    try {
      await posRegistersAPI.update(
        editing.uuid,
        {
          code: editCode.trim(),
          name: editName.trim(),
          device_label: editLabel.trim() || null,
        },
        branchId,
      );
      toast.success('تم تحديث بيانات الكاشير');
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setActionBusy(false);
    }
  };

  const toggleActive = async (reg: MobilePosRegister) => {
    if (reg.is_active && reg.current_session) {
      toast.error('لا يمكن تعطيل جهاز عليه جلسة مفتوحة.');
      return;
    }
    setActionBusy(true);
    try {
      if (reg.is_active) await posRegistersAPI.deactivate(reg.uuid, branchId);
      else await posRegistersAPI.activate(reg.uuid, branchId);
      toast.success(reg.is_active ? 'تم تعطيل الجهاز' : 'تم تفعيل الجهاز');
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setActionBusy(false);
    }
  };

  const togglePairDevice = async (reg: MobilePosRegister) => {
    setActionBusy(true);
    try {
      if (reg.paired_device_uuid && reg.paired_device_uuid === deviceUuid) {
        await posRegistersAPI.unpair(reg.uuid, branchId);
        toast.success('تم فك اقتران الجهاز');
      } else {
        await posRegistersAPI.pair(
          reg.uuid,
          { device_uuid: deviceUuid, device_label: editLabel.trim() || 'mobile' },
          branchId,
        );
        toast.success('تم اقتران هذا الجهاز بالكاشير');
      }
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setActionBusy(false);
    }
  };

  const displayBranchName = branch?.name ?? route.params.name;

  return (
    <ListScreenLayout
      title={displayBranchName ? `أجهزة \u2068${displayBranchName}\u2069` : 'أجهزة الكاشير بالفرع'}
      subtitle="إدارة الأجهزة والربط بالأدراج والجلسات"
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'تعدد الأجهزة',
        title: displayBranchName ? `\u2068${displayBranchName}\u2069` : 'أجهزة الكاشير',
        subtitle: multiRegisterActive ? 'وضع الأجهزة المتعددة مفعّل' : 'وضع الدرج المشترك للفرع',
        compact: true,
        stats: [
          { label: 'الأجهزة', value: registers.length },
          { label: 'النشطة', value: activeCount, tone: 'success' },
          { label: 'جلسات مفتوحة', value: openSessionsCount, tone: openSessionsCount ? 'success' : 'default' },
        ],
        actions: canManage ? (
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs + 2 }}>
            {multiRegisterActive ? (
              <AppButton title="جهاز كاشير جديد" leftIcon="add" size="sm" onPress={() => setCreateOpen(true)} />
            ) : (
              <AppButton
                title="معالج الترقية"
                size="sm"
                leftIcon="system-update"
                onPress={() => navigation.navigate('BranchMultiRegisterUpgrade', { id: branchId, name: displayBranchName })}
              />
            )}
            <AppButton
              title="فحص الجاهزية"
              variant="secondary"
              size="sm"
              leftIcon="fact-check"
              onPress={() => navigation.navigate('MultiRegisterCutover', { id: branchId, name: displayBranchName })}
            />
          </View>
        ) : undefined,
      }}
    >
      {loading && registers.length === 0 ? <AppLoadingState /> : null}
      {error && registers.length === 0 ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <MadarSection title="خزينة الفرع المرتبطة">
          <MadarSurface padded={false}>
            <EntityRow
              fallback={<AppIcon name="wallet" size={18} color={c.accent} weight="duotone" />}
              primary={
                branch?.default_vault?.name || branch?.vault?.name
                  ? `\u2068${branch?.default_vault?.name ?? branch?.vault?.name}\u2069`
                  : 'لم تُحدَّد خزينة افتراضية'
              }
              secondary={`وضع التشغيل: ${multiRegisterActive ? 'تعدد أجهزة الكاشير والأدراج' : 'الدرج المشترك للفرع'}`}
              badgeLabel={multiRegisterActive ? 'أدراج متعددة' : 'درج مشترك'}
              badgeTone={multiRegisterActive ? 'info' : 'warning'}
              showDivider={false}
            />
          </MadarSurface>
        </MadarSection>

        {!multiRegisterActive && !loading ? (
          <AttentionBand
            title="وضع الدرج المشترك"
            items={[
              {
                id: 'legacy-mode',
                title: 'الفرع يعمل حالياً بنظام الدرج المشترك. تفعيل الأجهزة المتعددة يتم بعد ترقية وضع الفرع.',
                tone: 'warning',
              },
            ]}
          />
        ) : null}

        {multiRegisterActive && activeCount === 0 && !loading ? (
          <AttentionBand
            title="لا توجد أجهزة كاشير نشطة"
            items={[
              {
                id: 'no-active-registers',
                title: 'جميع أجهزة الكاشير معطّلة أو لا توجد أجهزة مسجلة؛ لن يتمكن الكاشير من فتح جلسة درج جديدة حتى تفعيل جهاز واحد على الأقل.',
                tone: 'danger',
              },
            ]}
          />
        ) : null}

        {registers.length === 0 && !loading && !error ? (
          <AppEmptyState
            title="لا توجد أجهزة كاشير"
            message={multiRegisterActive ? 'أضف أول جهاز كاشير مع درج نقدي خاص به.' : 'لا توجد أجهزة مسجلة لهذا الفرع.'}
            ctaLabel={multiRegisterActive && canManage ? 'جهاز كاشير جديد' : undefined}
            onCtaPress={multiRegisterActive && canManage ? () => setCreateOpen(true) : undefined}
          />
        ) : (
          <MadarSection
            title="الأجهزة المسجلة"
            action={<AppBadge label={String(registers.length)} tone="neutral" />}
          >
            <View style={{ gap: spacing.sm + 2 }}>
              {registers.map((reg) => {
                const pairedHere = Boolean(deviceUuid && reg.paired_device_uuid === deviceUuid);
                const deviceLabel = (reg as { device_label?: string | null }).device_label;
                const drawerFaId =
                  reg.drawer?.financial_account_id ??
                  (reg as { cash_drawer_financial_account_id?: string | null }).cash_drawer_financial_account_id ??
                  null;
                const subtitleParts = [
                  `الكود: \u2066${reg.code}\u2069`,
                  reg.drawer?.name ? `الدرج: \u2068${reg.drawer.name}\u2069` : 'بدون درج مرتبط',
                  drawerFaId ? `حساب: \u2066${String(drawerFaId).slice(0, 8)}\u2069` : null,
                ].filter(Boolean);

                const pairingText = pairedHere
                  ? `مقترن بهذا الجهاز${deviceLabel ? ` (\u2068${deviceLabel}\u2069)` : ''}`
                  : reg.paired_device_uuid
                    ? `مقترن بجهاز آخر${deviceLabel ? ` (\u2068${deviceLabel}\u2069)` : ''}`
                    : 'غير مقترن بجهاز';

                const sessionText = reg.current_session
                  ? `جلسة مفتوحة${reg.current_session.cashier?.name ? ` — \u2068${reg.current_session.cashier.name}\u2069` : ''}`
                  : 'بدون جلسة مفتوحة';

                return (
                  <MadarSurface key={reg.uuid} padded={false}>
                    <DenseRow
                      leading={
                        <View
                          style={[
                            styles.regIconWell,
                            {
                              backgroundColor: reg.is_active ? c.softPrimary : c.surfaceMuted,
                              borderColor: reg.is_active ? c.softPrimaryBorder : c.borderSubtle,
                            },
                          ]}
                        >
                          <AppIcon
                            name="devices"
                            size={18}
                            color={reg.is_active ? c.accent : c.textMuted}
                            weight="duotone"
                          />
                        </View>
                      }
                      primary={`\u2068${reg.name}\u2069`}
                      secondary={subtitleParts.join(' · ')}
                      meta={`${pairingText} · ${sessionText}`}
                      status={
                        <View style={styles.regTrailingCol}>
                          {reg.drawer?.current_balance != null ? (
                            <FinancialValue amount={reg.drawer.current_balance} currency="ج.م" level="inline" />
                          ) : null}
                          <AppBadge label={reg.is_active ? 'نشط' : 'معطل'} tone={reg.is_active ? 'success' : 'warning'} dot />
                        </View>
                      }
                      showDivider={Boolean(reg.current_session || canManage)}
                      onPress={
                        canManage
                          ? () => openEdit(reg)
                          : reg.current_session
                            ? () => navigation.navigate('RegisterSessionDetail', { id: reg.current_session!.uuid, branchId })
                            : undefined
                      }
                    />
                    {(reg.current_session || canManage) ? (
                      <View style={[styles.regFooter, { backgroundColor: c.surfaceMuted }]}>
                        {canManage ? (
                          <AppButton
                            title="تعديل وإعداد الاقتران"
                            size="sm"
                            variant="secondary"
                            leftIcon="edit"
                            onPress={() => openEdit(reg)}
                          />
                        ) : null}
                        {reg.current_session ? (
                          <AppButton
                            title="تفاصيل الجلسة المفتوحة"
                            size="sm"
                            variant="secondary"
                            leftIcon="receipt-long"
                            onPress={() => navigation.navigate('RegisterSessionDetail', { id: reg.current_session!.uuid, branchId })}
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </MadarSurface>
                );
              })}
            </View>
          </MadarSection>
        )}
      </ScrollView>

      <AppBottomSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title="جهاز كاشير جديد"
        size="form"
        footer={
          <View style={styles.actionRow}>
            <AppButton title="إلغاء" variant="secondary" style={{ flex: 1 }} onPress={() => setCreateOpen(false)} />
            <AppButton title="إنشاء الجهاز" loading={saving} style={{ flex: 1.4 }} onPress={() => void handleCreate()} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput label="الكود" required value={code} onChangeText={setCode} placeholder="REG-01" />
          <AppInput label="اسم الجهاز" required value={name} onChangeText={setName} placeholder="كاشير الصالة" />
          <AppInput label="اسم الدرج المرتبط" required value={drawerName} onChangeText={setDrawerName} placeholder="درج كاشير 1" />
          <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: c.text, fontFamily: fonts.medium, fontSize: typography.small, ...textStart }}>
              نشط عند الإنشاء
            </Text>
            <AppSwitch value={createActive} onValueChange={setCreateActive} />
          </View>
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.name ?? 'تعديل الجهاز'}
        size="form"
        footer={
          editing ? (
            <View style={styles.actionRow}>
              <AppButton title="إغلاق" variant="secondary" style={{ flex: 1 }} onPress={() => setEditing(null)} />
              <AppButton title="حفظ التعديلات" loading={actionBusy} style={{ flex: 1.5 }} onPress={() => void handleUpdate()} />
            </View>
          ) : undefined
        }
      >
        {editing ? (
          <View style={{ gap: spacing.md }}>
            <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: c.textMuted, fontSize: typography.small, ...textStart }}>الحالة الحالية</Text>
              <AppBadge label={editing.is_active ? 'نشط' : 'معطل'} tone={editing.is_active ? 'success' : 'warning'} dot />
            </View>
            <AppInput label="الكود" required value={editCode} onChangeText={setEditCode} />
            <AppInput label="اسم الجهاز" required value={editName} onChangeText={setEditName} />
            <AppInput label="تسمية الجهاز المقترن" value={editLabel} onChangeText={setEditLabel} placeholder="iPad / Cashier-1" />
            <View style={styles.actionRow}>
              <AppButton
                title={editing.paired_device_uuid === deviceUuid ? 'فك الاقتران' : 'ربط بهذا الجهاز'}
                variant="secondary"
                size="sm"
                disabled={actionBusy}
                onPress={() => void togglePairDevice(editing)}
                style={{ flex: 1 }}
              />
              <AppButton
                title={editing.is_active ? 'تعطيل الجهاز' : 'تفعيل الجهاز'}
                variant={editing.is_active ? 'dangerGhost' : 'secondary'}
                size="sm"
                disabled={actionBusy}
                onPress={() => void toggleActive(editing)}
                style={{ flex: 1 }}
              />
            </View>
            {editing.current_session ? (
              <AppButton
                title="عرض تفاصيل الجلسة المفتوحة"
                variant="secondary"
                size="sm"
                leftIcon="receipt-long"
                onPress={() => {
                  const sessionId = editing.current_session!.uuid;
                  setEditing(null);
                  navigation.navigate('RegisterSessionDetail', { id: sessionId, branchId });
                }}
              />
            ) : null}
          </View>
        ) : null}
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  regIconWell: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  regTrailingCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  regFooter: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  actionRow: {
    ...flexRow,
    gap: spacing.sm,
  },
});
