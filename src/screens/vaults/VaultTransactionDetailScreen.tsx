import React from 'react';
import { vaultsAPI } from '@/api/vaults';
import { QuickActionBar } from '@/components/madar';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { dateText, money } from '@/utils/format';
import { formatShiftLabel } from '@/utils/shiftLabel';
import { statusTone } from '@/utils/statusTone';
import { formatVaultNote, formatVaultReference, vaultTypeLabel } from '@/utils/vaultLabels';

type VaultTransaction = Record<string, unknown> & {
  id?: string | number;
  type?: string | null;
  direction?: string | null;
  amount?: string | number | null;
  description?: string | null;
  note?: string | null;
  notes?: string | null;
  reference?: unknown;
  reference_no?: string | null;
  reference_type?: string | null;
  reference_id?: string | number | null;
  transaction_date?: string | null;
  created_at?: string | null;
  vault_name?: string | null;
  financial_account_id?: string | null;
  financial_account_name?: string | null;
  financial_account?: { name?: string | null } | null;
  financialAccount?: { name?: string | null } | null;
  branch_name?: string | null;
  shift_id?: string | null;
  shift_no?: number | null;
  shift_display?: string | null;
  vault?: { name?: string | null } | null;
  user?: { name?: string | null } | null;
};

function resolveSourceTarget(item: VaultTransaction): { screen: string; params?: Record<string, unknown> } | null {
  const refId = item.reference_id != null && String(item.reference_id).trim() !== '' ? String(item.reference_id) : '';
  if (!refId) return null;
  const txType = String(item.type ?? '');
  if (txType === 'sale' || txType === 'sale_payment') {
    return { screen: 'SaleDetail', params: { id: Number(refId) || refId } };
  }
  if (txType === 'purchase' || txType === 'purchase_payment') {
    return { screen: 'PurchaseDetail', params: { id: Number(refId) || refId } };
  }
  if (txType === 'expense' || txType === 'expense_payment') {
    const numId = Number(refId);
    return Number.isFinite(numId) && numId > 0 ? { screen: 'ExpenseDetail', params: { id: numId } } : null;
  }
  if (txType === 'refund' || txType === 'refund_payment') {
    return { screen: 'Refunds' };
  }
  return null;
}

export function VaultTransactionDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = String(route.params?.id ?? '');
  return (
    <DetailScreen<VaultTransaction>
      title="تفاصيل حركة الخزنة"
      onBack={navigation.goBack}
      loader={() => vaultsAPI.transactionById(id)}
      badge={(item) => ({ label: vaultTypeLabel(item.type), tone: statusTone(item.type) })}
      heroTitle={(item) => {
        const compactId = String(item.id ?? id).trim().slice(0, 8).toUpperCase();
        return `${vaultTypeLabel(item.type)} \u2066#${compactId}\u2069`;
      }}
      heroSubtitle={(item) =>
        [
          item.vault?.name ?? item.vault_name,
          item.branch_name,
          dateText(item.transaction_date ?? item.created_at),
        ]
          .filter(Boolean)
          .join('\u200F · \u200F')
      }
      heroAmount={(item) => money(Number(item.amount ?? 0))}
      actions={(item) => {
        const target = resolveSourceTarget(item);
        if (!target) return null;
        return (
          <QuickActionBar
            actions={[
              {
                id: 'source',
                label: 'فتح المستند الأصلي',
                icon: 'receipt',
                tone: 'accent',
                onPress: () => navigation.navigate(target.screen, target.params),
              },
            ]}
          />
        );
      }}
      fields={[
        { label: 'نوع الحركة', value: (item) => vaultTypeLabel(item.type) },
        {
          label: 'الاتجاه',
          value: (item) => (item.direction === 'out' ? 'صادر' : item.direction === 'in' ? 'وارد' : '—'),
        },
        {
          label: 'الخزنة / الحساب',
          value: (item) =>
            item.financial_account?.name ??
            item.financialAccount?.name ??
            item.financial_account_name ??
            item.vault?.name ??
            item.vault_name ??
            '—',
        },
        { label: 'الفرع', value: (item) => item.branch_name ?? '—' },
        {
          label: 'الوردية',
          value: (item) =>
            item.shift_no != null || item.shift_id
              ? formatShiftLabel(
                  item.shift_no != null ? { shift_no: item.shift_no } : null,
                  item.shift_id ?? undefined,
                  item.branch_name ?? undefined,
                )
              : item.shift_display || '—',
        },
        { label: 'المرجع المرتبط', value: (item) => formatVaultReference(item) },
        { label: 'الوصف', value: (item) => formatVaultNote(item.description ?? item.note, item.type) ?? '—' },
        { label: 'التاريخ والوقت', value: (item) => dateText(item.transaction_date ?? item.created_at) },
        { label: 'المستخدم', value: (item) => item.user?.name ?? '—' },
        { label: 'ملاحظات', value: (item) => formatVaultNote(item.notes ?? item.note, item.type) ?? '—' },
      ]}
    />
  );
}
