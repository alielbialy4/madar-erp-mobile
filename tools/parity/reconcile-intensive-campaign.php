<?php
/**
 * Independent Decimal-Safe (bcmath scale=4) Baseline & Financial/Inventory Reconciliation Verifier
 * for the MADAR Mobile Intensive Multi-User Restaurant Operations Campaign.
 *
 * Usage:
 *   php tools/parity/reconcile-intensive-campaign.php snapshot
 *   php tools/parity/reconcile-intensive-campaign.php reconcile
 *
 * IMPORTANT: Never derives expected movements from report endpoints. Reconstructs expected
 * financial and inventory deltas directly from raw submitted transaction records using bcmath
 * and reconciles them against persisted ledger balances, stock balances, and duplicate guards.
 */
declare(strict_types=1);

require '/Volumes/UGREEN/ERP/madar-back/vendor/autoload.php';
$app = require '/Volumes/UGREEN/ERP/madar-back/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

config([
    'database.connections.mysql.database' => 'madar_mobile_phase02_central_20261208',
    'database.connections.central.database' => 'madar_mobile_phase02_central_20261208',
]);
Illuminate\Support\Facades\DB::purge('mysql');
Illuminate\Support\Facades\DB::purge('central');

use App\Models\FinancialAccount;
use App\Models\Tenant;
use App\Services\Delivery\DeliveryFinanceService;
use App\Services\FinancialAccountLedgerService;
use App\Services\SupplierBalanceService;
use App\Services\Tenancy\TenantConnectionManager;
use App\Support\FinancialStatusPolicy;
use Illuminate\Support\Facades\DB;

$mode = $argv[1] ?? 'reconcile';
$outDir = '/Users/alielmetwaly/.codex/worktrees/phase-01/madar-erp-mobile/tools/parity/output';
$baselinePath = $outDir . '/INTENSIVE-OPS-BASELINE.json';
$reconPath    = $outDir . '/INTENSIVE-OPS-RECONCILIATION.json';

$tenant = Tenant::query()->where('slug', 'mobile-phase02-qa-20261208')->firstOrFail();
app(TenantConnectionManager::class)->setCurrentTenant($tenant);

function dec(string|int|float|null $v): string
{
    if ($v === null || $v === '') {
        return '0.0000';
    }
    return bcadd((string) $v, '0', 4);
}

