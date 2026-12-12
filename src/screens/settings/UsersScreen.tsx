import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { employeesAPI, type McpEmployee } from '@/api/employees';
import { settingsAPI } from '@/api/settings';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppButton, AppIcon, AppSegmentedControl, AppSelect } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { hasPermission } from '@/utils/permissions';
import { asText, money } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

const STATUS_OPTIONS = [
  { label: 'كل حالات التوظيف', value: '' },
  { label: 'نشط', value: 'active' },
  { label: 'في إجازة', value: 'on_leave' },
  { label: 'موقوف', value: 'suspended' },
  { label: 'منتهي الخدمة', value: 'terminated' },
];

const EMP_TYPE_OPTIONS = [
  { label: 'كل أنواع الأجر', value: '' },
  { label: 'راتب ثابت', value: 'salary' },
  { label: 'عمولة', value: 'commission' },
  { label: 'راتب + عمولة', value: 'hybrid' },
];

const LOGIN_OPTIONS = [
  { label: 'الكل', value: '' },
  { label: 'يمتلك دخول للنظام', value: '1' },
  { label: 'بدون دخول للنظام', value: '0' },
];

function empTypeLabel(type?: string | null): string {
  switch (type) {
    case 'salary': return 'راتب ثابت';
    case 'commission': return 'عمولة';
    case 'hybrid': return 'راتب + عمولة';
    default: return '';
  }
}

function empStatusLabel(status?: string | null, isActive?: boolean): string {
  if (!isActive) return 'معطل';
  switch (status) {
    case 'on_leave': return 'إجازة';
    case 'suspended': return 'موقوف';
    case 'terminated': return 'منتهي';
    case 'active': return 'نشط';
    default: return 'نشط';
  }
}

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الأقدم أولاً', value: 'created_at:asc' },
  { label: 'الاسم (أ-ي)', value: 'name:asc' },
  { label: 'الراتب (الأعلى)', value: 'base_salary:desc' },
];

