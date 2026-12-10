import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { branchesManageAPI } from '@/api/branchesManage';
import { posRegistersAPI, type MobilePosRegister } from '@/api/posRegisters';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppInput, AppSwitch } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { AttentionBand, EntityRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { getOrCreateMobilePosDeviceId } from '@/services/storage/registerSessionContext';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import { spacing } from '@/constants/spacing';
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
  const canManage = can(['configure_pos_registers', 'manage_branches', 'access_admin_routes']);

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

  return (
    <ListScreenLayout
      title={route.params.name ? `أجهزة ${route.params.name}` : 'أجهزة الكاشير بالفرع'}
      subtitle="إدارة الأجهزة والربط بالأدراج والجلسات"
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'تعدد الأجهزة',
        title: branch?.name ?? route.params.name ?? 'أجهزة الكاشير',
        subtitle: multiRegisterActive ? 'وضع الأجهزة المتعددة مفعّل' : 'وضع الدرج المشترك القديم',
        compact: true,
        stats: [
          { label: 'الأجهزة', value: registers.length },
          { label: 'النشطة', value: activeCount, tone: 'success' },
          { label: 'جلسات مفتوحة', value: openSessionsCount, tone: openSessionsCount ? 'success' : 'default' },
        ],
        actions: canManage ? (
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
            {multiRegisterActive ? (
              <AppButton title="+ جهاز كاشير" onPress={() => setCreateOpen(true)} />
            ) : (
              <AppButton
                title="معالج الترقية"
                onPress={() => navigation.navigate('BranchMultiRegisterUpgrade', { id: branchId, name: branch?.name ?? route.params.name })}
              />
            )}
            <AppButton
              title="فحص الجاهزية"
              variant="secondary"
              onPress={() => navigation.navigate('MultiRegisterCutover', { id: branchId, name: branch?.name ?? route.params.name })}
            />
          </View>
        ) : undefined,
      }}
    >
      {loading && registers.length === 0 ? <AppLoadingState /> : null}
      {error && registers.length === 0 ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}>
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

        {registers.length === 0 && !loading && !error ? (
          <AppEmptyState
            title="لا توجد أجهزة كاشير"
            message={multiRegisterActive ? 'أضف أول جهاز كاشير مع درج نقدي خاص به.' : 'لا توجد أجهزة مسجلة لهذا الفرع.'}
            ctaLabel={multiRegisterActive && canManage ? '+ جهاز كاشير' : undefined}
            onCtaPress={multiRegisterActive && canManage ? () => setCreateOpen(true) : undefined}
          />
        ) : (
          <MadarSection title="الأجهزة المسجلة">
            <MadarSurface padded={false}>
              {registers.map((reg, index) => {
                const pairedHere = Boolean(deviceUuid && reg.paired_device_uuid === deviceUuid);
                const subtitleParts = [
                  `كود: ${reg.code}`,
                  reg.drawer?.name ? `الدرج: ${reg.drawer.name}` : 'بدون درج',
                  reg.drawer?.current_balance != null ? money(reg.drawer.current_balance) : null,
                ].filter(Boolean);
                const metaParts = [
                  pairedHere ? 'مقترن بهذا الجهاز' : reg.paired_device_uuid ? 'مقترن بجهاز آخر' : 'غير مقترن',
                  reg.current_session
                    ? `جلسة مفتوحة${reg.current_session.cashier?.name ? ` (${reg.current_session.cashier.name})` : ''}`
                    : 'بدون جلسة مفتوحة',
                ];
                return (
                  <EntityRow
                    key={reg.uuid}
                    primary={reg.name}
                    secondary={subtitleParts.join(' · ')}
                    meta={metaParts.join(' · ')}
                    badgeLabel={reg.is_active ? 'نشط' : 'معطل'}
                    badgeTone={reg.is_active ? 'success' : 'warning'}
                    showDivider={index < registers.length - 1}
                    onPress={canManage ? () => openEdit(reg) : undefined}
                  />
                );
              })}
            </MadarSurface>
          </MadarSection>
        )}
      </ScrollView>

      <AppBottomSheet visible={createOpen} onClose={() => setCreateOpen(false)} title="جهاز كاشير جديد" size="form">
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          <AppInput label="الكود *" value={code} onChangeText={setCode} placeholder="REG-01" />
          <AppInput label="اسم الجهاز *" value={name} onChangeText={setName} placeholder="كاشير الصالة" />
          <AppInput label="اسم الدرج المرتبط *" value={drawerName} onChangeText={setDrawerName} placeholder="درج كاشير 1" />
          <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: c.text, fontFamily: fonts.medium, fontSize: typography.small, ...textStart }}>
              نشط عند الإنشاء
            </Text>
            <AppSwitch value={createActive} onValueChange={setCreateActive} />
          </View>
          <AppButton title="إنشاء الجهاز" loading={saving} onPress={() => void handleCreate()} />
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.name ?? 'تعديل الجهاز'} size="form">
        {editing ? (
          <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
            <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: c.textMuted, fontSize: typography.small, ...textStart }}>الحالة</Text>
              <AppBadge label={editing.is_active ? 'نشط' : 'معطل'} tone={editing.is_active ? 'success' : 'warning'} />
            </View>
            <AppInput label="الكود *" value={editCode} onChangeText={setEditCode} />
            <AppInput label="اسم الجهاز *" value={editName} onChangeText={setEditName} />
            <AppInput label="تسمية الجهاز المقترن" value={editLabel} onChangeText={setEditLabel} placeholder="iPad / Cashier-1" />
            <AppButton title="حفظ التعديلات" loading={actionBusy} onPress={() => void handleUpdate()} />
            <View style={styles.actionRow}>
              <AppButton
                title={editing.is_active ? 'تعطيل الجهاز' : 'تفعيل الجهاز'}
                variant={editing.is_active ? 'danger' : 'secondary'}
                disabled={actionBusy}
                onPress={() => void toggleActive(editing)}
                style={{ flex: 1 }}
              />
              <AppButton
                title={editing.paired_device_uuid === deviceUuid ? 'فك الاقتران' : 'ربط بهذا الجهاز'}
                variant="outline"
                disabled={actionBusy}
                onPress={() => void togglePairDevice(editing)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  actionRow: {
    ...flexRow,
    gap: spacing.sm,
  },
});
