import React, { useMemo } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppIcon, AppText as Text } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import type { ReceiptPrintPayload } from '@/types/printing';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { money, numberText } from '@/utils/format';

type Props = {
  visible: boolean;
  receipt: ReceiptPrintPayload | null;
  onClose: () => void;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildWebReceiptHtml(receipt: ReceiptPrintPayload): string {
  const rows = receipt.items
    .map((item) => {
      const opts = (item.options ?? [])
        .map((g) => `<div class="opt">${escapeHtml(g.group_title)}: ${escapeHtml(g.options.map((o) => o.name).join('، '))}</div>`)
        .join('');
      const note = item.notes ? `<div class="note">${escapeHtml(item.notes)}</div>` : '';
      return `
        <tr>
          <td>
            <div class="name">${escapeHtml(item.name)}</div>
            ${opts}
            ${note}
          </td>
          <td class="num">${item.quantity}</td>
          <td class="num">${money(item.line_total)}</td>
        </tr>
      `;
    })
    .join('');

  return `<!doctype html>
<html dir="rtl" lang="ar">
<head>
<meta charset="utf-8" />
<title>Receipt ${escapeHtml(receipt.server_invoice_number ?? '')}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  body { font-family: 'Tajawal', system-ui, -apple-system, sans-serif; width: 72mm; margin: 0 auto; color: black; font-size: 12px; line-height: 1.45; }
  .center { text-align: center; }
  .title { font-size: 15px; font-weight: 800; margin-bottom: 2px; }
  .muted { color: dimgray; font-size: 11px; }
  .seq { font-size: 18px; font-weight: 800; margin: 6px 0; padding: 4px; border: 1px dashed gray; text-align: center; }
  .hr { border-top: 1px dashed gray; margin: 8px 0; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: start; font-size: 11px; color: dimgray; border-bottom: 1px solid lightgray; padding-bottom: 4px; }
  td { padding: 4px 0; vertical-align: top; border-bottom: 1px dotted lightgray; }
  .num { text-align: end; white-space: nowrap; }
  .opt, .note { font-size: 10px; color: dimgray; }
  .row { display: flex; justify-content: space-between; margin: 2px 0; }
  .total { font-size: 15px; font-weight: 800; margin-top: 4px; }
</style>
</head>
<body>
  <div class="center">
    ${receipt.branch_name ? `<div class="title">${escapeHtml(receipt.branch_name)}</div>` : ''}
    ${receipt.document_title ? `<div class="muted">${escapeHtml(receipt.document_title)}</div>` : ''}
    <div class="muted">${escapeHtml(receipt.date)}</div>
    ${receipt.server_invoice_number ? `<div class="muted">فاتورة: ${escapeHtml(receipt.server_invoice_number)}</div>` : ''}
    ${receipt.print_sequence != null ? `<div class="seq">#${escapeHtml(String(receipt.print_sequence))}</div>` : ''}
  </div>
  <div class="hr"></div>
  <table>
    <thead><tr><th>الصنف</th><th class="num">الكمية</th><th class="num">الإجمالي</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="hr"></div>
  <div class="row"><span>المجموع الفرعي</span><span>${money(receipt.subtotal)}</span></div>
  ${receipt.discount > 0 ? `<div class="row"><span>الخصم</span><span dir="ltr">-${money(receipt.discount)}</span></div>` : ''}
  ${receipt.tax > 0 ? `<div class="row"><span>الضريبة</span><span>${money(receipt.tax)}</span></div>` : ''}
  ${(receipt.delivery_fee ?? 0) > 0 ? `<div class="row"><span>التوصيل</span><span>${money(receipt.delivery_fee ?? 0)}</span></div>` : ''}
  <div class="row total"><span>الإجمالي</span><span>${money(receipt.total)}</span></div>
  <div class="row"><span>المدفوع (${escapeHtml(receipt.payment_type)})</span><span>${money(receipt.paid)}</span></div>
  ${(receipt.change ?? 0) > 0 ? `<div class="row"><span>الباقي للعميل</span><span>${money(receipt.change ?? 0)}</span></div>` : ''}
  ${(receipt.balance ?? 0) > 0 ? `<div class="row"><span>المتبقي آجل</span><span>${money(receipt.balance ?? 0)}</span></div>` : ''}
  <div class="hr"></div>
  <div class="center muted">شكراً لزيارتكم</div>
</body>
</html>`;
}

export function PosReceiptPreviewSheet({ visible, receipt, onClose }: Props) {
  const c = useColors();
  const s = usePosSheetStyles();

  const localStyles = useMemo(
    () =>
      StyleSheet.create({
        paper: {
          padding: spacing.lg,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          gap: spacing.xs,
        },
        centerText: { textAlign: 'center', fontFamily: fonts.bold, color: c.text, fontSize: typography.body },
        mutedCenter: { textAlign: 'center', fontFamily: fonts.regular, color: c.textMuted, fontSize: typography.caption },
        seqBox: {
          alignSelf: 'center',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: c.border,
          marginVertical: spacing.xs,
        },
        seqText: { fontSize: typography.sectionTitle, fontFamily: fonts.extraBold, color: c.primary },
        divider: {
          borderTopWidth: 1,
          borderStyle: 'dashed',
          borderColor: c.border,
          marginVertical: spacing.xs + 2,
        },
        row: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
        itemLeft: { flex: 1, minWidth: 0 },
        itemName: { ...textStart, fontSize: typography.small, fontFamily: fonts.bold, color: c.text },
        itemMeta: { ...textStart, fontSize: typography.tiny, fontFamily: fonts.regular, color: c.textCaption },
        itemVal: { fontSize: typography.small, fontFamily: fonts.bold, color: c.text },
        totalText: { fontSize: typography.sectionTitle, fontFamily: fonts.extraBold, color: c.primary },
        footerRow: { ...flexRow, gap: spacing.sm },
      }),
    [c],
  );

  if (!receipt) return null;

  const handleWebPrint = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const html = buildWebReceiptHtml(receipt);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const win = iframe.contentWindow;
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      setTimeout(() => {
        win.focus();
        win.print();
        setTimeout(() => iframe.remove(), 1000);
      }, 150);
    }
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      size="form"
      footer={
        <View style={localStyles.footerRow}>
          <View style={{ flex: 1 }}>
            <AppButton title="إغلاق" variant="secondary" onPress={onClose} fullWidth />
          </View>
          {Platform.OS === 'web' ? (
            <View style={{ flex: 2 }}>
              <AppButton title="طباعة الإيصال" leftIcon="print" onPress={handleWebPrint} fullWidth />
            </View>
          ) : null}
        </View>
      }
    >
      <View style={s.root}>
        <PosSheetHeader
          title="معاينة الإيصال"
          subtitle={receipt.server_invoice_number ? `فاتورة ${receipt.server_invoice_number}` : undefined}
        />

        <ScrollView style={{ maxHeight: 440 }}>
          <View style={localStyles.paper}>
            <View style={{ alignItems: 'center', gap: 2, marginBottom: 4 }}>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: radius.pill,
                  backgroundColor: c.softPrimary,
                  borderWidth: 1,
                  borderColor: c.softPrimaryBorder,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 2,
                }}
              >
                <AppIcon name="receipt" size={18} color={c.accent} weight="duotone" />
              </View>
              {receipt.branch_name ? <Text style={localStyles.centerText}>{receipt.branch_name}</Text> : null}
              <Text style={localStyles.mutedCenter}>{receipt.date}</Text>
              {receipt.server_invoice_number ? (
                <Text style={localStyles.mutedCenter}>فاتورة: {receipt.server_invoice_number}</Text>
              ) : null}
            </View>
            {receipt.print_sequence != null ? (
              <View style={localStyles.seqBox}>
                <Text style={localStyles.seqText}>#{String(receipt.print_sequence)}</Text>
              </View>
            ) : null}
            {receipt.table_name ? <Text style={localStyles.mutedCenter}>الطاولة: {receipt.table_name}</Text> : null}
            {receipt.customer_name ? <Text style={localStyles.mutedCenter}>العميل: {receipt.customer_name}</Text> : null}

            <View style={localStyles.divider} />

            {receipt.items.map((item, idx) => (
              <View key={idx} style={{ gap: 2, marginBottom: 4 }}>
                <View style={localStyles.row}>
                  <View style={localStyles.itemLeft}>
                    <Text style={localStyles.itemName}>
                      {numberText(item.quantity)} × {item.name}
                    </Text>
                    {item.options?.map((g, gi) => (
                      <Text key={gi} style={localStyles.itemMeta}>
                        {g.group_title}: {g.options.map((o) => o.name).join('، ')}
                      </Text>
                    ))}
                    {item.notes ? <Text style={localStyles.itemMeta}>ملاحظة: {item.notes}</Text> : null}
                  </View>
                  <FinancialValue amount={item.line_total} currency="ج.م" level="inline" />
                </View>
              </View>
            ))}

            <View style={localStyles.divider} />

            <View style={localStyles.row}>
              <Text style={localStyles.itemMeta}>المجموع الفرعي</Text>
              <FinancialValue amount={receipt.subtotal} currency="ج.م" level="inline" />
            </View>
            {receipt.discount > 0 ? (
              <View style={localStyles.row}>
                <Text style={[localStyles.itemMeta, { color: c.danger }]}>الخصم</Text>
                <FinancialValue amount={-Math.abs(receipt.discount)} currency="ج.م" level="inline" tone="negative" />
              </View>
            ) : null}
            {receipt.tax > 0 ? (
              <View style={localStyles.row}>
                <Text style={localStyles.itemMeta}>الضريبة</Text>
                <FinancialValue amount={receipt.tax} currency="ج.م" level="inline" />
              </View>
            ) : null}
            {(receipt.delivery_fee ?? 0) > 0 ? (
              <View style={localStyles.row}>
                <Text style={localStyles.itemMeta}>رسوم التوصيل</Text>
                <FinancialValue amount={receipt.delivery_fee ?? 0} currency="ج.م" level="inline" />
              </View>
            ) : null}

            <View style={localStyles.divider} />

            <View
              style={[
                localStyles.row,
                {
                  paddingVertical: spacing.xs + 2,
                  paddingHorizontal: spacing.sm,
                  borderRadius: radius.md,
                  backgroundColor: c.surfaceMuted,
                },
              ]}
            >
              <Text style={localStyles.totalText}>الإجمالي</Text>
              <FinancialValue amount={receipt.total} currency="ج.م" level="large" />
            </View>
            <View style={localStyles.row}>
              <Text style={localStyles.itemMeta}>المدفوع ({receipt.payment_type})</Text>
              <FinancialValue amount={receipt.paid} currency="ج.م" level="inline" />
            </View>
            {(receipt.change ?? 0) > 0 ? (
              <View style={localStyles.row}>
                <Text style={[localStyles.itemMeta, { color: c.success, fontFamily: fonts.bold }]}>الباقي للعميل</Text>
                <FinancialValue amount={receipt.change ?? 0} currency="ج.م" level="inline" tone="positive" />
              </View>
            ) : null}
            {(receipt.balance ?? 0) > 0 ? (
              <View style={localStyles.row}>
                <Text style={[localStyles.itemMeta, { color: c.warning, fontFamily: fonts.bold }]}>المتبقي آجل</Text>
                <FinancialValue amount={receipt.balance ?? 0} currency="ج.م" level="inline" />
              </View>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </AppBottomSheet>
  );
}
