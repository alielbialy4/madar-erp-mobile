import type { ReportGroupId, ReportId } from './types';

type AppLanguage = 'ar' | 'en' | 'fr';

type HubCopy = { title: string; description: string };

const GROUP_TITLES: Record<ReportGroupId, { en: string; fr: string; ar: string }> = {
  sales: { ar: 'المبيعات', en: 'Sales', fr: 'Ventes' },
  inventory: { ar: 'المخزون', en: 'Inventory', fr: 'Stocks' },
  purchases: { ar: 'المشتريات', en: 'Purchases', fr: 'Achats' },
  customers: { ar: 'العملاء', en: 'Customers', fr: 'Clients' },
  suppliers: { ar: 'الموردون', en: 'Suppliers', fr: 'Fournisseurs' },
  finance: { ar: 'المالية', en: 'Finance', fr: 'Finance' },
  marketing: { ar: 'التسويق', en: 'Marketing', fr: 'Marketing' },
  operations: { ar: 'التشغيل', en: 'Operations', fr: 'Opérations' },
  other: { ar: 'أخرى', en: 'Other', fr: 'Autres' },
};

const REPORT_COPY_EN: Partial<Record<ReportId, HubCopy>> = {
  'sales-dashboard': {
    title: 'Sales Dashboard',
    description: 'Daily revenue, top products, sales summary, and profitability',
  },
  'sales-by-product': {
    title: 'Sales by Product',
    description: 'Sales, refunds, net revenue, and gross profit grouped by product',
  },
  'sales-product-detail': {
    title: 'Product Sales Detail',
    description: 'Line-level sales and refund items for a selected product',
  },
  'sales-by-category': {
    title: 'Sales by Category',
    description: 'Sales, refunds, and profitability grouped by category',
  },
  'sales-category-detail': {
    title: 'Category Sales Detail',
    description: 'Line-level sales and profitability for a selected category',
  },
  'sales-refunds': {
    title: 'Sales Refunds Report',
    description: 'Refund summary and line breakdown by period, reason, and product',
  },
  'sales-returns-by-product': {
    title: 'Sales Returns by Product',
    description: 'Returned quantities and values grouped by product',
  },
  'purchase-returns-by-product': {
    title: 'Purchase Returns by Product',
    description: 'Purchase returns grouped by product and supplier',
  },
  'sales-returns-by-category': {
    title: 'Sales Returns by Category',
    description: 'Returned sales quantities and values grouped by category',
  },
  'sales-tax': {
    title: 'Sales Tax Report',
    description: 'Gross tax, refunded tax, and net tax payable by day and product',
  },
  'purchase-returns-by-category': {
    title: 'Purchase Returns by Category',
    description: 'Purchase return quantities and values grouped by category and supplier',
  },
  'sales-layaway': {
    title: 'Credit & Installments',
    description: 'Installment plans portfolio, period collections, and overdue balances',
  },
  'sales-hourly': {
    title: 'Hourly Sales',
    description: 'Sales, refunds, and order volume distributed across hours of the day',
  },
  'inventory-valuation': {
    title: 'Inventory Valuation',
    description: 'Current stock value across warehouses, categories, and products',
  },
  'inventory-movements': {
    title: 'Inventory Movements',
    description: 'Warehouse stock transfers and adjustments ledger',
  },
  'inventory-expiry': {
    title: 'Batch Expiry Report',
    description: 'Near-expiry and expired batches plus unbatched stock balances',
  },
  'low-stock': {
    title: 'Low Stock Alerts',
    description: 'Tracked items at or below reorder threshold or out of stock',
  },
  'raw-materials': {
    title: 'Raw Materials Reports',
    description: 'Stock levels, low-stock alerts, expiry, and raw material purchases',
  },
  'customers-aging': {
    title: 'Customer Receivables Aging',
    description: 'Open receivables and installment plans grouped by aging buckets',
  },
  'suppliers-aging': {
    title: 'Supplier Payables Aging',
    description: 'Supplier payables and open purchase invoices by due-date buckets',
  },
  'marketing-coupons': {
    title: 'Coupons Report',
    description: 'Active and reversed coupon redemptions and generated net sales',
  },
  'marketing-promotions': {
    title: 'Promotions Report',
    description: 'Promotional campaigns, usage history, and realized discounts',
  },
  'gift-cards': {
    title: 'Gift Cards Report',
    description: 'Issued gift cards, redemptions, and remaining balances',
  },
  treasury: {
    title: 'Treasury Report',
    description: 'Vault cash inflows, outflows, and current treasury balances',
  },
  expenses: {
    title: 'Expenses Report',
    description: 'Paid expenses and recorded liabilities by category, payment method, and day',
  },
  'profit-loss-operational': {
    title: 'Profit & Loss (Operational)',
    description: 'Operational income statement: revenue, COGS, labor, expenses, and period adjustments',
  },
  'budget-vs-actual': {
    title: 'Budget vs. Actual',
    description: 'Planned vs. actual variance across revenue, costs, and expenses',
  },
  dining: {
    title: 'Dining & Tables Report',
    description: 'Hall and table occupancy, turnover, and waiter performance',
  },
  delivery: {
    title: 'Delivery Report',
    description: 'Deliveries, fees, and driver COD collections by driver and status',
  },
  shifts: {
    title: 'Shift Performance',
    description: 'Shift sales, refunds, and cash drawer variances across registers',
  },
  'saved-reports': {
    title: 'Saved Reports',
    description: 'Previously saved custom report presets',
  },
  'partner-performance': {
    title: 'Partner Reports',
    description: 'Sales, expenses, and profit summary by period and branch',
  },
  'inventory-stock-counts': {
    title: 'Stock Counts Report',
    description: 'Physical stock count sessions and posting statuses',
  },
  'inventory-stock-adjustments': {
    title: 'Stock Adjustments Report',
    description: 'Inventory adjustments, valuation impact, and adjustment reasons',
  },
  'inventory-stock-transfers': {
    title: 'Stock Transfers Report',
    description: 'Inter-warehouse transfers, transit status, and shipping costs',
  },
  'inventory-warehouse-utilization': {
    title: 'Warehouse Utilization',
    description: 'Inventory valuation and SKU count per warehouse across branch scope',
  },
  'products-variants': {
    title: 'Product Variants',
    description: 'Product variants, attributes, SKUs, and price differentials',
  },
  'customers-loyalty': {
    title: 'Loyalty Points',
    description: 'Customer loyalty point transactions and top members',
  },
  'customers-wallet': {
    title: 'Customer Wallet Report',
    description: 'Customer wallet ledger entries with before and after balances',
  },
  'suppliers-payments': {
    title: 'Supplier Payments',
    description: 'Cash and bank supplier payments and credit allocations',
  },
  'supplier-cash-out': {
    title: 'Supplier Cash Outflows',
    description: 'Outgoing cash and bank disbursements to suppliers reconciled to financial accounts',
  },
  'suppliers-requisitions': {
    title: 'Purchase Requisitions',
    description: 'Internal purchase requisitions and approval statuses',
  },
  'dining-reservations': {
    title: 'Table Reservations',
    description: 'Dining table reservations and booking statuses',
  },
  'operations-driver-settlements': {
    title: 'Driver Settlements',
    description: 'Driver COD settlements, completed deliveries, and collection variances',
  },
  'operations-cash-drawer': {
    title: 'Cash Drawer Report',
    description: 'Cash drawer movements across multi-register and shared drawers',
  },
  'operations-kitchen-performance': {
    title: 'Kitchen Performance',
    description: 'Average preparation times in minutes and kitchen station throughput',
  },
  'operations-offline-sync': {
    title: 'Offline Synchronization',
    description: 'Offline order queue statuses, sync outcomes, and retry attempts',
  },
  'operations-device-sync-manifest': {
    title: 'POS Device Sync Health',
    description: 'Lagging POS devices and unsynchronized orders over the last 7 days',
  },
  'operations-drawer-reconciliation': {
    title: 'Drawer Reconciliation',
    description: 'Review unattributed cash sales and failed offline sync orders',
  },
  'operations-multi-register-rollout': {
    title: 'Multi-Register Readiness',
    description: 'Branch multi-register cutover readiness, drawer risks, and session attribution',
  },
  'expenses-detail': {
    title: 'Detailed Expenses Ledger',
    description: 'Line-by-line expense register with payment status, sources, and recurrence',
  },
  'financial-accounts': {
    title: 'Financial Accounts & Cash Flows',
    description: '20 unified financial reports: balances, collections, refunds, transfers, and cash flow',
  },
};

