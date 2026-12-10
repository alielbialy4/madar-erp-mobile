import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { AppButton, AppInput, AppListItem } from '@/components/ui';
import { SwitchRow } from '@/components/forms/FormSection';
import { MadarSection, MadarSurface } from '@/components/madar';
import { AppText as Text } from '@/components/ui/AppText';
import { ConfirmDialog, AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { reportsAPI } from '@/api/reports';
import { REPORT_DEFINITIONS } from '@/reports/reportDefinitions';
import type { ReportId } from '@/reports/types';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, numberText } from '@/utils/format';
import { textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';

type SavedReportRow = {
  id?: string | number;
  _id?: string | number;
  name?: string | null;
  type?: string | null;
  branch_name?: string | null;
  branch_id?: string | null;
  is_shared?: boolean | null;
  filters?: Record<string, string | number | boolean | undefined> | null;
  created_at?: string | null;
};

function normalizeType(value?: string | null): string {
  return String(value ?? '').trim().toLowerCase().replace(/_/g, '-');
}

function resolveReportId(row: SavedReportRow): ReportId | null {
  const type = normalizeType(row.type);
  if (!type) return null;
  const byId = REPORT_DEFINITIONS.find((definition) => definition.id === type);
  if (byId) return byId.id;
  const byMethod = REPORT_DEFINITIONS.find((definition) => normalizeType(definition.apiMethod) === type);
  if (byMethod) return byMethod.id;
  const byRoute = REPORT_DEFINITIONS.find(
    (definition) => normalizeType(definition.webRoute.split('/').pop()) === type,
  );
  return byRoute?.id ?? null;
}

function localizedReportTypeLabel(row: SavedReportRow): string {
  const resolved = resolveReportId(row);
  if (resolved) {
    const def = REPORT_DEFINITIONS.find((d) => d.id === resolved);
    if (def) return def.title;
  }
  const FALLBACK_TYPES_AR: Record<string, string> = {
    sales: 'تقرير المبيعات',
    purchases: 'تقرير المشتريات',
    products: 'تقرير المنتجات',
    customers: 'تقرير العملاء',
    suppliers: 'تقرير الموردين',
    employees: 'تقرير الموظفين',
    payments: 'تقرير المدفوعات',
    'profit-loss': 'الأرباح والخسائر',
    inventory: 'تقرير المخزون',
    comprehensive: 'التقرير الشامل',
  };
  const key = normalizeType(row.type);
  return FALLBACK_TYPES_AR[key] ?? (row.type ? String(row.type) : 'تقرير');
}

export function SavedReportsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const branches = useBranchStore((s) => s.branches);
  const [rows, setRows] = useState<SavedReportRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<SavedReportRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editShared, setEditShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(
    async (nextPage = page) => {
      setLoading(true);
      setError(null);
      try {
        const response = await reportsAPI.savedList({ page: nextPage, per_page: 20 });
        const data = extractData<Record<string, unknown>>(response) ?? {};
        const list = Array.isArray(data.data)
          ? data.data
          : Array.isArray(response.data)
            ? response.data
            : [];
        setRows(list as SavedReportRow[]);
        setPage(Number(data.current_page ?? nextPage) || nextPage);
        setTotalPages(Number(data.last_page ?? 1) || 1);
        setTotal(Number(data.total ?? list.length) || 0);
      } catch (err) {
        setError(normalizeApiError(err).message);
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [page],
  );

  useEffect(() => {
    void load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const deleteSaved = async () => {
    if (!deletingId) return;
    setBusy(true);
    setMessage(null);
    try {
      await reportsAPI.savedDelete(deletingId);
      setRows((prev) => prev.filter((row) => String(row.id ?? row._id) !== deletingId));
      setMessage('تم حذف التقرير المحفوظ.');
      toast.success('تم حذف التقرير المحفوظ');
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setDeletingId(null);
    }
  };

  const updateSaved = async () => {
    if (!editingRow) return;
    const id = String(editingRow.id ?? editingRow._id ?? '');
    if (!id || !editName.trim()) {
      toast.error('أدخل اسم التقرير');
      return;
    }
    setBusy(true);
    try {
      await reportsAPI.savedUpdate(id, {
        name: editName.trim(),
        is_shared: editShared,
      });
      toast.success('تم تحديث التقرير المحفوظ');
      setEditingRow(null);
      await load(page);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const summary = useMemo(
    () => `إجمالي: ${numberText(total)} • صفحة ${numberText(page)} / ${numberText(totalPages)}`,
    [page, total, totalPages],
  );

  return (
    <AppScreen
      title="التقارير المحفوظة"
      subtitle="قائمة وتشغيل وتعديل وحذف التقارير المحفوظة"
      onBack={navigation.goBack}
      refreshing={loading}
      onRefresh={() => void load(1)}
    >
      {loading && rows.length === 0 ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={() => void load(page)} /> : null}
      {message ? <Text style={{ ...textStart, color: c.info, fontWeight: '700' }}>{message}</Text> : null}
      {!loading && !error && rows.length === 0 ? <AppEmptyState title="لا توجد تقارير محفوظة" /> : null}
      {rows.length > 0 ? (
        <MadarSection title="المحفوظة">
          <MadarSurface>
            <Text style={{ ...textStart, color: c.textMuted, marginBottom: spacing.sm }}>{summary}</Text>
            <View style={{ gap: spacing.md }}>
              {rows.map((row) => {
                const id = String(row.id ?? row._id ?? '');
                const reportId = resolveReportId(row);
                const resolvedBranchName =
                  row.branch_name ||
                  (row.branch_id
                    ? branches.find((b) => String(b.id) === String(row.branch_id))?.name ?? 'فرع محدد'
                    : 'كل الفروع');
                return (
                  <View key={id} style={{ gap: spacing.sm }}>
                    <AppListItem
                      title={String(row.name ?? 'تقرير محفوظ')}
                      subtitle={`${localizedReportTypeLabel(row)} • ${resolvedBranchName}${row.is_shared ? ' • مشترك' : ''} • ${dateText(row.created_at ?? undefined)}`}
                    />
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <AppButton
                        title="تشغيل"
                        size="sm"
                        variant="secondary"
                        disabled={!reportId}
                        onPress={() => {
                          if (!reportId) {
                            setMessage(
                              'نوع هذا التقرير المحفوظ غير معروف لتطبيق الجوال. افتحه من الويب أو أعد حفظه بنوع تقرير مدعوم.',
                            );
                            return;
                          }
                          navigation.navigate('ReportViewer', {
                            reportId,
                            initialFilters: row.filters ?? undefined,
                          });
                        }}
                      />
                      <AppButton
                        title="تعديل"
                        size="sm"
                        variant="outline"
                        disabled={!id}
                        onPress={() => {
                          setEditingRow(row);
                          setEditName(String(row.name ?? ''));
                          setEditShared(Boolean(row.is_shared));
                        }}
                      />
                      <AppButton
                        title="حذف"
                        size="sm"
                        variant="danger"
                        onPress={() => setDeletingId(id)}
                        disabled={!id}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </MadarSurface>
        </MadarSection>
      ) : null}
      {rows.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          <AppButton
            title="السابق"
            variant="outline"
            disabled={page <= 1 || loading}
            onPress={() => void load(page - 1)}
          />
          <AppButton
            title="التالي"
            variant="outline"
            disabled={page >= totalPages || loading}
            onPress={() => void load(page + 1)}
          />
        </View>
      ) : null}

      <AppBottomSheet
        visible={Boolean(editingRow)}
        onClose={() => setEditingRow(null)}
        title="تعديل التقرير المحفوظ"
        size="form"
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <AppInput label="اسم التقرير *" value={editName} onChangeText={setEditName} />
          <SwitchRow
            label="مشاركة التقرير مع الفريق"
            value={editShared}
            onValueChange={setEditShared}
          />
          <AppButton title="حفظ التعديلات" loading={busy} onPress={() => void updateSaved()} />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={deletingId !== null}
        title="حذف تقرير محفوظ"
        message="سيتم حذف التقرير المحفوظ من الخادم. هل تريد المتابعة؟"
        confirmLabel="حذف"
        onConfirm={() => void deleteSaved()}
        onCancel={() => setDeletingId(null)}
        loading={busy}
      />
    </AppScreen>
  );
}
