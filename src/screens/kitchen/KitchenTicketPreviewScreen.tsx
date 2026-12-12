import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { AppText as Text } from '@/components/ui/AppText';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { kitchenAPI } from '@/api/kitchen';
import { getKitchenRoutingRules, resolveKitchenProfilesForCart } from '@/services/offline/kitchenRouting';
import { resolveKitchenPrintGroups, type KitchenPrintGroup } from '@/services/printing/kitchenRoutingResolver';
import { getEnabledProfilesByRole, getPrinterProfile } from '@/services/printing/printerProfiles';
import { printEngine } from '@/services/printing/printEngine';
import { getPrintJobs } from '@/services/printing/printQueue';
import type { KitchenTicketPayload } from '@/types/printing';
import type { CartLine } from '@/store/posStore';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, numberText } from '@/utils/format';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';

type TicketPayload = {
  store?: { name?: string | null; kitchen_ticket_font_size?: number | null };
  order?: {
    id?: number;
    invoice_number?: string | null;
    print_sequence?: number | null;
    order_type?: string | null;
    created_at?: string | null;
    cashier_name?: string | null;
    kitchen_notes?: string | null;
    dining_table?: { name?: string | null; number?: string | null } | null;
    items?: {
      id?: number;
      quantity?: number;
      notes?: string | null;
      product?: { id?: number; name?: string | null; category_id?: number | null } | null;
      options?: { group_title?: string; options?: { name?: string | null }[] }[];
    }[];
  };
};

function toPrintPayload(ticket: TicketPayload, itemsOverride?: TicketPayload['order'] extends infer O ? O extends { items?: infer I } ? I : never : never): KitchenTicketPayload {
  const order = ticket.order ?? {};
  const tableName = order.dining_table?.name ?? order.dining_table?.number ?? null;
  const items = itemsOverride ?? order.items ?? [];
  return {
    order_label: String(order.invoice_number ?? order.id ?? 'Kitchen'),
    store_name: ticket.store?.name ?? undefined,
    print_sequence: order.print_sequence ?? null,
    invoice_number: order.invoice_number != null ? String(order.invoice_number) : null,
    cashier_name: order.cashier_name ?? null,
    date: order.created_at ? dateText(order.created_at) : null,
    order_type: order.order_type ?? null,
    table_name: tableName,
    kitchen_notes: order.kitchen_notes ?? null,
    system_ref: order.id != null ? String(order.id) : null,
    is_reprint: true,
    ticket_type: 'kitchen',
    items: items.map((item) => ({
      name: item.product?.name ?? 'صنف',
      quantity: Number(item.quantity ?? 1),
      notes: item.notes ?? undefined,
      modifiers: item.options?.flatMap((group) => group.options?.map((option) => option.name ?? '') ?? []) ?? [],
      options: item.options?.map((group) => ({
        group_title: group.group_title ?? '',
        options: (group.options ?? []).map((opt) => ({ name: opt.name ?? '' })),
      })),
    })),
  };
}

function ticketItemsToCart(order: NonNullable<TicketPayload['order']>): {
  cart: CartLine[];
  products: { id: number; name: string; category_id?: number | null }[];
} {
  const cart: CartLine[] = [];
  const products: { id: number; name: string; category_id?: number | null }[] = [];
  for (const [, item] of (order.items ?? []).entries()) {
    const productId = Number(item.product?.id ?? 0);
    if (!productId) continue;
    cart.push({
      product_id: productId,
      product_name: item.product?.name ?? 'صنف',
      quantity: Number(item.quantity ?? 1),
      unit_price: 0,
      discount: 0,
    });
    products.push({
      id: productId,
      name: item.product?.name ?? 'صنف',
      category_id: item.product?.category_id ?? null,
    });
  }
  return { cart, products };
}

async function resolveKitchenGroupsForTicket(
  branchId: string,
  ticket: TicketPayload,
): Promise<{ groups: KitchenPrintGroup[]; warnings: string[] }> {
  const order = ticket.order;
  if (!order) return { groups: [], warnings: [] };

  const { cart, products } = ticketItemsToCart(order);
  if (cart.length > 0) {
    const resolved = await resolveKitchenPrintGroups({ branchId, cart, products }).catch(() => ({
      groups: [] as KitchenPrintGroup[],
      warnings: [] as string[],
    }));
    if (resolved.groups.length > 0) {
      return resolved;
    }

    const rules = await getKitchenRoutingRules(branchId);
    const legacyGroups = resolveKitchenProfilesForCart(cart, products, rules);
    const groups: KitchenPrintGroup[] = [];
    for (const group of legacyGroups) {
      const profile = await getPrinterProfile(group.profileId);
      if (!profile?.enabled) continue;
      groups.push({
        profileId: profile.id,
        profile,
        ticketType: group.ticketType === 'bar' ? 'bar' : 'kitchen',
        lines: group.lines,
      });
    }
    if (groups.length > 0) {
      return { groups, warnings: resolved.warnings };
    }
  }

  const fallbackProfiles = await getEnabledProfilesByRole('kitchen');
  if (fallbackProfiles.length === 0) {
    return { groups: [], warnings: ['لا يوجد ملف طابعة مطبخ مفعّل.'] };
  }

  const profile = fallbackProfiles[0];
  const fallbackLines: CartLine[] = (order.items ?? []).map((item) => ({
    product_id: Number(item.product?.id ?? 0),
    product_name: item.product?.name ?? 'صنف',
    quantity: Number(item.quantity ?? 1),
    unit_price: 0,
    discount: 0,
  }));

  return {
    groups: [
      {
        profileId: profile.id,
        profile,
        ticketType: profile.role === 'bar' ? 'bar' : 'kitchen',
        lines: fallbackLines,
      },
    ],
    warnings: [],
  };
}