const REPORT_COPY_FR: Partial<Record<ReportId, HubCopy>> = {
  'sales-dashboard': {
    title: 'Tableau de bord des ventes',
    description: 'Revenus quotidiens, meilleurs produits, synthèse des ventes et rentabilité',
  },
  'sales-by-product': {
    title: 'Ventes par produit',
    description: 'Ventes, remboursements, chiffre d’affaires net et marge brute par produit',
  },
  'sales-product-detail': {
    title: 'Détail des ventes produit',
    description: 'Détail des lignes de vente et de retour pour un produit sélectionné',
  },
  'sales-by-category': {
    title: 'Ventes par catégorie',
    description: 'Ventes, remboursements et rentabilité regroupés par catégorie',
  },
  'sales-category-detail': {
    title: 'Détail des ventes par catégorie',
    description: 'Lignes de vente et rentabilité pour une catégorie sélectionnée',
  },
  'sales-refunds': {
    title: 'Rapport des remboursements',
    description: 'Synthèse et détail des retours par période, motif et produit',
  },
  'sales-returns-by-product': {
    title: 'Retours de vente par produit',
    description: 'Quantités et montants retournés regroupés par produit',
  },
  'purchase-returns-by-product': {
    title: 'Retours d’achat par produit',
    description: 'Retours fournisseurs regroupés par produit et fournisseur',
  },
  'sales-returns-by-category': {
    title: 'Retours de vente par catégorie',
    description: 'Quantités et valeurs des retours clients par catégorie',
  },
  'sales-tax': {
    title: 'Rapport de TVA et taxes',
    description: 'Taxe brute, taxe remboursée et taxe nette due par jour et produit',
  },
  'purchase-returns-by-category': {
    title: 'Retours d’achat par catégorie',
    description: 'Quantités et montants des retours d’achat par catégorie et fournisseur',
  },
  'sales-layaway': {
    title: 'Ventes à crédit et échéanciers',
    description: 'Plans de paiement échelonné, encaissements et échéances en retard',
  },
  'sales-hourly': {
    title: 'Ventes par heure',
    description: 'Répartition des ventes, retours et commandes par tranche horaire',
  },
  'inventory-valuation': {
    title: 'Valorisation des stocks',
    description: 'Valeur actuelle du stock par entrepôt, catégorie et produit',
  },
  'inventory-movements': {
    title: 'Mouvements de stock',
    description: 'Journal des transferts et ajustements entre entrepôts',
  },
  'inventory-expiry': {
    title: 'Rapport de péremption',
    description: 'Lots proches de l’expiration ou expirés et stocks sans lot',
  },
  'low-stock': {
    title: 'Alertes de stock faible',
    description: 'Articles suivis ayant atteint le seuil d’alerte ou en rupture',
  },
  'raw-materials': {
    title: 'Rapports matières premières',
    description: 'Niveaux de stock, alertes, péremption et achats de matières premières',
  },
  'customers-aging': {
    title: 'Balance âgée clients',
    description: 'Créances clients ouvertes et échéanciers par tranche de retard',
  },
  'suppliers-aging': {
    title: 'Balance âgée fournisseurs',
    description: 'Dettes fournisseurs et factures d’achat ouvertes par échéance',
  },
  'marketing-coupons': {
    title: 'Rapport des coupons',
    description: 'Utilisations actives et annulées des coupons et ventes nettes générées',
  },
  'marketing-promotions': {
    title: 'Rapport des promotions',
    description: 'Campagnes promotionnelles, historique d’utilisation et remises accordées',
  },
  'gift-cards': {
    title: 'Cartes cadeaux',
    description: 'Émissions, utilisations et soldes restants des cartes cadeaux',
  },
  treasury: {
    title: 'Rapport de trésorerie',
    description: 'Entrées et sorties des coffres et soldes actuels de trésorerie',
  },
  expenses: {
    title: 'Rapport des dépenses',
    description: 'Dépenses payées et engagements par catégorie, mode de paiement et jour',
  },
  'profit-loss-operational': {
    title: 'Compte de résultat opérationnel',
    description: 'Revenus, coût des ventes, main-d’œuvre, charges et ajustements de période',
  },
  'budget-vs-actual': {
    title: 'Budget vs Réel',
    description: 'Comparaison entre prévisions et réalisations des revenus, coûts et charges',
  },
  dining: {
    title: 'Rapport salle et tables',
    description: 'Occupation des tables et salles et performance des serveurs',
  },
  delivery: {
    title: 'Rapport de livraison',
    description: 'Livraisons, frais et encaissements livreurs (COD) par chauffeur et statut',
  },
  shifts: {
    title: 'Performance des services (Shifts)',
    description: 'Ventes par service, remboursements et écarts de caisse par tiroir',
  },
  'saved-reports': {
    title: 'Rapports enregistrés',
    description: 'Modèles de rapports personnalisés enregistrés',
  },
  'partner-performance': {
    title: 'Rapports partenaires',
    description: 'Synthèse des ventes, charges et bénéfices par période et succursale',
  },
  'inventory-stock-counts': {
    title: 'Inventaires physiques',
    description: 'Sessions de comptage d’inventaire et statuts de validation',
  },
  'inventory-stock-adjustments': {
    title: 'Ajustements de stock',
    description: 'Ajustements d’inventaire, impact financier et motifs',
  },
  'inventory-stock-transfers': {
    title: 'Transferts de stock',
    description: 'Transferts inter-entrepôts, statuts de transit et frais d’expédition',
  },
  'inventory-warehouse-utilization': {
    title: 'Utilisation des entrepôts',
    description: 'Valorisation du stock et nombre de références (SKU) par entrepôt',
  },
  'products-variants': {
    title: 'Variantes de produits',
    description: 'Variantes, attributs, références SKU et écarts de prix',
  },
  'customers-loyalty': {
    title: 'Points de fidélité',
    description: 'Mouvements de points de fidélité et meilleurs clients',
  },
  'customers-wallet': {
    title: 'Portefeuille clients',
    description: 'Transactions du portefeuille client avec soldes avant et après opération',
  },
  'suppliers-payments': {
    title: 'Paiements fournisseurs',
    description: 'Règlements fournisseurs et affectation des avoirs',
  },
  'supplier-cash-out': {
    title: 'Décaissements fournisseurs',
    description: 'Sorties espèces et bancaires vers les fournisseurs rapprochées des comptes financiers',
  },
  'suppliers-requisitions': {
    title: 'Demandes d’achat',
    description: 'Demandes d’approvisionnement internes et statuts d’approbation',
  },
  'dining-reservations': {
    title: 'Réservations de tables',
    description: 'Réservations de salle et statuts de confirmation',
  },
  'operations-driver-settlements': {
    title: 'Règlements livreurs',
    description: 'Règlements COD des livreurs, livraisons effectuées et écarts',
  },
  'operations-cash-drawer': {
    title: 'Mouvements de tiroir-caisse',
    description: 'Flux espèces à travers les tiroirs-caisses dédiés et partagés',
  },
  'operations-kitchen-performance': {
    title: 'Performance cuisine',
    description: 'Temps moyens de préparation en minutes et débit par poste cuisine',
  },
  'operations-offline-sync': {
    title: 'Synchronisation hors ligne',
    description: 'File d’attente hors ligne, statuts de synchronisation et tentatives',
  },
  'operations-device-sync-manifest': {
    title: 'État de synchro des terminaux POS',
    description: 'Terminaux en retard et commandes non synchronisées sur les 7 derniers jours',
  },
  'operations-drawer-reconciliation': {
    title: 'Rapprochement des tiroirs-caisses',
    description: 'Ventes espèces non attribuées et commandes hors ligne en échec',
  },
  'operations-multi-register-rollout': {
    title: 'Préparation multi-caisses',
    description: 'État de migration multi-caisses, risques tiroirs et attribution par succursale',
  },
  'expenses-detail': {
    title: 'Journal détaillé des dépenses',
    description: 'Registre détaillé des dépenses avec statut de paiement, source et récurrence',
  },
  'financial-accounts': {
    title: 'Comptes financiers et flux de trésorerie',
    description: '20 rapports financiers unifiés : soldes, encaissements, retours, transferts et trésorerie',
  },
};

export function localizeReportGroupTitle(groupId: ReportGroupId, fallbackTitle: string, language: AppLanguage): string {
  const entry = GROUP_TITLES[groupId];
  if (!entry) return fallbackTitle;
  return entry[language] ?? fallbackTitle;
}

export function localizeReportHubCopy(
  id: ReportId,
  fallbackTitle: string,
  fallbackDescription: string,
  language: AppLanguage,
): HubCopy {
  if (language === 'en') {
    return REPORT_COPY_EN[id] ?? { title: fallbackTitle, description: fallbackDescription };
  }
  if (language === 'fr') {
    return REPORT_COPY_FR[id] ?? REPORT_COPY_EN[id] ?? { title: fallbackTitle, description: fallbackDescription };
  }
  return { title: fallbackTitle, description: fallbackDescription };
}
