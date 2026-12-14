import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { customersAPI } from '@/api/customers';
import {
  tableReservationsAPI,
  type TableReservation,
  type TableReservationStatus,
} from '@/api/tableReservations';
import { AppBottomSheet } from '@/components/layout';
import { AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge, AppButton, AppDatePicker, AppDateRangePicker, AppIcon, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { extractArray, extractData } from '@/utils/data';
import { dateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import type { Customer, DiningHall, DiningTable } from '@/types/api';

type HallWithTables = DiningHall & { tables?: DiningTable[] };

type Props = {
  branchId: string;
  halls: HallWithTables[];
  canManage: boolean;
  onTablesChanged: () => void;
};

const STATUS_OPTS: { label: string; value: TableReservationStatus }[] = [
  { label: 'مؤكد', value: 'confirmed' },
  { label: 'معلق', value: 'pending' },
  { label: 'مكتمل', value: 'completed' },
  { label: 'ملغى', value: 'cancelled' },
];

const STATUS_BADGE: Record<string, { label: string; tone: 'info' | 'success' | 'warning' | 'danger' | 'neutral' }> = {
  pending: { label: 'معلق', tone: 'warning' },
  confirmed: { label: 'مؤكد', tone: 'success' },
  completed: { label: 'مكتمل', tone: 'neutral' },
  cancelled: { label: 'ملغى', tone: 'danger' },
};

import { todayLocalDateString } from '@/utils/dateLocal';

function todayYmd(): string {
  return todayLocalDateString();
}

function splitDateTime(iso?: string | null): { date: string; time: string } {
  if (!iso) return { date: todayYmd(), time: '19:00' };
  const s = String(iso).replace('T', ' ');
  const datePart = s.slice(0, 10);
  const timePart = s.length >= 16 ? s.slice(11, 16) : '19:00';
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : todayYmd(),
    time: /^\d{2}:\d{2}$/.test(timePart) ? timePart : '19:00',
  };
}

export function TableReservationsPanel({ branchId, halls, canManage, onTablesChanged }: Props) {
  const c = useColors();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reservations, setReservations] = useState<TableReservation[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [tableFilter, setTableFilter] = useState<string>('all');
  const [fromFilter, setFromFilter] = useState<string>('');
  const [toFilter, setToFilter] = useState<string>('');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TableReservation | null>(null);
  const [formTableId, setFormTableId] = useState('');
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formFromDate, setFormFromDate] = useState(todayYmd());
  const [formFromTime, setFormFromTime] = useState('19:00');
  const [formToDate, setFormToDate] = useState('');
  const [formToTime, setFormToTime] = useState('');
  const [formStatus, setFormStatus] = useState<TableReservationStatus>('confirmed');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<TableReservation | null>(null);

  const allTables = useMemo(() => {
    const out: { label: string; value: string }[] = [];
    for (const hall of halls) {
      for (const tbl of hall.tables ?? []) {
        out.push({
          value: String(tbl.id),
          label: `${hall.name} — ${tbl.name || tbl.number || tbl.id}`,
        });
      }
    }
    return out;
  }, [halls]);

  const loadReservations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await tableReservationsAPI.list(branchId, {
        status: statusFilter !== 'all' ? statusFilter : undefined,
        table_id: tableFilter !== 'all' ? tableFilter : undefined,
        from: fromFilter || undefined,
        to: toFilter || undefined,
        per_page: 50,
      });
      const data = extractData(res) as { reservations?: TableReservation[] } | null;
      setReservations(Array.isArray(data?.reservations) ? data.reservations : []);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [branchId, statusFilter, tableFilter, fromFilter, toFilter]);

  useEffect(() => {
    void loadReservations();
  }, [loadReservations]);

  useEffect(() => {
    if (!modalOpen || customers.length > 0) return;
    void customersAPI.getAll({ per_page: 200 }).then((res) => {
      setCustomers(extractArray<Customer>(res));
    }).catch(() => {});
  }, [modalOpen, customers.length]);

  const openCreate = () => {
    if (allTables.length === 0) {
      toast.error('أضف طاولة واحدة على الأقل قبل إنشاء الحجز');
      return;
    }
    setEditing(null);
    setFormError(null);
    setFormTableId(allTables[0]?.value ?? '');
    setFormCustomerId('');
    setFormFromDate(todayYmd());
    setFormFromTime('19:00');
    setFormToDate('');
    setFormToTime('');
    setFormStatus('confirmed');
    setFormNotes('');
    setModalOpen(true);
  };

  const openEdit = (row: TableReservation) => {
    const fromParts = splitDateTime(row.reserved_from);
    const toParts = row.reserved_to ? splitDateTime(row.reserved_to) : { date: '', time: '' };
    setEditing(row);
    setFormError(null);
    setFormTableId(row.dining_table_id);
    setFormCustomerId(row.customer_id != null ? String(row.customer_id) : '');
    setFormFromDate(fromParts.date);
    setFormFromTime(fromParts.time);
    setFormToDate(toParts.date);
    setFormToTime(toParts.time);
    setFormStatus(row.status);
    setFormNotes(row.notes ?? '');
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!editing && !formTableId) {
      setFormError('اختر الطاولة');
      return;
    }
    if (!formFromDate.trim()) {
      setFormError('تاريخ البداية مطلوب');
      return;
    }
    const timeNormalized = /^\d{2}:\d{2}$/.test(formFromTime.trim()) ? formFromTime.trim() : '19:00';
    const reservedFrom = `${formFromDate.trim()} ${timeNormalized}:00`;
    let reservedTo: string | null = null;
    if (formToDate.trim()) {
      const toTimeNormalized = /^\d{2}:\d{2}$/.test(formToTime.trim()) ? formToTime.trim() : '21:00';
      reservedTo = `${formToDate.trim()} ${toTimeNormalized}:00`;
    }

    setSaving(true);
    setFormError(null);
    try {
      const customerId = formCustomerId ? parseInt(formCustomerId, 10) : null;
      if (editing) {
        await tableReservationsAPI.update(editing.id, {
          customer_id: Number.isFinite(customerId) ? customerId : null,
          reserved_from: reservedFrom,
          reserved_to: reservedTo,
          status: formStatus,
          notes: formNotes.trim() || null,
        });
        toast.success('تم تحديث الحجز');
      } else {
        await tableReservationsAPI.create(branchId, {
          dining_table_id: formTableId,
          customer_id: Number.isFinite(customerId) ? customerId : null,
          reserved_from: reservedFrom,
          reserved_to: reservedTo,
          status: formStatus,
          notes: formNotes.trim() || null,
        });
        toast.success('تم إنشاء الحجز');
      }
      void hapticSuccess();
      setModalOpen(false);
      await loadReservations();
      onTablesChanged();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setFormError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setSaving(true);
    try {
      await tableReservationsAPI.cancel(cancelTarget.id);
      toast.success('تم إلغاء الحجز');
      void hapticSuccess();
      setCancelTarget(null);
      await loadReservations();
      onTablesChanged();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
      void hapticError();
    } finally {
      setSaving(false);
    }
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        toolbar: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
        filterGrid: { gap: spacing.sm, marginBottom: spacing.md },
        row: { ...flexRow, gap: spacing.sm },
        card: { gap: spacing.xs, marginBottom: spacing.sm },
        cardHeader: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
        title: { ...textStart, flex: 1, fontSize: typography.body, fontFamily: fonts.bold, color: c.text },
        meta: { ...textStart, fontSize: typography.small, color: c.textMuted },
        errText: { ...textStart, fontSize: typography.small, color: c.danger },
      }),
    [c],
  );

  return (
    <View>
      <View style={styles.toolbar}>
        <Text style={styles.title}>{`حجوزات الطاولات (${reservations.length})`}</Text>
        {canManage ? (
          <AppButton title="+ حجز جديد" variant="primary" size="sm" onPress={openCreate} />
        ) : null}
      </View>

      <MadarSurface style={styles.filterGrid}>
        <View style={[styles.row, { flexWrap: 'wrap', alignItems: 'flex-end' }]}>
          <View style={{ flex: 1, minWidth: 160 }}>
            <AppSelect
              label="الحالة"
              value={statusFilter}
              onChange={(v) => setStatusFilter(v ?? 'all')}
              options={[
                { label: 'كل الحالات', value: 'all' },
                ...STATUS_OPTS,
              ]}
            />
          </View>
          <View style={{ flex: 1, minWidth: 180 }}>
            <AppSelect
              label="الطاولة"
              value={tableFilter}
              onChange={(v) => setTableFilter(v ?? 'all')}
              options={[{ label: 'كل الطاولات', value: 'all' }, ...allTables]}
            />
          </View>
          <View style={{ flex: 1.4, minWidth: 240 }}>
            <AppDateRangePicker
              title="فترة الحجوزات"
              fromDate={fromFilter}
              toDate={toFilter}
              onChangeFrom={setFromFilter}
              onChangeTo={setToFilter}
              onApplyRange={(from, to) => {
                setFromFilter(from);
                setToFilter(to);
              }}
            />
          </View>
        </View>
        {(statusFilter !== 'all' || tableFilter !== 'all' || fromFilter || toFilter) ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <AppButton
              title="إعادة ضبط الفلاتر"
              variant="secondary"
              size="sm"
              onPress={() => {
                setStatusFilter('all');
                setTableFilter('all');
                setFromFilter('');
                setToFilter('');
              }}
            />
          </View>
        ) : null}
      </MadarSurface>

      {loading ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={loadReservations} /> : null}

      {!loading && !error && reservations.length === 0 ? (
        <AppEmptyState
          title="لا توجد حجوزات"
          message="أنشئ حجزاً لطاولة أو غيّر معايير التصفية."
        />
      ) : null}

      {!loading && !error && reservations.map((row) => {
        const badge = STATUS_BADGE[row.status] ?? { label: row.status, tone: 'neutral' as const };
        const canModify = canManage && row.status !== 'cancelled' && row.status !== 'completed';
        const matchedTableLabel = allTables.find((t) => t.value === String(row.dining_table_id))?.label;
        const rawTableName =
          row.dining_table?.name ||
          (row.dining_table?.number != null ? `طاولة ${row.dining_table.number}` : null);
        const shortResCode = /^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(String(row.id))
          ? String(row.id).slice(-6).toUpperCase()
          : String(row.id);
        const tblTitle =
          matchedTableLabel ||
          (row.dining_table?.dining_hall?.name && rawTableName
            ? `${row.dining_table.dining_hall.name} — ${rawTableName}`
            : rawTableName) ||
          (row.customer?.name ? `حجز — ${row.customer.name}` : `حجز طاولة (مؤرشفة) · \u2066\u200E#${shortResCode}\u2069`);

        return (
          <MadarSurface key={row.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm, flex: 1, minWidth: 0 }}>
                <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: c.primarySoftMuted, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon name="event" size={18} color={c.accent} weight="duotone" />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={styles.title} numberOfLines={1}>{tblTitle}</Text>
                  <Text style={styles.meta}>
                    من: {dateText(row.reserved_from)}{row.reserved_to ? ` · إلى: ${dateText(row.reserved_to)}` : ''}
                  </Text>
                </View>
              </View>
              <AppBadge label={badge.label} tone={badge.tone} dot />
            </View>
            {row.customer?.name ? (
              <Text style={styles.meta}>
                العميل: {row.customer.name}{row.customer.phone ? ` · \u2066${row.customer.phone}\u2069` : ''}
              </Text>
            ) : null}
            {row.notes ? <Text style={styles.meta}>ملاحظات: {row.notes}</Text> : null}
            {canModify ? (
              <View style={[styles.row, { justifyContent: 'flex-end', paddingTop: 4 }]}>
                <AppButton title="تعديل الحجز" variant="secondary" size="sm" onPress={() => openEdit(row)} />
                <AppButton title="إلغاء الحجز" variant="dangerGhost" size="sm" onPress={() => setCancelTarget(row)} />
              </View>
            ) : null}
          </MadarSurface>
        );
      })}

      <AppBottomSheet
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'تعديل حجز طاولة' : 'حجز طاولة جديد'}
        size="form"
        footer={
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <AppButton title="إلغاء" variant="secondary" onPress={() => setModalOpen(false)} fullWidth />
            </View>
            <View style={{ flex: 2 }}>
              <AppButton title="حفظ الحجز" onPress={() => void handleSave()} loading={saving} fullWidth />
            </View>
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          {formError ? <Text style={styles.errText}>{formError}</Text> : null}

          {!editing ? (
            <AppSelect
              label="الطاولة *"
              value={formTableId || null}
              onChange={(v) => setFormTableId(v ?? '')}
              options={allTables}
            />
          ) : null}

          <AppSelect
            label="العميل (اختياري)"
            value={formCustomerId || 'none'}
            onChange={(v) => setFormCustomerId(v === 'none' || !v ? '' : v)}
            options={[
              { label: 'بدون عميل محدد', value: 'none' },
              ...customers.map((cust) => ({
                label: `${cust.name}${cust.phone ? ` · ${cust.phone}` : ''}`,
                value: String(cust.id),
              })),
            ]}
          />

          <View style={styles.row}>
            <View style={{ flex: 2 }}>
              <AppDatePicker label="تاريخ البداية" value={formFromDate} onChange={setFormFromDate} required />
            </View>
            <View style={{ flex: 1 }}>
              <AppInput label="الوقت (HH:mm)" value={formFromTime} onChangeText={setFormFromTime} placeholder="19:00" />
            </View>
          </View>

          <View style={styles.row}>
            <View style={{ flex: 2 }}>
              <AppDatePicker label="تاريخ الانتهاء (اختياري)" value={formToDate} onChange={setFormToDate} />
            </View>
            <View style={{ flex: 1 }}>
              <AppInput label="الوقت" value={formToTime} onChangeText={setFormToTime} placeholder="21:00" />
            </View>
          </View>

          {editing ? (
            <AppSelect
              label="حالة الحجز"
              value={formStatus}
              onChange={(v) => setFormStatus((v as TableReservationStatus) || 'confirmed')}
              options={STATUS_OPTS}
            />
          ) : null}

          <AppInput label="ملاحظات" value={formNotes} onChangeText={setFormNotes} multiline />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={Boolean(cancelTarget)}
        title="إلغاء الحجز"
        message="هل تريد إلغاء هذا الحجز وتحرير الطاولة؟"
        confirmLabel="إلغاء الحجز"
        onConfirm={() => void handleCancel()}
        onCancel={() => setCancelTarget(null)}
        loading={saving}
      />
    </View>
  );
}
