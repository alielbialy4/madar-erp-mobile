import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { diningAPI } from '@/api/dining';
import { AppBottomSheet } from '@/components/layout';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import type { DiningHall, DiningTable } from '@/types/api';

type TableLike = DiningTable & {
  shape?: string | null;
  dining_hall_id?: string | null;
};

type Props = {
  visible: boolean;
  hallId: string | null;
  halls: DiningHall[];
  editingTable: TableLike | null;
  onClose: () => void;
  onSaved: () => void;
};

const SHAPE_OPTIONS = [
  { label: 'مربعة', value: 'square' },
  { label: 'دائرية', value: 'round' },
  { label: 'مستطيلة', value: 'rectangle' },
];

export function DiningTableFormSheet({
  visible,
  hallId,
  halls,
  editingTable,
  onClose,
  onSaved,
}: Props) {
  const c = useColors();
  const toast = useToast();
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [capacity, setCapacity] = useState('4');
  const [shape, setShape] = useState<'square' | 'round' | 'rectangle'>('square');
  const [selectedHallId, setSelectedHallId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (editingTable) {
      setName(String(editingTable.name ?? ''));
      setNumber(editingTable.number != null ? String(editingTable.number) : '');
      setCapacity(editingTable.capacity != null ? String(editingTable.capacity) : '4');
      const rawShape = String(editingTable.shape ?? 'square');
      setShape(
        rawShape === 'round' || rawShape === 'rectangle' ? rawShape : 'square',
      );
      setSelectedHallId(String(editingTable.dining_hall_id ?? hallId ?? ''));
    } else {
      setName('');
      setNumber('');
      setCapacity('4');
      setShape('square');
      setSelectedHallId(hallId ?? halls[0]?.id ?? '');
    }
  }, [visible, editingTable, hallId, halls]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        root: { gap: spacing.md, paddingBottom: spacing.md },
        title: { ...textStart, fontSize: typography.sectionTitle, fontFamily: fonts.extraBold, color: c.text },
        row: { ...flexRow, gap: spacing.sm },
        errText: { ...textStart, fontSize: typography.small, color: c.danger, fontFamily: fonts.medium },
      }),
    [c],
  );

  const handleSave = async () => {
    if (!name.trim()) {
      setError('اسم الطاولة مطلوب');
      return;
    }
    const targetHall = selectedHallId || hallId;
    if (!editingTable && !targetHall) {
      setError('اختر القاعة أولاً');
      return;
    }
    setBusy(true);
    setError(null);
    const capNum = Math.max(1, parseInt(capacity, 10) || 4);
    try {
      if (editingTable) {
        await diningAPI.updateTable(editingTable.id, {
          name: name.trim(),
          number: number.trim() || null,
          capacity: capNum,
          shape,
          ...(targetHall ? { dining_hall_id: targetHall } : {}),
        });
        toast.success('تم تحديث الطاولة');
      } else {
        await diningAPI.createTable(targetHall!, {
          name: name.trim(),
          number: number.trim() || null,
          capacity: capNum,
          shape,
        });
        toast.success('تم إضافة الطاولة');
      }
      void hapticSuccess();
      onSaved();
      onClose();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const handleChangeStatus = async (nextStatus: 'available' | 'reserved' | 'closed') => {
    if (!editingTable || editingTable.status === nextStatus) return;
    setBusy(true);
    try {
      await diningAPI.updateTableStatus(editingTable.id, nextStatus);
      toast.success('تم تحديث حالة الطاولة');
      void hapticSuccess();
      onSaved();
      onClose();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTable) return;
    setBusy(true);
    try {
      await diningAPI.deleteTable(editingTable.id);
      toast.success('تم حذف الطاولة');
      void hapticSuccess();
      setDeleteConfirm(false);
      onSaved();
      onClose();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const isOccupied = editingTable?.status === 'occupied';

  return (
    <>
      <AppBottomSheet
        visible={visible}
        onClose={onClose}
        title={editingTable ? `تعديل طاولة: ${editingTable.name}` : 'طاولة جديدة'}
        size="form"
        footer={
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <AppButton title="إلغاء" variant="secondary" onPress={onClose} disabled={busy} fullWidth />
            </View>
            <View style={{ flex: 2 }}>
              <AppButton title={editingTable ? 'حفظ التغييرات' : 'إضافة الطاولة'} onPress={() => void handleSave()} loading={busy} fullWidth />
            </View>
          </View>
        }
      >
        <View style={styles.root}>
          {error ? <Text style={styles.errText}>{error}</Text> : null}

          {halls.length > 0 ? (
            <AppSelect
              label="القاعة"
              value={selectedHallId || null}
              onChange={(v) => setSelectedHallId(v ?? '')}
              options={halls.map((h) => ({ label: h.name, value: String(h.id) }))}
            />
          ) : null}

          <AppInput label="اسم الطاولة *" value={name} onChangeText={setName} placeholder="مثال: طاولة 5" />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <AppInput label="رقم الطاولة" value={number} onChangeText={setNumber} placeholder="T5" />
            </View>
            <View style={{ flex: 1 }}>
              <AppInput label="السعة (أشخاص)" value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
            </View>
          </View>

          <AppSelect
            label="الشكل"
            value={shape}
            onChange={(v) => setShape((v as 'square' | 'round' | 'rectangle') || 'square')}
            options={SHAPE_OPTIONS}
          />

          {editingTable ? (
            <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
              {!isOccupied ? (
                <AppSelect
                  label="تغيير حالة الطاولة"
                  value={editingTable.status}
                  onChange={(v) => {
                    if (v === 'available' || v === 'reserved' || v === 'closed') {
                      void handleChangeStatus(v);
                    }
                  }}
                  options={[
                    { label: 'متاحة', value: 'available' },
                    { label: 'محجوزة', value: 'reserved' },
                    { label: 'مغلقة', value: 'closed' },
                  ]}
                />
              ) : null}
              <View
                style={{
                  padding: spacing.sm,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: c.softDangerBorder,
                  backgroundColor: c.softDanger,
                }}
              >
                <AppButton
                  title="حذف الطاولة نهائياً"
                  variant="dangerGhost"
                  size="sm"
                  onPress={() => setDeleteConfirm(true)}
                  disabled={busy}
                  fullWidth
                />
              </View>
            </View>
          ) : null}
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف الطاولة"
        message={`هل تريد حذف «${editingTable?.name ?? ''}» نهائياً؟`}
        confirmLabel="حذف"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </>
  );
}