export function UsersScreen({ navigation, route }: { navigation: any; route?: any }) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const canManageUsers = hasPermission(user, 'manage_users');
  const canManageEmployees = hasPermission(user, 'manage_employees');
  const canManage = canManageUsers || canManageEmployees;
  const canAttendance = hasPermission(user, 'manage_attendance');
  const canPayroll = hasPermission(user, ['view_payroll', 'manage_payroll']);
  const canAdjustments = hasPermission(user, 'manage_payroll_adjustments');

  const requestedTab = route?.params?.initialTab as 'employees' | 'users' | undefined;
  const [activeTab, setActiveTab] = useState<'employees' | 'users'>(() => {
    if (requestedTab === 'users' && canManageUsers) return 'users';
    if (!canManageEmployees && canManageUsers) return 'users';
    return 'employees';
  });

  useEffect(() => {
    if (requestedTab === 'users' && canManageUsers) setActiveTab('users');
    else if (requestedTab === 'employees') setActiveTab('employees');
  }, [canManageUsers, requestedTab]);

  const [query, setQuery] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('');
  const [employeeType, setEmployeeType] = useState('');
  const [canLoginFilter, setCanLoginFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [sortChoice, setSortChoice] = useState('created_at:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const debounced = useDebouncedValue(query);
  const params = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    if (activeTab === 'users') {
      return {
        per_page: 50,
        sort_by,
        sort_dir,
        ...(debounced ? { search: debounced } : {}),
        ...(viewMode === 'global' && branchFilter ? { branch_id: branchFilter } : {}),
      };
    }
    return {
      limit: 30,
      with_profile_only: true,
      sort_by,
      sort_dir,
      ...(debounced ? { term: debounced } : {}),
      ...(employmentStatus ? { employment_status: employmentStatus } : {}),
      ...(employeeType ? { employee_type: employeeType } : {}),
      ...(canLoginFilter !== '' ? { can_login: canLoginFilter === '1' } : {}),
      ...(viewMode === 'global' && branchFilter ? { branch_id: branchFilter } : {}),
    };
  }, [activeTab, branchFilter, canLoginFilter, debounced, employeeType, employmentStatus, sortChoice, viewMode]);

  const fetchRecords = useCallback(
    (p?: Record<string, unknown>) =>
      activeTab === 'users' ? settingsAPI.getUsers(p) : employeesAPI.list(p),
    [activeTab],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<McpEmployee & Record<string, unknown>>(
    fetchRecords as never,
    params,
  );
  useFocusRefresh(refresh);

  const filterCount = [
    activeTab === 'employees' ? employmentStatus : '',
    activeTab === 'employees' ? employeeType : '',
    activeTab === 'employees' ? canLoginFilter : '',
    viewMode === 'global' ? branchFilter : '',
    sortChoice !== 'created_at:desc' ? sortChoice : '',
  ].filter(Boolean).length;

  const clearFilters = () => {
    setQuery('');
    setEmploymentStatus('');
    setEmployeeType('');
    setCanLoginFilter('');
    setBranchFilter('');
    setSortChoice('created_at:desc');
  };

  const isUsersTab = activeTab === 'users';
  const canCreateCurrent = isUsersTab ? canManageUsers : canManage;

  const translateRoleLabel = (slug: string) => {
    const key = `labels.roles.${slug}`;
    return slug && i18n.exists(key) ? String(t(key)) : slug;
  };

  const activeCount = useMemo(
    () =>
      items.filter(
        (item) =>
          item.active !== false &&
          item.is_active !== 0 &&
          item.is_active !== false &&
          item.approved !== 0,
      ).length,
    [items],
  );
  const loginOrGlobalCount = useMemo(
    () =>
      isUsersTab
        ? items.filter((item) => item.has_global_view || item.can_use_global_view).length
        : items.filter((item) => item.can_login).length,
    [isUsersTab, items],
  );

  return (
    <ListScreenLayout
      title={isUsersTab ? 'حسابات المستخدمين والصلاحيات' : 'الموظفون والموارد البشرية'}
      subtitle={
        isUsersTab
          ? 'حسابات الدخول للنظام، الأدوار المتعددة، الفرع الافتراضي والعرض العام'
          : canManage
            ? 'ملفات الموظفين، الرواتب، الدوام، الفروع وصلاحيات الدخول'
            : 'عرض الموظفين'
      }
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث بالاسم أو البريد أو الهاتف..."
      onRefresh={refresh}
      refreshing={refreshing}
      fab={
        canCreateCurrent
          ? {
              onPress: () => navigation.navigate('UserForm', { mode: isUsersTab ? 'user' : 'employee' }),
              label: isUsersTab ? 'مستخدم جديد' : 'موظف جديد',
            }
          : undefined
      }
      filters={
        <View style={{ gap: spacing.xs }}>
          {canManageUsers && canManageEmployees ? (
            <AppSegmentedControl
              value={activeTab}
              onChange={(val) => setActiveTab(val as 'employees' | 'users')}
              options={[
                { value: 'employees', label: 'ملفات الموظفين (HR)' },
                { value: 'users', label: 'مستخدمو النظام' },
              ]}
            />
          ) : null}
          <View style={styles.actions}>
            {canManageUsers ? <AppButton title="الأدوار" size="sm" leftIcon="admin-panel-settings" variant="secondary" onPress={() => navigation.navigate('Roles')} /> : null}
            {canAttendance ? <AppButton title="حضور اليوم" size="sm" leftIcon="today" variant="secondary" onPress={() => navigation.navigate('AttendanceToday')} /> : null}
            {canAttendance ? <AppButton title="سجلات الحضور" size="sm" leftIcon="event-note" variant="secondary" onPress={() => navigation.navigate('AttendanceRecords')} /> : null}
            {canAdjustments ? <AppButton title="التعديلات المالية" size="sm" leftIcon="tune" variant="secondary" onPress={() => navigation.navigate('PayrollAdjustments')} /> : null}
            {canPayroll ? <AppButton title="مسيرات الرواتب" size="sm" leftIcon="payments" variant="secondary" onPress={() => navigation.navigate('PayrollRuns')} /> : null}
          </View>
        </View>
      }
      hero={{
        eyebrow: isUsersTab ? 'الأمان والصلاحيات' : 'الموارد البشرية',
        title: isUsersTab ? 'مستخدمو النظام والأدوار' : 'الموظفون وملفات العمل',
        subtitle: isUsersTab
          ? 'إدارة حسابات الدخول، الأدوار المتعددة، الفروع المسموحة، والعرض العام بدون إنشاء ملفات رواتب وهمية.'
          : 'إدارة ملفات العمل، الرواتب، أيام الدوام، والدخول للنظام.',
        compact: true,
        stats: [
          { label: isUsersTab ? 'المستخدمون' : 'الموظفون', value: items.length },
          { label: 'نشط', value: activeCount, tone: 'success' },
          { label: isUsersTab ? 'عرض عام' : 'يمتلك دخول', value: loginOrGlobalCount },
        ],
        actions: (
          <View style={styles.actions}>
            {canCreateCurrent ? (
              <AppButton
                title={isUsersTab ? 'مستخدم جديد' : 'موظف جديد'}
                leftIcon="add"
                size="sm"
                onPress={() => navigation.navigate('UserForm', { mode: isUsersTab ? 'user' : 'employee' })}
              />
            ) : null}
            <AppButton
              title={filterCount > 0 ? `تصفية (${filterCount})` : 'تصفية'}
              leftIcon="filter-list"
              size="sm"
              variant={filterCount > 0 ? 'primary' : 'secondary'}
              onPress={() => setFiltersOpen(true)}
            />
          </View>
        ),
      }}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle={isUsersTab ? 'لا يوجد مستخدمون' : 'لا يوجد موظفون'}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item, index }) => {
          const isActive =
            item.active !== false &&
            item.is_active !== 0 &&
            item.is_active !== false &&
            item.approved !== 0;

          if (isUsersTab) {
            const rawRoles = Array.isArray(item.roles)
              ? item.roles.map((r: unknown) =>
                  typeof r === 'string' ? r : String((r as { name?: string })?.name ?? ''),
                ).filter(Boolean)
              : item.user_type
                ? [String(item.user_type)]
                : [];
            const roleLabels = rawRoles.map(translateRoleLabel).join(' + ') || 'مستخدم';
            const assignedBranches = Array.isArray(item.branch_ids)
              ? item.branch_ids
              : Array.isArray(item.branches)
                ? (item.branches as { id?: string }[]).map((b) => String(b.id ?? ''))
                : [];
            const branchSummary =
              assignedBranches.length === 0
                ? 'كل الفروع'
                : `${assignedBranches.length} فرع`;
            const globalTag = item.has_global_view || item.can_use_global_view ? 'العرض العام مفعّل' : null;
            const emailStr = asText(item.email, '');
            const phoneStr = asText(item.phone, '');
            return (
              <EntityRow
                fallback={(
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isActive ? c.softInfo : c.softDanger,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: isActive ? c.softInfoBorder : c.softDangerBorder,
                    }}
                  >
                    <AppIcon
                      name="person-outline"
                      size={18}
                      color={isActive ? c.info : c.danger}
                    />
                  </View>
                )}
                primary={asText(item.name)}
                secondary={[
                  emailStr ? `\u2066${emailStr}\u2069` : '',
                  phoneStr ? `\u2066${phoneStr}\u2069` : '',
                ].filter(Boolean).join('\u200F · \u200F') || undefined}
                meta={[`الأدوار: ${roleLabels}`, branchSummary, globalTag].filter(Boolean).join('\u200F · \u200F')}
                badgeLabel={isActive ? 'نشط' : 'معطل'}
                badgeTone={isActive ? 'success' : 'danger'}
                showDivider={index < items.length - 1}
                onPress={() => navigation.navigate('UserForm', { id: Number(item.id), mode: 'user' })}
              />
            );
          }

          const comp = [
            empTypeLabel(item.employee_type),
            Number(item.base_salary ?? 0) > 0 ? `راتب ${money(item.base_salary)}` : null,
            Number(item.commission ?? item.commission_rate ?? 0) > 0 ? `عمولة ${item.commission ?? item.commission_rate}%` : null,
          ].filter(Boolean).join('\u200F · \u200F');
          const contactVal = asText(item.phone || item.email, '');
          const secondary = [
            item.job_title,
            item.department,
            contactVal ? `\u2066${contactVal}\u2069` : '',
          ].filter(Boolean).join('\u200F · \u200F');
          const roleSlug = String(item.user_type ?? '').trim();
          const roleLabel = roleSlug ? translateRoleLabel(roleSlug) : 'مستخدم';
          const meta = [
            item.can_login ? `دخول: ${roleLabel}` : 'بدون دخول للنظام',
            comp || null,
          ].filter(Boolean).join('\u200F · \u200F');
          const badEmp = !isActive || item.employment_status === 'terminated';
          return (
            <EntityRow
              fallback={(
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: radius.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: badEmp ? c.softDanger : c.softSuccess,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: badEmp ? c.softDangerBorder : c.softSuccessBorder,
                  }}
                >
                  <AppIcon
                    name="badge"
                    size={18}
                    color={badEmp ? c.danger : c.success}
                  />
                </View>
              )}
              primary={asText(item.name)}
              secondary={secondary || undefined}
              meta={meta}
              badgeLabel={empStatusLabel(item.employment_status, isActive)}
              badgeTone={badEmp ? 'danger' : item.employment_status === 'active' || !item.employment_status ? 'success' : 'warning'}
              showDivider={index < items.length - 1}
              onPress={() => navigation.navigate('UserForm', { id: Number(item.id), mode: 'employee' })}
            />
          );
        }}
      />

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={isUsersTab ? 'تصفية المستخدمين' : 'تصفية الموظفين'}
        size="form"
        footer={(
          <View style={styles.actions}>
            <AppButton title="مسح الفلاتر" variant="secondary" onPress={clearFilters} style={{ flex: 1 }} />
            <AppButton title="تطبيق" onPress={() => setFiltersOpen(false)} style={{ flex: 2 }} />
          </View>
        )}
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          {!isUsersTab ? (
            <>
              <AppSelect label="حالة التوظيف" value={employmentStatus} options={STATUS_OPTIONS} onChange={setEmploymentStatus} />
              <AppSelect label="نظام الأجر" value={employeeType} options={EMP_TYPE_OPTIONS} onChange={setEmployeeType} />
              <AppSelect label="دخول النظام" value={canLoginFilter} options={LOGIN_OPTIONS} onChange={setCanLoginFilter} />
            </>
          ) : null}
          <AppSelect label="الترتيب" value={sortChoice} options={SORT_OPTIONS} onChange={setSortChoice} />
          {viewMode === 'global' ? (
            <AppSelect
              label="الفرع"
              value={branchFilter}
              options={[
                { label: 'كل الفروع', value: '' },
                ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
              ]}
              onChange={setBranchFilter}
            />
          ) : null}
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = {
  actions: {
    ...flexRow,
    flexWrap: 'wrap' as const,
    gap: spacing.xs,
  },
};