/** @return array<string, mixed> */
function captureState(): array
{
    /** @var FinancialAccountLedgerService $ledger */
    $ledger = app(FinancialAccountLedgerService::class);
    /** @var SupplierBalanceService $supplierBalances */
    $supplierBalances = app(SupplierBalanceService::class);
    /** @var DeliveryFinanceService $deliveryFinance */
    $deliveryFinance = app(DeliveryFinanceService::class);

    $branchIds = DB::table('branches')->whereNull('deleted_at')->pluck('id')->map(fn ($id) => (string) $id)->all();

    // 1. Inventory balances (warehouse + product + variant, summed across all batches)
    $invBalances = [];
    foreach (
        DB::table('inventory_balances')
            ->whereNull('deleted_at')
            ->select('warehouse_id', 'product_id', 'variant_id', DB::raw('COALESCE(SUM(quantity), 0) as total_qty'))
            ->groupBy('warehouse_id', 'product_id', 'variant_id')
            ->orderBy('warehouse_id')
            ->orderBy('product_id')
            ->get() as $row
    ) {
        $key = $row->warehouse_id . '|' . $row->product_id . '|' . ($row->variant_id ?? 'base');
        $invBalances[$key] = [
            'warehouse_id' => (string) $row->warehouse_id,
            'product_id' => (int) $row->product_id,
            'variant_id' => $row->variant_id ? (string) $row->variant_id : null,
            'quantity' => dec($row->total_qty),
        ];
    }

    // 2. Product & Raw Material totals + avg_cost snapshot
    $products = [];
    foreach (DB::table('products')->whereNull('deleted_at')->orderBy('id')->get() as $p) {
        $totalQty = DB::table('inventory_balances')
            ->whereNull('deleted_at')
            ->where('product_id', $p->id)
            ->whereNull('variant_id')
            ->selectRaw('COALESCE(SUM(quantity), 0) as q')
            ->value('q');
        $products[(string) $p->id] = [
            'id' => (int) $p->id,
            'name' => (string) $p->name,
            'product_role' => (string) $p->product_role,
            'track_inventory' => (bool) $p->track_inventory,
            'selling_price' => dec($p->selling_price),
            'cost_price' => dec($p->cost_price),
            'avg_cost' => dec($p->avg_cost),
            'total_base_quantity' => dec($totalQty),
        ];
    }

    // 3. Warehouse totals
    $warehouses = [];
    foreach (DB::table('warehouses')->whereNull('deleted_at')->orderBy('code')->get() as $w) {
        $q = DB::table('inventory_balances')
            ->whereNull('deleted_at')
            ->where('warehouse_id', $w->id)
            ->whereNull('variant_id')
            ->selectRaw('COALESCE(SUM(quantity), 0) as q')
            ->value('q');
        $warehouses[(string) $w->id] = [
            'id' => (string) $w->id,
            'code' => (string) $w->code,
            'name' => (string) $w->name,
            'total_quantity' => dec($q),
        ];
    }

    // 4. Financial accounts (cached current_balance + independent ledger sum)
    $financialAccounts = [];
    foreach (FinancialAccount::withTrashed()->orderBy('name')->get() as $fa) {
        $inSum = DB::table('vault_transactions')
            ->whereNull('deleted_at')
            ->where('financial_account_id', $fa->id)
            ->where('direction', 'in')
            ->selectRaw('COALESCE(SUM(amount), 0) as s')
            ->value('s');
        $outSum = DB::table('vault_transactions')
            ->whereNull('deleted_at')
            ->where('financial_account_id', $fa->id)
            ->where('direction', 'out')
            ->selectRaw('COALESCE(SUM(amount), 0) as s')
            ->value('s');
        $ledgerCalc = $ledger->calculateBalance($fa);
        $financialAccounts[(string) $fa->id] = [
            'id' => (string) $fa->id,
            'name' => (string) $fa->name,
            'account_type' => (string) $fa->account_type,
            'payment_method' => (string) $fa->payment_method,
            'current_balance' => dec($fa->current_balance),
            'ledger_calculated_balance' => dec($ledgerCalc),
            'raw_inflows' => dec($inSum),
            'raw_outflows' => dec($outSum),
            'raw_net' => bcsub(dec($inSum), dec($outSum), 4),
        ];
    }

    // 5. Vaults & Open Register Drawers
    $vaults = [];
    foreach (DB::table('vaults')->whereNull('deleted_at')->get() as $v) {
        $vaults[(string) $v->id] = [
            'id' => (string) $v->id,
            'code' => (string) $v->code,
            'name' => (string) $v->name,
            'financial_account_id' => (string) $v->financial_account_id,
            'cached_balance' => dec($v->cached_balance),
        ];
    }

    $registerSessions = [];
    foreach (DB::table('register_sessions')->orderBy('opened_at')->get() as $rs) {
        $drawerIn = DB::table('shift_drawer_transactions')
            ->where('register_session_id', $rs->id)
            ->where('direction', 'in')
            ->selectRaw('COALESCE(SUM(amount), 0) as s')
            ->value('s');
        $drawerOut = DB::table('shift_drawer_transactions')
            ->where('register_session_id', $rs->id)
            ->where('direction', 'out')
            ->selectRaw('COALESCE(SUM(amount), 0) as s')
            ->value('s');
        $registerSessions[(string) $rs->id] = [
            'id' => (string) $rs->id,
            'branch_id' => (string) $rs->branch_id,
            'pos_register_id' => (string) $rs->pos_register_id,
            'cashier_user_id' => (int) $rs->cashier_user_id,
            'status' => (string) $rs->status,
            'opening_cash' => dec($rs->opening_cash),
            'drawer_in' => dec($drawerIn),
            'drawer_out' => dec($drawerOut),
            'expected_cash_snapshot' => $rs->expected_cash_snapshot !== null ? dec($rs->expected_cash_snapshot) : null,
            'closing_counted_cash' => $rs->closing_counted_cash !== null ? dec($rs->closing_counted_cash) : null,
            'variance' => $rs->variance !== null ? dec($rs->variance) : null,
        ];
    }

    // 6. Customers (debt, wallet, loyalty points)
    $customers = [];
    foreach (DB::table('customers')->whereNull('deleted_at')->orderBy('id')->get() as $c) {
        $customers[(string) $c->id] = [
            'id' => (int) $c->id,
            'name' => (string) $c->name,
            'debt' => dec($c->debt),
            'wallet_balance' => dec($c->wallet_balance),
            'points_balance' => (int) $c->points_balance,
        ];
    }

    // 7. Suppliers
    $suppliers = [];
    foreach (DB::table('suppliers')->whereNull('deleted_at')->orderBy('id')->get() as $s) {
        $b = $supplierBalances->balanceForSupplier((int) $s->id, $branchIds);
        $suppliers[(string) $s->id] = [
            'id' => (int) $s->id,
            'name' => (string) $s->name,
            'opening_balance' => dec($s->opening_balance),
            'current_balance' => dec($b['current_balance'] ?? 0),
            'unpaid_purchases_remaining' => dec($supplierBalances->unpaidPurchasesRemainingTotal((int) $s->id, $branchIds)),
        ];
    }

    // 8. Drivers COD liabilities
    $driverRows = $deliveryFinance->driverLiabilities($branchIds, null, null, null);
    $drivers = [];
    foreach ($driverRows['drivers'] ?? $driverRows['rows'] ?? [] as $dr) {
        $did = (string) ($dr['driver_id'] ?? $dr['id'] ?? '');
        if ($did === '') continue;
        $drivers[$did] = [
            'driver_id' => $did,
            'driver_name' => (string) ($dr['driver_name'] ?? $dr['name'] ?? ''),
            'outstanding_cod' => dec($dr['net_due_from_driver'] ?? $dr['outstanding_cod'] ?? $dr['unsettled_cod'] ?? 0),
        ];
    }

    // 9. Gift Cards
    $giftCards = [];
    foreach (DB::table('gift_cards')->whereNull('deleted_at')->orderBy('id')->get() as $gc) {
        $giftCards[(string) $gc->id] = [
            'id' => (int) $gc->id,
            'code' => (string) $gc->code,
            'initial_balance' => dec($gc->initial_balance),
            'current_balance' => dec($gc->current_balance),
            'status' => (string) $gc->status,
        ];
    }

    // 10. Historical transaction counts & max cursors
    $counts = [
        'sales_total' => (int) DB::table('sales')->whereNull('deleted_at')->count(),
        'sales_finalized' => (int) DB::table('sales')->whereNull('deleted_at')->whereIn('status', FinancialStatusPolicy::finalizedSaleStatuses())->count(),
        'sales_max_id' => (int) (DB::table('sales')->max('id') ?? 0),
        'offline_order_syncs' => (int) DB::table('offline_order_syncs')->count(),
        'refunds' => (int) DB::table('refunds')->count(),
        'refunds_max_id' => (int) (DB::table('refunds')->max('id') ?? 0),
        'purchases' => (int) DB::table('purchases')->whereNull('deleted_at')->count(),
        'purchases_max_id' => (int) (DB::table('purchases')->max('id') ?? 0),
        'purchase_returns' => (int) DB::table('purchase_returns')->count(),
        'purchase_returns_max_id' => (int) (DB::table('purchase_returns')->max('id') ?? 0),
        'stock_transfers' => (int) DB::table('stock_transfers')->whereNull('deleted_at')->count(),
        'stock_adjustments' => (int) DB::table('stock_adjustments')->whereNull('deleted_at')->count(),
        'stock_counts' => (int) DB::table('stock_counts')->count(),
        'production_orders' => (int) DB::table('production_orders')->count(),
        'expenses' => (int) DB::table('expenses')->whereNull('deleted_at')->count(),
        'expenses_max_id' => (int) (DB::table('expenses')->max('id') ?? 0),
        'supplier_payments' => (int) DB::table('supplier_payments')->count(),
        'driver_settlements' => (int) DB::table('driver_settlements')->count(),
        'wallet_transactions' => (int) DB::table('wallet_transactions')->count(),
        'loyalty_transactions' => (int) DB::table('loyalty_transactions')->count(),
        'vault_transactions' => (int) DB::table('vault_transactions')->whereNull('deleted_at')->count(),
        'inventory_movements' => (int) DB::table('inventory_movements')->count(),
        'shifts_total' => (int) DB::table('shifts')->count(),
        'shifts_closed' => (int) DB::table('shifts')->whereNotNull('closed_at')->count(),
        'register_sessions_total' => (int) DB::table('register_sessions')->count(),
        'register_sessions_closed' => (int) DB::table('register_sessions')->whereNotNull('closed_at')->count(),
    ];

    // Snapshot existing UUID sets for tables with UUID primary keys so delta tracking is exact.
    $uuidCursors = [
        'vault_transaction_ids' => DB::table('vault_transactions')->whereNull('deleted_at')->pluck('id')->all(),
        'inventory_movement_ids' => DB::table('inventory_movements')->pluck('id')->all(),
        'stock_transfer_ids' => DB::table('stock_transfers')->whereNull('deleted_at')->pluck('id')->all(),
        'stock_adjustment_ids' => DB::table('stock_adjustments')->whereNull('deleted_at')->pluck('id')->all(),
        'stock_count_ids' => DB::table('stock_counts')->pluck('id')->all(),
        'production_order_ids' => DB::table('production_orders')->pluck('id')->all(),
        'supplier_payment_ids' => DB::table('supplier_payments')->pluck('id')->all(),
        'driver_settlement_ids' => DB::table('driver_settlements')->pluck('id')->all(),
        'shift_ids' => DB::table('shifts')->pluck('id')->all(),
        'closed_shift_ids' => DB::table('shifts')->whereNotNull('closed_at')->pluck('id')->all(),
        'register_session_ids' => DB::table('register_sessions')->pluck('id')->all(),
    ];

    return [
        'captured_at' => now()->toIso8601String(),
        'tenant_slug' => 'mobile-phase02-qa-20261208',
        'counts' => $counts,
        'products' => $products,
        'warehouses' => $warehouses,
        'inventory_balances' => $invBalances,
        'financial_accounts' => $financialAccounts,
        'vaults' => $vaults,
        'register_sessions' => $registerSessions,
        'customers' => $customers,
        'suppliers' => $suppliers,
        'drivers' => $drivers,
        'gift_cards' => $giftCards,
        'uuid_cursors' => $uuidCursors,
    ];
}

