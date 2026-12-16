import React from 'react';
import { refundsAPI } from '@/api/refunds';
import { ListScreenTemplate } from '@/components/layout';
import { statusTone } from '@/utils/statusTone';
import { dateText, money } from '@/utils/format';

/**
 * Web `/sales/returns` list. Create flow (`/sales/returns/create`) is sale-driven on mobile:
 * open a completed sale → Partial/Full refund (same as web saleId deep-link).
 */
export function RefundsScreen({ navigation }: { navigation?: any }) {
  return (
    <ListScreenTemplate<Record<string, unknown>>
      title="المرتجعات"
      subtitle="لإنشاء مرتجع جزئي أو كامل: افتح تفاصيل البيع من قائمة المبيعات."
      moduleIcon="refunds"
      invalidateDomains={['sales']}
      loader={refundsAPI.getAll}
      itemTitle={(item) => `مرتجع ${item.refund_number ?? item.sale_invoice_number ?? item.invoice_number ?? item.id}`}
      itemSubtitle={(item) =>
        [
          item.sale_invoice_number ? `فاتورة ${item.sale_invoice_number}` : null,
          dateText(String(item.completed_at ?? item.created_at ?? '')),
        ]
          .filter(Boolean)
          .join(' · ')
      }
      itemMeta={(item) => String(item.reason ?? 'بدون سبب')}
      itemMetric={(item) => money(item.total ?? item.amount ?? 0)}
      itemBadge={(item) => ({ label: String(item.status ?? 'مسجل'), tone: statusTone(item.status) })}
      emptyTitle="لا توجد مرتجعات"
      emptyCtaLabel={navigation ? 'فتح المبيعات' : undefined}
      onEmptyCta={
        navigation
          ? () => {
              // Prefer Sales tab if present in root; otherwise stay on More with message path.
              const parent = navigation.getParent?.();
              if (parent?.navigate) {
                parent.navigate('SalesTab');
                return;
              }
              navigation.navigate('SalesByProduct');
            }
          : undefined
      }
    />
  );
}
