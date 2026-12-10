import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { employeesAPI, type McpEmployee } from '@/api/employees';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppButton, AppSelect } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { hasPermission } from '@/utils/permissions';
import { asText, money } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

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

export function UsersScreen({ navigation }: { navigation: any }) {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const canManage = hasPermission(user, ['manage_users', 'manage_employees']);
  const canManageUsers = hasPermission(user, 'manage_users');
  const canAttendance = hasPermission(user, 'manage_attendance');
  const canPayroll = hasPermission(user, ['view_payroll', 'manage_payroll']);
  const canAdjustments = hasPermission(user, 'manage_payroll_adjustments');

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
    return {
      limit: 30,
      sort_by,
      sort_dir,
      ...(debounced ? { term: debounced } : {}),
      ...(employmentStatus ? { employment_status: employmentStatus } : {}),
      ...(employeeType ? { employee_type: employeeType } : {}),
      ...(canLoginFilter !== '' ? { can_login: canLoginFilter === '1' } : {}),
      ...(viewMode === 'global' && branchFilter ? { branch_id: branchFilter } : {}),
    };
  }, [branchFilter, canLoginFilter, debounced, employeeType, employmentStatus, sortChoice, viewMode]);

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<McpEmployee & Record<string, unknown>>(
    employeesAPI.list as never,
    params,
  );
  useFocusRefresh(refresh);

  const filterCount = [
    employmentStatus,
    employeeType,
    canLoginFilter,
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

  return (
    <ListScreenLayout
      title="الموظفون والصلاحيات"
      subtitle={canManage ? 'ملفات الموظفين، الرواتب، الفروع وصلاحيات الدخول' : 'عرض الموظفين'}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث بالاسم أو البريد أو الهاتف..."
      onRefresh={refresh}
      refreshing={refreshing}
      fab={canManage ? { onPress: () => navigation.navigate('UserForm', {}), label: 'موظف جديد' } : undefined}
      filters={
        <View style={styles.actions}>
          {canManageUsers ? <AppButton title="الأدوار" size="sm" variant="outline" onPress={() => navigation.navigate('Roles')} /> : null}
          {canAttendance ? <AppButton title="حضور اليوم" size="sm" variant="outline" onPress={() => navigation.navigate('AttendanceToday')} /> : null}
          {canAttendance ? <AppButton title="سجلات الحضور" size="sm" variant="outline" onPress={() => navigation.navigate('AttendanceRecords')} /> : null}
          {canAdjustments ? <AppButton title="التعديلات المالية" size="sm" variant="outline" onPress={() => navigation.navigate('PayrollAdjustments')} /> : null}
          {canPayroll ? <AppButton title="مسيرات الرواتب" size="sm" variant="outline" onPress={() => navigation.navigate('PayrollRuns')} /> : null}
        </View>
      }
      hero={{
        eyebrow: 'الموارد البشرية',
        title: 'الموظفون والمستخدمون',
        subtitle: 'إدارة ملفات العمل، الرواتب، الدخول للنظام، والأدوار.',
        compact: true,
        stats: [{ label: 'الموظفون', value: items.length }],
        actions: (
          <View style={styles.actions}>
            {canManage ? <AppButton title="+ موظف جديد" size="sm" onPress={() => navigation.navigate('UserForm', {})} /> : null}
            <AppButton
              title={filterCount > 0 ? `تصفية (${filterCount})` : 'تصفية'}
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
        emptyTitle="لا يوجد موظفون"
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item, index }) => {
          const isActive = item.is_active !== 0 && item.is_active !== false && item.approved !== 0;
          const comp = [
            empTypeLabel(item.employee_type),
            Number(item.base_salary ?? 0) > 0 ? `راتب ${money(item.base_salary)}` : null,
            Number(item.commission ?? item.commission_rate ?? 0) > 0 ? `عمولة ${item.commission ?? item.commission_rate}%` : null,
          ].filter(Boolean).join(' · ');
          const secondary = [
            item.job_title,
            item.department,
            asText(item.phone || item.email, ''),
          ].filter(Boolean).join(' · ');
          const roleSlug = String(item.user_type ?? '').trim();
          const roleKey = `labels.roles.${roleSlug}`;
          const roleLabel =
            roleSlug && i18n.exists(roleKey) ? String(t(roleKey)) : roleSlug || 'مستخدم';
          const meta = [
            item.can_login ? `دخول: ${roleLabel}` : 'بدون دخول للنظام',
            comp || null,
          ].filter(Boolean).join(' · ');
          return (
            <EntityRow
              primary={asText(item.name)}
              secondary={secondary || undefined}
              meta={meta}
              badgeLabel={empStatusLabel(item.employment_status, isActive)}
              badgeTone={!isActive || item.employment_status === 'terminated' ? 'danger' : item.employment_status === 'active' || !item.employment_status ? 'success' : 'warning'}
              showDivider={index < items.length - 1}
              onPress={() => navigation.navigate('UserForm', { id: Number(item.id) })}
            />
          );
        }}
      />

      <AppBottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="تصفية الموظفين" size="form">
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          <AppSelect label="حالة التوظيف" value={employmentStatus} options={STATUS_OPTIONS} onChange={setEmploymentStatus} />
          <AppSelect label="نظام الأجر" value={employeeType} options={EMP_TYPE_OPTIONS} onChange={setEmployeeType} />
          <AppSelect label="دخول النظام" value={canLoginFilter} options={LOGIN_OPTIONS} onChange={setCanLoginFilter} />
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
          <View style={styles.actions}>
            <AppButton title="مسح الفلاتر" variant="outline" onPress={clearFilters} style={{ flex: 1 }} />
            <AppButton title="تطبيق" onPress={() => setFiltersOpen(false)} style={{ flex: 1 }} />
          </View>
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
