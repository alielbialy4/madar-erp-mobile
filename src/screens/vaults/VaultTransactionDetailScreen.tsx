import React from 'react';
import { vaultsAPI } from '@/api/vaults';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { dateText, money } from '@/utils/format';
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
  vault?: { name?: string | null } | null;
  user?: { name?: string | null } | null;
};

export function VaultTransactionDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = String(route.params?.id ?? '');
  return (
    <DetailScreen<VaultTransaction>
      title="تفاصيل حركة الخزنة"
      onBack={navigation.goBack}
      loader={() => vaultsAPI.transactionById(id)}
      badge={(item) => ({ label: vaultTypeLabel(item.type), tone: statusTone(item.type) })}
      fields={[
        { label: 'النوع', value: (item) => vaultTypeLabel(item.type) },
        {
          label: 'الاتجاه',
          value: (item) => (item.direction === 'out' ? 'صادر' : item.direction === 'in' ? 'وارد' : undefined),
        },
        { label: 'المبلغ', value: (item) => money(item.amount ?? 0) },
        { label: 'الخزنة', value: (item) => item.vault?.name ?? item.vault_name },
        { label: 'المرجع', value: (item) => formatVaultReference(item) },
        { label: 'الوصف', value: (item) => formatVaultNote(item.description ?? item.note, item.type) },
        { label: 'التاريخ', value: (item) => dateText(item.transaction_date ?? item.created_at) },
        { label: 'المستخدم', value: (item) => item.user?.name },
        { label: 'ملاحظات', value: (item) => formatVaultNote(item.notes ?? item.note, item.type) },
      ]}
    />
  );
}