function buildGroupPayload(ticket: TicketPayload, group: KitchenPrintGroup): KitchenTicketPayload {
  const order = ticket.order ?? {};
  const orderItems = order.items ?? [];
  const routedItems = group.lines.map((line) => {
    const source =
      orderItems.find((item) => Number(item.product?.id ?? 0) === line.product_id) ??
      orderItems.find((item) => item.product?.name === line.product_name);
    return {
      product: { name: line.product_name },
      quantity: line.quantity,
      notes: line.notes ?? source?.notes,
      options: source?.options,
    };
  });
  const payload = toPrintPayload(ticket, routedItems);
  payload.route_label = group.profile.name;
  payload.ticket_type = group.ticketType === 'bar' ? 'bar' : 'kitchen';
  payload.order_label = String(order.invoice_number ?? order.id ?? payload.order_label);
  return payload;
}

export function KitchenTicketPreviewScreen({ route, navigation }: { route: any; navigation: any }) {
  const c = useColors();
  const activeBranchId = useBranchStore((s) => s.activeBranch?.id);
  const id = Number(route.params?.id);
  const [ticket, setTicket] = useState<TicketPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id || Number.isNaN(id)) {
      setError('رقم تذكرة غير صالح.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await kitchenAPI.getTicket(id);
      const data = extractData<TicketPayload>(response as never) ?? (response.data as TicketPayload | undefined) ?? null;
      setTicket(data);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const printPayload = useMemo(() => (ticket ? toPrintPayload(ticket) : null), [ticket]);

  const printTicket = async () => {
    if (!printPayload || !ticket) return;
    if (!activeBranchId) {
      setMessage('يجب اختيار فرع قبل الطباعة.');
      return;
    }
    setPrinting(true);
    setMessage(null);
    try {
      const { groups, warnings } = await resolveKitchenGroupsForTicket(activeBranchId, ticket);
      if (groups.length === 0) {
        setMessage(warnings[0] ?? 'لا يوجد ملف طابعة مطبخ مفعّل. أضف ملف طابعة من الإعدادات ثم أعد المحاولة.');
        return;
      }

      let printed = 0;
      let lastJobId: string | undefined;
      for (const group of groups) {
        const payload = buildGroupPayload(ticket, group);
        const job = await printEngine.printKitchenTicket(payload, group.profile);
        lastJobId = job.id;
        printed += 1;
      }

      const updated = lastJobId ? (await getPrintJobs()).find((row) => row.id === lastJobId) : undefined;
      const warningText = warnings.length ? ` ${warnings.join(' ')}` : '';
      if (updated?.status === 'failed') {
        setMessage((updated.error_message || 'تمت إضافة أمر الطباعة إلى الطابور لكنه فشل على الجهاز.') + warningText);
      } else if (updated?.status === 'printed') {
        setMessage(`تمت طباعة ${printed} تذكرة مطبخ.${warningText}`);
      } else {
        setMessage(`تمت إضافة ${printed} تذكرة إلى طابور الطباعة.${warningText}`);
      }
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setPrinting(false);
    }
  };

  const order = ticket?.order;

  return (
    <AppScreen
      title="معاينة تذكرة المطبخ"
      subtitle={order?.invoice_number ? `فاتورة \u2066${order.invoice_number}\u2069` : undefined}
      onBack={navigation.goBack}
      refreshing={loading}
      onRefresh={load}
    >
      {loading && !ticket ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}
      {!loading && !error && !ticket ? <AppEmptyState title="تعذر تحميل التذكرة" /> : null}
      {ticket && order ? (
        <View style={{ width: '100%', maxWidth: 540, alignSelf: 'center', gap: spacing.md }}>
          <MadarSurface style={{ gap: spacing.md, paddingVertical: spacing.lg }}>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: radius.pill,
                  backgroundColor: c.primarySoftMuted,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon name="restaurant" size={22} color={c.accent} weight="duotone" />
              </View>
              <Text style={{ fontFamily: fonts.extraBold, fontSize: typography.h4, color: c.text, textAlign: 'center' }}>
                {ticket.store?.name ?? 'تذكرة تحضير المطبخ'}
              </Text>
              <Text style={{ fontSize: typography.small, color: c.textMuted, textAlign: 'center' }}>
                {dateText(order.created_at ?? undefined)}
              </Text>
              <View style={{ ...flexRow, flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs, marginTop: 2 }}>
                {order.print_sequence != null ? (
                  <View
                    style={{
                      paddingHorizontal: spacing.md,
                      paddingVertical: 4,
                      borderRadius: radius.pill,
                      backgroundColor: c.surfaceMuted,
                      borderWidth: 1,
                      borderColor: c.borderSubtle,
                    }}
                  >
                    <Text style={{ fontFamily: fonts.extraBold, fontSize: typography.body, color: c.text }}>
                      {`\u2066\u200E#${numberText(order.print_sequence)}\u2069`}
                    </Text>
                  </View>
                ) : null}
                <AppBadge
                  label={
                    ({ dine_in: 'صالة', takeaway: 'تيك أواي', delivery: 'توصيل', external: 'طلب خارجي' } as Record<string, string>)[
                      String(order.order_type ?? '')
                    ] ?? String(order.order_type ?? 'طلب')
                  }
                  tone="info"
                />
                {order.dining_table?.name || order.dining_table?.number ? (
                  <AppBadge label={`طاولة: ${String(order.dining_table?.name ?? order.dining_table?.number)}`} tone="warning" />
                ) : null}
              </View>
              {order.invoice_number ? (
                <Text style={{ fontSize: typography.tiny, color: c.textCaption, fontFamily: fonts.medium }}>
                  {`فاتورة \u2066${order.invoice_number}\u2069`}
                </Text>
              ) : null}
            </View>

            <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.borderStrong }} />

            <View style={{ gap: spacing.sm }}>
              {(order.items ?? []).map((item, index) => {
                const modNames =
                  item.options?.flatMap((group) => group.options?.map((option) => option.name).filter(Boolean) ?? []) ?? [];
                return (
                  <View
                    key={String(item.id ?? index)}
                    style={{
                      ...flexRow,
                      alignItems: 'flex-start',
                      gap: spacing.sm,
                      paddingBottom: index < (order.items?.length ?? 0) - 1 ? spacing.sm : 0,
                      borderBottomWidth: index < (order.items?.length ?? 0) - 1 ? StyleSheet.hairlineWidth : 0,
                      borderBottomColor: c.borderSubtle,
                    }}
                  >
                    <View
                      style={{
                        minWidth: 34,
                        height: 28,
                        borderRadius: radius.sm,
                        backgroundColor: c.primary,
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingHorizontal: 6,
                      }}
                    >
                      <Text style={{ fontFamily: fonts.extraBold, fontSize: typography.small, color: c.primaryForeground }}>
                        {`\u2066${numberText(item.quantity ?? 1)}×\u2069`}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.body, color: c.text }}>
                        {item.product?.name ?? 'صنف'}
                      </Text>
                      {modNames.length > 0 ? (
                        <Text style={{ ...textStart, fontSize: typography.tiny, color: c.textMuted }}>
                          {`الإضافات: ${modNames.join('، ')}`}
                        </Text>
                      ) : null}
                      {item.notes ? (
                        <Text style={{ ...textStart, fontSize: typography.tiny, color: c.warning, fontFamily: fonts.bold }}>
                          {`ملاحظة: ${item.notes}`}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>

            {order.kitchen_notes ? (
              <>
                <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.borderStrong }} />
                <View
                  style={{
                    padding: spacing.sm,
                    borderRadius: radius.md,
                    backgroundColor: c.softWarning,
                    borderWidth: 1,
                    borderColor: c.softWarningBorder,
                  }}
                >
                  <Text style={{ ...textStart, color: c.warning, fontFamily: fonts.bold, fontSize: typography.small }}>
                    {`ملاحظة عامة للمطبخ: ${order.kitchen_notes}`}
                  </Text>
                </View>
              </>
            ) : null}
          </MadarSurface>

          {message ? (
            <MadarSurface style={{ backgroundColor: c.softInfo, borderColor: c.softInfoBorder }}>
              <Text style={{ ...textStart, color: c.info, fontFamily: fonts.bold, fontSize: typography.small }}>{message}</Text>
            </MadarSurface>
          ) : null}

          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="طابور الطباعة"
              variant="secondary"
              leftIcon="list"
              onPress={() => navigation.navigate('PrintQueue')}
              style={{ flex: 1 }}
            />
            <AppButton
              title="طباعة / إعادة طباعة"
              leftIcon="print"
              onPress={() => void printTicket()}
              loading={printing}
              style={{ flex: 1.6 }}
            />
          </View>
          <AppButton
            title="إعدادات طابعات المطبخ"
            variant="ghost"
            size="sm"
            onPress={() => {
              if (activeBranchId) navigation.navigate('PrinterProfiles', { branchId: activeBranchId });
              else navigation.navigate('BranchesList');
            }}
          />
        </View>
      ) : null}
    </AppScreen>
  );
}
