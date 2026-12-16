import React from 'react';
import { useTranslation } from 'react-i18next';
import { vaultsAPI, type VaultTransaction } from '@/api/vaults';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { useLocaleStore } from '@/store/localeStore';
import { dateText, money } from '@/utils/format';
import {
  vaultTransactionAccountLabel,
  vaultTransactionBadgeTone,
  vaultTransactionNote,
  vaultTransactionReferenceLabel,
  vaultTransactionTimestamp,
  vaultTransactionTypeLabel,
} from './vaultTransactionFormat';

export function VaultTransactionDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const { t } = useTranslation();
  const isArabic = useLocaleStore((s) => s.language === 'ar');
  const id = String(route.params?.id ?? '');

  return (
    <DetailScreen<VaultTransaction>
      title={isArabic ? 'تفاصيل حركة الخزينة' : 'Treasury Transaction Detail'}
      onBack={navigation.goBack}
      invalidateDomains={['vaults']}
      loader={() => vaultsAPI.transactionById(id)}
      badge={(item) => ({
        label: vaultTransactionTypeLabel(item.type, t, isArabic),
        tone: vaultTransactionBadgeTone(item.type, item.direction),
      })}
      fields={[
        {
          label: isArabic ? 'النوع' : 'Type',
          value: (item) => vaultTransactionTypeLabel(item.type, t, isArabic),
        },
        {
          label: isArabic ? 'الاتجاه' : 'Direction',
          value: (item) => {
            if (item.direction === 'in') return isArabic ? 'وارد (+)' : 'Inflow (+)';
            if (item.direction === 'out') return isArabic ? 'صادر (-)' : 'Outflow (-)';
            return null;
          },
        },
        {
          label: isArabic ? 'المبلغ' : 'Amount',
          value: (item) => money(item.amount ?? 0),
        },
        {
          label: isArabic ? 'الحساب المالي / الخزنة' : 'Financial Account / Vault',
          value: (item) => vaultTransactionAccountLabel(item, isArabic),
        },
        {
          label: isArabic ? 'الفرع' : 'Branch',
          value: (item) => (typeof item.branch_name === 'string' ? item.branch_name : null),
        },
        {
          label: isArabic ? 'الرصيد قبل' : 'Balance Before',
          value: (item) => (item.balance_before != null ? money(item.balance_before) : null),
        },
        {
          label: isArabic ? 'الرصيد بعد' : 'Balance After',
          value: (item) => (item.balance_after != null ? money(item.balance_after) : null),
        },
        {
          label: isArabic ? 'المرجع' : 'Reference',
          value: (item) => vaultTransactionReferenceLabel(item, isArabic),
        },
        {
          label: isArabic ? 'الوصف / الملاحظات' : 'Note',
          value: (item) => vaultTransactionNote(item),
        },
        {
          label: isArabic ? 'التاريخ' : 'Date',
          value: (item) => dateText(vaultTransactionTimestamp(item)),
        },
        {
          label: isArabic ? 'المستخدم' : 'User',
          value: (item) =>
            (typeof item.creator_name === 'string' && item.creator_name) ||
            (typeof item.user?.name === 'string' ? item.user.name : null),
        },
      ]}
    />
  );
}