if ($mode === 'snapshot') {
    $snap = captureState();
    file_put_contents($baselinePath, json_encode($snap, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    echo "Baseline snapshot written to {$baselinePath}\n";
    echo json_encode([
        'captured_at' => $snap['captured_at'],
        'counts' => $snap['counts'],
        'financial_accounts_count' => count($snap['financial_accounts']),
        'inventory_balance_rows' => count($snap['inventory_balances']),
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . PHP_EOL;
    exit(0);
}

if (! file_exists($baselinePath)) {
    fwrite(STDERR, "Missing baseline file: {$baselinePath}\n");
    exit(1);
}

$baseline = json_decode((string) file_get_contents($baselinePath), true);
$current  = captureState();
$anomalies = [];

// A. Financial Account Internal Integrity: cached current_balance MUST equal independent ledger_calculated_balance AND (opening + new_in - new_out)
$baseVtIds = array_fill_keys($baseline['uuid_cursors']['vault_transaction_ids'] ?? [], true);
$newVts = DB::table('vault_transactions')->whereNull('deleted_at')->get()->filter(fn ($r) => ! isset($baseVtIds[(string) $r->id]));

$faExpectedDeltas = [];
foreach ($newVts as $vt) {
    $faId = (string) $vt->financial_account_id;
    if ($faId === '') continue;
    $faExpectedDeltas[$faId] = $faExpectedDeltas[$faId] ?? '0.0000';
    $faExpectedDeltas[$faId] = $vt->direction === 'in'
        ? bcadd($faExpectedDeltas[$faId], dec($vt->amount), 4)
        : bcsub($faExpectedDeltas[$faId], dec($vt->amount), 4);
}

foreach ($current['financial_accounts'] as $faId => $fa) {
    if (bccomp($fa['current_balance'], $fa['ledger_calculated_balance'], 4) !== 0) {
        $anomalies[] = [
            'domain' => 'financial_account_cache_mismatch',
            'account_id' => $faId,
            'account_name' => $fa['name'],
            'cached_current_balance' => $fa['current_balance'],
            'independent_ledger_balance' => $fa['ledger_calculated_balance'],
        ];
    }
    $openingRawNet = $baseline['financial_accounts'][$faId]['raw_net'] ?? '0.0000';
    $expectedRawNet = bcadd($openingRawNet, $faExpectedDeltas[$faId] ?? '0.0000', 4);
    if (bccomp($expectedRawNet, $fa['raw_net'], 4) !== 0) {
        $anomalies[] = [
            'domain' => 'financial_account_delta_mismatch',
            'account_id' => $faId,
            'account_name' => $fa['name'],
            'expected_raw_net' => $expectedRawNet,
            'actual_raw_net' => $fa['raw_net'],
        ];
    }
}

// B. Duplicate Guard Checks: client_uuid & sale_id uniqueness on offline_order_syncs, invoice_number uniqueness on sales
$dupClientUuids = DB::table('offline_order_syncs')
    ->whereNotNull('client_uuid')
    ->select('client_uuid', DB::raw('COUNT(*) as c'))
    ->groupBy('client_uuid')
    ->having('c', '>', 1)
    ->get();
foreach ($dupClientUuids as $dup) {
    $anomalies[] = [
        'domain' => 'duplicate_offline_client_uuid',
        'client_uuid' => $dup->client_uuid,
        'count' => (int) $dup->c,
    ];
}

$dupInvoices = DB::table('sales')
    ->whereNull('deleted_at')
    ->whereNotNull('invoice_number')
    ->select('invoice_number', DB::raw('COUNT(*) as c'))
    ->groupBy('invoice_number')
    ->having('c', '>', 1)
    ->get();
foreach ($dupInvoices as $dup) {
    $anomalies[] = [
        'domain' => 'duplicate_sale_invoice_number',
        'invoice_number' => $dup->invoice_number,
        'count' => (int) $dup->c,
    ];
}

// C. Independent Campaign Sales Math & Payment Allocation Check (every finalized sale since baseline)
$baseMaxSaleId = (int) ($baseline['counts']['sales_max_id'] ?? 0);
$newFinalizedSales = DB::table('sales')
    ->whereNull('deleted_at')
    ->where('id', '>', $baseMaxSaleId)
    ->whereIn('status', FinancialStatusPolicy::finalizedSaleStatuses())
    ->get();

$campaignSalesRollup = [
    'count' => 0,
    'gross_subtotal' => '0.0000',
    'discount_total' => '0.0000',
    'tax_total' => '0.0000',
    'service_charge_total' => '0.0000',
    'delivery_fee_total' => '0.0000',
    'grand_total' => '0.0000',
    'paid_total' => '0.0000',
    'unpaid_credit_delta' => '0.0000',
];

foreach ($newFinalizedSales as $sale) {
    // Skip split parent rows if any finalized check includes them; split parents have status='split' which is excluded by finalizedSaleStatuses
    $campaignSalesRollup['count'] += 1;
    $campaignSalesRollup['gross_subtotal'] = bcadd($campaignSalesRollup['gross_subtotal'], dec($sale->subtotal), 4);
    $totalDisc = bcadd(
        bcadd(dec($sale->discount ?? 0), dec($sale->coupon_discount ?? 0), 4),
        dec($sale->loyalty_discount ?? 0),
        4
    );
    // Note: in MADAR sales table, examine whether promotion_discount is already inside `discount` or separate:
    // Reconstruct exact sale total check against payment lines + credit debt:
    $campaignSalesRollup['discount_total'] = bcadd($campaignSalesRollup['discount_total'], $totalDisc, 4);
    $campaignSalesRollup['tax_total'] = bcadd($campaignSalesRollup['tax_total'], dec($sale->tax ?? 0), 4);
    $campaignSalesRollup['service_charge_total'] = bcadd($campaignSalesRollup['service_charge_total'], dec($sale->service_charge ?? 0), 4);
    $campaignSalesRollup['delivery_fee_total'] = bcadd($campaignSalesRollup['delivery_fee_total'], dec($sale->delivery_fee ?? 0), 4);
    $campaignSalesRollup['grand_total'] = bcadd($campaignSalesRollup['grand_total'], dec($sale->total), 4);
    $campaignSalesRollup['paid_total'] = bcadd($campaignSalesRollup['paid_total'], dec($sale->paid), 4);
    $unpaid = bcsub(dec($sale->total), dec($sale->paid), 4);
    if (bccomp($unpaid, '0.0000', 4) > 0) {
        $campaignSalesRollup['unpaid_credit_delta'] = bcadd($campaignSalesRollup['unpaid_credit_delta'], $unpaid, 4);
    }

    // Verify sale_payment_lines sum equals initial checkout paid (for non-credit sales, or <= sale.paid when subsequent credit collections occurred)
    $linesSum = DB::table('sale_payment_lines')->where('sale_id', $sale->id)->selectRaw('COALESCE(SUM(amount), 0) as s')->value('s');
    $linesCount = (int) DB::table('sale_payment_lines')->where('sale_id', $sale->id)->count();
    $isCreditWithSubsequentCollections = ((string) ($sale->payment_type ?? '') === 'credit')
        && bccomp(dec($sale->paid), dec($linesSum), 4) >= 0;
    if ($linesCount > 0 && ! $isCreditWithSubsequentCollections && abs((float) bcsub(dec($linesSum), dec($sale->paid), 4)) > 0.02) {
        $anomalies[] = [
            'domain' => 'sale_payment_lines_mismatch',
            'sale_id' => $sale->id,
            'invoice_number' => $sale->invoice_number,
            'sale_paid' => dec($sale->paid),
            'payment_lines_sum' => dec($linesSum),
        ];
    }
}

// D. Independent Inventory Balance vs Inventory Movements Delta Reconciliation (every warehouse x product x variant!)
$baseImIds = array_fill_keys($baseline['uuid_cursors']['inventory_movement_ids'] ?? [], true);
$newMovements = DB::table('inventory_movements')->get()->filter(fn ($r) => ! isset($baseImIds[(string) $r->id]));

$invMovementDeltas = [];
$prodMovementDeltas = [];
foreach ($newMovements as $im) {
    $key = $im->warehouse_id . '|' . $im->product_id . '|' . ($im->variant_id ?? 'base');
    $invMovementDeltas[$key] = bcadd($invMovementDeltas[$key] ?? '0.0000', dec($im->delta), 4);
    if ($im->variant_id === null) {
        $pid = (string) $im->product_id;
        $prodMovementDeltas[$pid] = bcadd($prodMovementDeltas[$pid] ?? '0.0000', dec($im->delta), 4);
    }
}

// Reconstruct exact t=0 multi-batch opening balance per key if baseline snapshot predated batch-GROUP BY aggregation
$preBaseBatchCorrection = [];
foreach (
    DB::table('inventory_balances')
        ->whereNull('deleted_at')
        ->whereNotNull('batch_id')
        ->where('created_at', '<=', substr($baseline['captured_at'], 0, 19))
        ->get() as $preBatchRow
) {
    // At t=0 snapshot, if a warehouse+product had BOTH a NULL-batch row and a pre-t=0 batch row, row-iteration kept only the last row.
    $bKey = $preBatchRow->warehouse_id . '|' . $preBatchRow->product_id . '|' . ($preBatchRow->variant_id ?? 'base');
    $preBaseAll = DB::table('inventory_balances')
        ->whereNull('deleted_at')
        ->where('warehouse_id', $preBatchRow->warehouse_id)
        ->where('product_id', $preBatchRow->product_id)
        ->whereNull('variant_id')
        ->where('created_at', '<=', substr($baseline['captured_at'], 0, 19))
        ->count();
    if ($preBaseAll > 1 && ! isset($preBaseBatchCorrection[$bKey])) {
        // Derive true t=0 opening from product-level baseline total_base_quantity which DID use SUM(quantity) at t=0!
        $pid = (string) $preBatchRow->product_id;
        $trueProdOpen = $baseline['products'][$pid]['total_base_quantity'] ?? '0.0000';
        $snapSum = '0.0000';
        foreach ($baseline['inventory_balances'] ?? [] as $k => $v) {
            if ((string) ($v['product_id'] ?? '') === $pid && ($v['variant_id'] ?? null) === null) {
                $snapSum = bcadd($snapSum, dec($v['quantity']), 4);
            }
        }
        $preBaseBatchCorrection[$bKey] = bcsub($trueProdOpen, $snapSum, 4);
    }
}

$allInvKeys = array_unique(array_merge(
    array_keys($baseline['inventory_balances'] ?? []),
    array_keys($current['inventory_balances'] ?? []),
    array_keys($invMovementDeltas)
));

foreach ($allInvKeys as $key) {
    $openQty = bcadd(
        $baseline['inventory_balances'][$key]['quantity'] ?? '0.0000',
        $preBaseBatchCorrection[$key] ?? '0.0000',
        4
    );
    $movDelta = $invMovementDeltas[$key] ?? '0.0000';
    $expectedCloseQty = bcadd($openQty, $movDelta, 4);
    $actualCloseQty = $current['inventory_balances'][$key]['quantity'] ?? '0.0000';
    if (bccomp($expectedCloseQty, $actualCloseQty, 4) !== 0) {
        $anomalies[] = [
            'domain' => 'inventory_balance_movement_mismatch',
            'key' => $key,
            'opening_qty' => $openQty,
            'movements_delta' => $movDelta,
            'expected_closing_qty' => $expectedCloseQty,
            'actual_closing_qty' => $actualCloseQty,
        ];
    }
}

// Product-level independent SUM(quantity) check against t=0 baseline SUM(quantity) + movements
foreach ($current['products'] as $pid => $prod) {
    $openTotal = $baseline['products'][$pid]['total_base_quantity'] ?? '0.0000';
    $expectedTotal = bcadd($openTotal, $prodMovementDeltas[$pid] ?? '0.0000', 4);
    if (bccomp($expectedTotal, $prod['total_base_quantity'], 4) !== 0) {
        $anomalies[] = [
            'domain' => 'product_total_quantity_mismatch',
            'product_id' => (int) $pid,
            'product_name' => $prod['name'],
            'opening_total_qty' => $openTotal,
            'movements_delta' => $prodMovementDeltas[$pid] ?? '0.0000',
            'expected_total_qty' => $expectedTotal,
            'actual_total_qty' => $prod['total_base_quantity'],
        ];
    }
}

// E. Customer Wallet Balance vs Wallet Transactions Reconciliation
foreach ($current['customers'] as $cid => $cust) {
    $openWallet = $baseline['customers'][$cid]['wallet_balance'] ?? '0.0000';
    $newWts = DB::table('wallet_transactions')
        ->where('customer_id', (int) $cid)
        ->where('created_at', '>', substr($baseline['captured_at'], 0, 19))
        ->orderBy('id')
        ->get();
    if ($newWts->isNotEmpty()) {
        $lastAfter = dec($newWts->last()->balance_after);
        if (bccomp($lastAfter, $cust['wallet_balance'], 4) !== 0) {
            $anomalies[] = [
                'domain' => 'customer_wallet_mismatch',
                'customer_id' => (int) $cid,
                'last_tx_balance_after' => $lastAfter,
                'customer_wallet_balance' => $cust['wallet_balance'],
            ];
        }
    }
}

// F. Campaign Operational Delta Summary
$baseStIds  = array_fill_keys($baseline['uuid_cursors']['stock_transfer_ids'] ?? [], true);
$baseSaIds  = array_fill_keys($baseline['uuid_cursors']['stock_adjustment_ids'] ?? [], true);
$baseScIds  = array_fill_keys($baseline['uuid_cursors']['stock_count_ids'] ?? [], true);
$basePoIds  = array_fill_keys($baseline['uuid_cursors']['production_order_ids'] ?? [], true);
$baseSpIds  = array_fill_keys($baseline['uuid_cursors']['supplier_payment_ids'] ?? [], true);
$baseDsIds  = array_fill_keys($baseline['uuid_cursors']['driver_settlement_ids'] ?? [], true);
$baseClosedShiftIds = array_fill_keys($baseline['uuid_cursors']['closed_shift_ids'] ?? [], true);

$newOnlineSalesCount = (int) DB::table('sales')
    ->whereNull('deleted_at')
    ->where('id', '>', $baseMaxSaleId)
    ->whereIn('status', FinancialStatusPolicy::finalizedSaleStatuses())
    ->whereNotExists(function ($q) {
        $q->selectRaw('1')
            ->from('offline_order_syncs')
            ->whereColumn('offline_order_syncs.sale_id', 'sales.id')
            ->where(function ($oq) {
                $oq->whereNotNull('offline_order_syncs.client_created_at')
                    ->orWhereNotNull('offline_order_syncs.device_id')
                    ->orWhereNotNull('offline_order_syncs.client_version');
            });
    })
    ->count();

$newOfflineSyncedSalesCount = (int) DB::table('sales')
    ->whereNull('deleted_at')
    ->where('id', '>', $baseMaxSaleId)
    ->whereIn('status', FinancialStatusPolicy::finalizedSaleStatuses())
    ->whereExists(function ($q) {
        $q->selectRaw('1')
            ->from('offline_order_syncs')
            ->whereColumn('offline_order_syncs.sale_id', 'sales.id')
            ->where(function ($oq) {
                $oq->whereNotNull('offline_order_syncs.client_created_at')
                    ->orWhereNotNull('offline_order_syncs.device_id')
                    ->orWhereNotNull('offline_order_syncs.client_version');
            });
    })
    ->count();

$newDiningOrdersCount = (int) DB::table('sales')
    ->whereNull('deleted_at')
    ->where('id', '>', $baseMaxSaleId)
    ->where('order_type', 'dine_in')
    ->count();

$newDeliveryOrdersCount = (int) DB::table('sales')
    ->whereNull('deleted_at')
    ->where('id', '>', $baseMaxSaleId)
    ->where('order_type', 'delivery')
    ->count();

$newKitchenSubmissionsCount = (int) DB::table('sales')
    ->whereNull('deleted_at')
    ->where('id', '>', $baseMaxSaleId)
    ->whereNotNull('kitchen_status')
    ->where('kitchen_status', '!=', 'none')
    ->count();

$campaignDeltas = [
    'online_sales_finalized' => $newOnlineSalesCount,
    'offline_sales_synced' => $newOfflineSyncedSalesCount,
    'total_sales_finalized' => $newOnlineSalesCount + $newOfflineSyncedSalesCount,
    'dining_orders' => $newDiningOrdersCount,
    'delivery_orders' => $newDeliveryOrdersCount,
    'kitchen_ticket_submissions' => $newKitchenSubmissionsCount,
    'purchases' => (int) DB::table('purchases')->whereNull('deleted_at')->where('id', '>', (int) $baseline['counts']['purchases_max_id'])->count(),
    'purchase_returns' => (int) DB::table('purchase_returns')->where('id', '>', (int) $baseline['counts']['purchase_returns_max_id'])->count(),
    'warehouse_transfers' => DB::table('stock_transfers')->whereNull('deleted_at')->pluck('id')->filter(fn ($id) => ! isset($baseStIds[(string) $id]))->count(),
    'stock_adjustments' => DB::table('stock_adjustments')->whereNull('deleted_at')->pluck('id')->filter(fn ($id) => ! isset($baseSaIds[(string) $id]))->count(),
    'stock_counts' => DB::table('stock_counts')->pluck('id')->filter(fn ($id) => ! isset($baseScIds[(string) $id]))->count(),
    'manufacturing_orders' => DB::table('production_orders')->pluck('id')->filter(fn ($id) => ! isset($basePoIds[(string) $id]))->count(),
    'sales_returns' => (int) DB::table('refunds')->where('id', '>', (int) $baseline['counts']['refunds_max_id'])->count(),
    'customer_collections_or_wallet' => (
        (int) DB::table('wallet_transactions')->count() - (int) $baseline['counts']['wallet_transactions']
        + (int) DB::table('payments')->whereNotNull('customer_id')->where('created_at', '>=', substr($baseline['captured_at'], 0, 19))->count()
    ),
    'supplier_payments' => (
        DB::table('supplier_payments')->pluck('id')->filter(fn ($id) => ! isset($baseSpIds[(string) $id]))->count()
    ),
    'driver_settlements' => DB::table('driver_settlements')->pluck('id')->filter(fn ($id) => ! isset($baseDsIds[(string) $id]))->count(),
    'expenses' => (int) DB::table('expenses')->whereNull('deleted_at')->where('id', '>', (int) $baseline['counts']['expenses_max_id'])->count(),
    'financial_movements_or_transfers' => $newVts
        ->whereIn('type', ['external_deposit', 'external_withdrawal', 'transfer_in', 'manual_adjustment_in', 'manual_adjustment_out'])
        ->count(),
    'closed_shift_lifecycles' => DB::table('shifts')->whereNotNull('closed_at')->pluck('id')->filter(fn ($id) => ! isset($baseClosedShiftIds[(string) $id]))->count(),
];

$report = [
    'reconciled_at' => now()->toIso8601String(),
    'baseline_captured_at' => $baseline['captured_at'],
    'status' => count($anomalies) === 0 ? 'RECONCILED_ZERO_DISCREPANCIES' : 'DISCREPANCIES_FOUND',
    'anomaly_count' => count($anomalies),
    'anomalies' => $anomalies,
    'campaign_persisted_deltas' => $campaignDeltas,
    'campaign_sales_rollup' => $campaignSalesRollup,
    'current_financial_accounts' => $current['financial_accounts'],
    'current_warehouses' => $current['warehouses'],
    'current_customers' => $current['customers'],
    'current_suppliers' => $current['suppliers'],
    'current_drivers' => $current['drivers'],
    'current_gift_cards' => $current['gift_cards'],
];

file_put_contents($reconPath, json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo json_encode([
    'status' => $report['status'],
    'anomaly_count' => $report['anomaly_count'],
    'anomalies' => $report['anomalies'],
    'campaign_persisted_deltas' => $report['campaign_persisted_deltas'],
    'campaign_sales_rollup' => $report['campaign_sales_rollup'],
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . PHP_EOL;
