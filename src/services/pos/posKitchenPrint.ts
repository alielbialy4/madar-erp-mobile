import { getKitchenRoutingRules, resolveKitchenProfilesForCart } from '@/services/offline/kitchenRouting';
import { resolveKitchenPrintGroups, type KitchenPrintGroup } from '@/services/printing/kitchenRoutingResolver';
import { getPrinterProfile } from '@/services/printing/printerProfiles';
import { printEngine } from '@/services/printing/printEngine';
import { allocateNextPrintSequence } from '@/services/pos/printSequenceScope';
import { getSelectedPosRegisterId } from '@/services/storage/registerSessionContext';
import { normalizeBranchPrintSettings } from '@/utils/branchPrintSettings';
import { isPrintSequenceOptIn, kitchenPrintSequenceMapKey } from '@/utils/printSequencePolicy';
import { cartLineKey, type CartLine } from '@/utils/cartLine';

type ProductRef = { id: number; name: string; category_id?: number | null };

export function isServerKitchenPrintQueueEnabled(settings: Record<string, unknown> | null | undefined): boolean {
  const v = settings?.use_server_kitchen_print_queue;
  return v === true || v === 1 || v === '1';
}

export async function printKitchenFromCart(input: {
  cart: CartLine[];
  products: ProductRef[];
  branchId: string;
  branchName?: string;
  cashierName?: string;
  tableName?: string | null;
  catalogSettings?: Record<string, unknown> | null;
  /** Prefer an already-allocated checkout sequence when printing with a sale. */
  printSequence?: number | null;
  shiftId?: string | null;
  registerId?: string | null;
}): Promise<{ ok: boolean; message: string; printedLineKeys?: string[] }> {
  const { cart, products, branchId, branchName, cashierName, tableName, catalogSettings } = input;
  if (cart.length === 0) {
    return { ok: false, message: 'السلة فارغة.' };
  }

  if (isServerKitchenPrintQueueEnabled(catalogSettings)) {
    return {
      ok: true,
      message: 'طباعة المطبخ مفعّلة عبر طابور السيرفر — لن تُرسل نسخة محلية من الجهاز.',
    };
  }

  let groups: KitchenPrintGroup[] = (
    await resolveKitchenPrintGroups({ branchId, cart, products }).catch(() => ({ groups: [], warnings: [] }))
  ).groups;
  if (groups.length === 0) {
    const rules = await getKitchenRoutingRules(branchId);
    const legacyGroups = resolveKitchenProfilesForCart(cart, products, rules);
    groups = [];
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
  }

  if (groups.length === 0) {
    return { ok: false, message: 'لا توجد أصناف موجهة لطباعة المطبخ. راجع توجيه المطبخ.' };
  }

  const printSettings = normalizeBranchPrintSettings(catalogSettings);
  let orderLabel: string;
  if (input.printSequence != null && Number(input.printSequence) >= 1) {
    orderLabel = String(input.printSequence);
  } else {
    const registerId = input.registerId ?? (await getSelectedPosRegisterId());
    const scopeKey = kitchenPrintSequenceMapKey(branchId, printSettings.print_sequence_mode, {
      registerId,
      shiftId: input.shiftId ?? null,
    });
    const seq = await allocateNextPrintSequence(
      branchId,
      printSettings.print_sequence_max,
      isPrintSequenceOptIn(printSettings.print_sequence_mode) ? { scopeKey } : undefined,
    );
    orderLabel = String(seq);
  }

  let printed = 0;
  let failed = 0;
  const failureMessages: string[] = [];
  const printedLineKeys = new Set<string>();

  for (const group of groups) {
    const job = await printEngine.printKitchenTicket(
      {
        order_label: orderLabel,
        print_sequence: orderLabel,
        store_name: branchName,
        date: new Date().toLocaleString('ar-EG-u-nu-latn'),
        cashier_name: cashierName,
        table_name: tableName ?? undefined,
        order_type: tableName ? 'dine_in' : 'takeaway',
        route_label: group.profile.name,
        items: group.lines.map((line) => ({
          name: line.variant_name ? `${line.product_name} - ${line.variant_name}` : line.product_name,
          quantity: line.quantity,
          notes: line.notes,
          modifiers: line.selected_options?.flatMap((g) => g.options.map((o) => o.name ?? '')),
          options: line.selected_options?.map((g) => ({
            group_title: g.group_title ?? '',
            options: g.options.map((o) => ({ name: o.name ?? '', applied_price: o.applied_price })),
          })),
        })),
        ticket_type: group.ticketType === 'bar' ? 'bar' : 'kitchen',
      },
      group.profile,
    );
    if (job.status === 'printed') {
      printed += 1;
      for (const line of group.lines) {
        printedLineKeys.add(cartLineKey(line));
      }
    } else {
      failed += 1;
      failureMessages.push(job.error_message || `تعذر الإرسال إلى طابعة ${group.profile.name}`);
    }
  }

  if (printed === 0 && failed > 0) {
    return {
      ok: false,
      message: `${failureMessages[0]} — يمكنك إعادة المحاولة من قائمة انتظار الطباعة.`,
    };
  }

  if (printed === 0) {
    return { ok: false, message: 'لم يتم إعداد طابعة.' };
  }

  if (failed > 0) {
    return {
      ok: false,
      message: `تم إرسال ${printed} وفشل ${failed}: ${failureMessages[0]} — راجع قائمة انتظار الطباعة.`,
      printedLineKeys: [...printedLineKeys],
    };
  }

  return {
    ok: true,
    message: 'تم إرسال الأصناف إلى طابعة المطبخ.',
    printedLineKeys: [...printedLineKeys],
  };
}

export function isKitchenPrintEnabled(settings: Record<string, unknown> | null | undefined): boolean {
  const v = settings?.enable_kitchen_print;
  return v === true || v === 1 || v === '1';
}
