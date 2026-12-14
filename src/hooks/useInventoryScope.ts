import { useMemo } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useLocaleStore } from '@/store/localeStore';
import { hasPermission } from '@/utils/permissions';

export function useInventoryScope() {
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const language = useLocaleStore((s) => s.language);
  const isGlobalView = viewMode === 'global';

  return useMemo(() => {
    const canManageDirectory = hasPermission(user, 'manage_inventory') && isGlobalView;
    const canOperateDocuments = hasPermission(user, 'manage_inventory');
    const effectiveBranchId = !isGlobalView ? activeBranch?.id ?? null : null;
    const branchScopeHint =
      language === 'fr'
        ? 'Mode succursale : opérations et soldes filtrés sur la succursale active. Passez en vue globale pour gérer les entrepôts.'
        : language === 'en'
          ? 'Branch mode: operations and balances are scoped to the active branch. Switch to Global View to manage the warehouse directory.'
          : 'وضع الفرع: العمليات والعرض حسب الفرع النشط. لإدارة دليل المخازن انتقل إلى الوضع العام.';
    const globalScopeHint =
      language === 'fr'
        ? 'Vue globale : affichage et gestion des entrepôts sur toutes les succursales autorisées.'
        : language === 'en'
          ? 'Global View: viewing and managing warehouses across all authorized branches.'
          : 'الوضع العام: عرض وإدارة المخازن عبر كل الفروع المسموح بها.';
    const branchDirectoryHint =
      language === 'fr'
        ? 'Mode succursale : lecture seule des entrepôts. Passez en vue globale pour créer ou modifier.'
        : language === 'en'
          ? 'Branch mode: warehouse directory is read-only. Switch to Global View to add or edit warehouses.'
          : 'وضع الفرع: عرض المخازن فقط. للإضافة والتعديل انتقل إلى الوضع العام.';
    const scopeHint = isGlobalView ? globalScopeHint : branchScopeHint;
    const directoryReadOnlyHint = isGlobalView ? null : branchDirectoryHint;

    return {
      isGlobalView,
      isBranchView: !isGlobalView,
      effectiveBranchId,
      canManageDirectory,
      canOperateDocuments,
      scopeHint,
      directoryReadOnlyHint,
    };
  }, [user, isGlobalView, activeBranch?.id, language]);
}
