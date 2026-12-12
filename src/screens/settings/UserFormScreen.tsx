import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { employeesAPI } from '@/api/employees';
import { settingsAPI } from '@/api/settings';
import { AppBottomSheet, FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { AppBanner, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppAmountInput, AppBadge, AppButton, AppChip, AppDatePicker, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { hasPermission } from '@/utils/permissions';
import { extractArray } from '@/utils/data';
import { normalizeYmd } from '@/utils/dateLocal';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { flexRow, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { SelectOption } from '@/components/ui/AppSelect';

const EMP_TYPE_OPTIONS: SelectOption[] = [
  { label: 'راتب ثابت', value: 'salary' },
  { label: 'عمولة فقط', value: 'commission' },
  { label: 'راتب + عمولة', value: 'hybrid' },
];

const EMP_STATUS_OPTIONS: SelectOption[] = [
  { label: 'نشط', value: 'active' },
  { label: 'في إجازة', value: 'on_leave' },
  { label: 'موقوف', value: 'suspended' },
  { label: 'منتهي الخدمة', value: 'terminated' },
];

const WORK_DAY_OPTIONS: { day: number; label: string }[] = [
  { day: 0, label: 'الأحد' },
  { day: 1, label: 'الإثنين' },
  { day: 2, label: 'الثلاثاء' },
  { day: 3, label: 'الأربعاء' },
  { day: 4, label: 'الخميس' },
  { day: 5, label: 'الجمعة' },
  { day: 6, label: 'السبت' },
];

const DEFAULT_WORK_DAYS = [0, 1, 2, 3, 4, 6];

const HH_MM_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function UserFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const { width } = useWindowDimensions();
  const wideRow = width >= 640;
  const id = route.params?.id as number | undefined;
  const routeMode = (route.params?.mode as 'employee' | 'user' | undefined) ?? 'employee';
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canManageUsers = hasPermission(user, 'manage_users');
  const canManageEmployees = hasPermission(user, 'manage_employees');
  const canManage = canManageUsers || canManageEmployees;
  const toast = useToast();

  const [loading, setLoading] = useState(Boolean(id));
  const [hasHrProfile, setHasHrProfile] = useState<boolean>(routeMode !== 'user');
  const [loadedHadHrProfile, setLoadedHadHrProfile] = useState<boolean>(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('active');
  const [hireDate, setHireDate] = useState('');
  const [terminationDate, setTerminationDate] = useState('');

  const [branchIds, setBranchIds] = useState<string[]>(
    !id && viewMode === 'branch' && activeBranch?.id ? [String(activeBranch.id)] : [],
  );
  const [currentBranchId, setCurrentBranchId] = useState<string>(
    !id && activeBranch?.id ? String(activeBranch.id) : '',
  );
  const [hasGlobalView, setHasGlobalView] = useState<boolean>(false);

  const [employeeType, setEmployeeType] = useState('salary');
  const [baseSalary, setBaseSalary] = useState('');
  const [commission, setCommission] = useState('');
  const [bankTransfer, setBankTransfer] = useState('');

  const [workDays, setWorkDays] = useState<number[]>(DEFAULT_WORK_DAYS);
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [lateGrace, setLateGrace] = useState('15');
  const [lateDeduction, setLateDeduction] = useState('');
  const [absenceDeduction, setAbsenceDeduction] = useState('');

  const [canLogin, setCanLogin] = useState(routeMode === 'user');
  const [initialCanLogin, setInitialCanLogin] = useState(false);
  const [password, setPassword] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['cashier']);
  const [isActive, setIsActive] = useState(true);
  const [roleOptions, setRoleOptions] = useState<SelectOption[]>([]);

  const translateRoleSlug = useCallback(
    (slug: string, fallback?: string | null) => {
      const key = `labels.roles.${slug}`;
      if (slug && i18n.exists(key)) {
        const val = String(t(key));
        if (val && val !== key) return val;
      }
      return fallback?.trim() || slug;
    },
    [i18n, t],
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [blockConfirm, setBlockConfirm] = useState(false);
  const [passwordSheetOpen, setPasswordSheetOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(Boolean(id));
    try {
      const [rolesRes, emp, usersRes] = await Promise.all([
        canManageUsers ? settingsAPI.getRoles().catch(() => null) : Promise.resolve(null),
        id ? employeesAPI.get(id).catch(() => null) : Promise.resolve(null),
        id && canManageUsers ? settingsAPI.getUsers({ per_page: 200 }).catch(() => null) : Promise.resolve(null),
      ]);
      if (rolesRes) {
        const list = extractArray<Record<string, unknown>>(rolesRes);
        setRoleOptions(
          list.map((r) => {
            const slug = String(r.name ?? r.slug ?? r.id ?? '');
            const rawLabel = typeof r.label === 'string' && r.label.trim() ? r.label.trim() : null;
            return {
              label: translateRoleSlug(slug, rawLabel),
              value: slug,
            };
          }),
        );
      }

      const matchedUser =
        id && usersRes
          ? extractArray<Record<string, unknown>>(usersRes).find((u) => Number(u.id) === Number(id)) ?? null
          : null;

      if (emp || matchedUser) {
        const hadProfile = Boolean(emp?.has_profile);
        setLoadedHadHrProfile(hadProfile);
        setHasHrProfile(routeMode === 'user' ? hadProfile : hadProfile || routeMode === 'employee');

        setName(String(matchedUser?.name ?? emp?.name ?? ''));
        setEmail(String(matchedUser?.email ?? emp?.email ?? ''));
        setPhone(String(matchedUser?.phone ?? emp?.phone ?? ''));

        const loadedBranches = Array.isArray(matchedUser?.branch_ids)
          ? (matchedUser!.branch_ids as unknown[]).map(String)
          : Array.isArray((matchedUser as { branches?: { id?: string }[] } | null)?.branches)
            ? ((matchedUser as { branches: { id?: string }[] }).branches.map((b) => String(b.id ?? '')).filter(Boolean))
            : Array.isArray(emp?.branch_ids)
              ? emp!.branch_ids.map(String)
              : [];
        setBranchIds(loadedBranches);

        const loadedCurrentBranch =
          matchedUser?.current_branch_id != null
            ? String(matchedUser.current_branch_id)
            : (matchedUser?.current_branch as { id?: string } | undefined)?.id
              ? String((matchedUser!.current_branch as { id: string }).id)
              : loadedBranches[0] ?? '';
        setCurrentBranchId(loadedCurrentBranch);
        setHasGlobalView(Boolean(matchedUser?.has_global_view));

        const rawUserRoles = Array.isArray(matchedUser?.roles)
          ? (matchedUser!.roles as unknown[])
              .map((r) => (typeof r === 'string' ? r : String((r as { name?: string })?.name ?? '')))
              .filter(Boolean)
          : Array.isArray(emp?.roles) && emp!.roles.length > 0
            ? emp!.roles.map(String)
            : emp?.user_type
              ? [String(emp.user_type)]
              : ['cashier'];
        setSelectedRoles(rawUserRoles.length > 0 ? rawUserRoles : ['cashier']);

        const empCanLogin =
          matchedUser?.can_login !== undefined
            ? Boolean(matchedUser.can_login)
            : emp
              ? Boolean(emp.can_login)
              : true;
        setCanLogin(empCanLogin);
        setInitialCanLogin(empCanLogin);

        const activeFlag =
          matchedUser?.active !== undefined
            ? Boolean(matchedUser.active)
            : emp
              ? emp.is_active !== 0 && emp.is_active !== false && emp.approved !== 0
              : true;
        setIsActive(activeFlag);

        if (emp) {
          setJobTitle(String(emp.job_title ?? ''));
          setDepartment(String(emp.department ?? ''));
          setEmploymentStatus(String(emp.employment_status ?? 'active'));
          setHireDate(normalizeYmd(emp.hire_date ? String(emp.hire_date) : ''));
          setTerminationDate(normalizeYmd(emp.termination_date ? String(emp.termination_date) : ''));
          setEmployeeType(String(emp.employee_type ?? 'salary'));
          setBaseSalary(emp.base_salary != null ? String(emp.base_salary) : '');
          setCommission((emp.commission ?? emp.commission_rate) != null ? String(emp.commission ?? emp.commission_rate) : '');
          setBankTransfer(emp.bank_transfer != null ? String(emp.bank_transfer) : '');
          if (Array.isArray(emp.work_days) && emp.work_days.length > 0) {
            const parsedDays = emp.work_days.map((d) => Number(d)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
            if (parsedDays.length > 0) setWorkDays(parsedDays);
          }
          setShiftStart(emp.shift_start ? String(emp.shift_start).slice(0, 5) : '09:00');
          setShiftEnd(emp.shift_end ? String(emp.shift_end).slice(0, 5) : '17:00');
          setLateGrace(emp.late_grace_minutes != null ? String(emp.late_grace_minutes) : '15');
          setLateDeduction(emp.late_deduction_per_minute != null ? String(emp.late_deduction_per_minute) : '');
          setAbsenceDeduction(emp.absence_deduction_amount != null ? String(emp.absence_deduction_amount) : '');
        }
      }
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [canManageUsers, id, routeMode, translateRoleSlug]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleBranch = (bId: string) => {
    setBranchIds((prev) => {
      const next = prev.includes(bId) ? prev.filter((item) => item !== bId) : [...prev, bId];
      if (currentBranchId && !next.includes(currentBranchId)) {
        setCurrentBranchId(next[0] ?? '');
      } else if (!currentBranchId && next.length === 1) {
        setCurrentBranchId(next[0]);
      }
      return next;
    });
  };

  const toggleRole = (slug: string) => {
    setSelectedRoles((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 1 ? prev.filter((r) => r !== slug) : prev;
      }
      return [...prev, slug];
    });
  };

  const toggleWorkDay = (day: number) => {
    setWorkDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const roleChoices = useMemo(
    () => (roleOptions.length > 0 ? roleOptions : [{ label: translateRoleSlug('cashier', 'كاشير'), value: 'cashier' }]),
    [roleOptions, translateRoleSlug],
  );

  const canEnableGlobalView =
    branchIds.length >= 2 ||
    branchIds.length === 0 ||
    selectedRoles.includes('branch_manager') ||
    selectedRoles.includes('Super Admin') ||
    selectedRoles.includes('owner');

  const currentBranchOptions = useMemo<SelectOption[]>(() => {
    const pool = branchIds.length > 0 ? branches.filter((b) => branchIds.includes(String(b.id))) : branches;
    return [
      { label: '— بدون فرع افتراضي —', value: '' },
      ...pool.map((b) => ({ label: b.name, value: String(b.id) })),
    ];
  }, [branchIds, branches]);

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لإدارة الموظفين والمستخدمين.');
      return;
    }
    if (!hasHrProfile && !canManageUsers) {
      setError('يتطلب حفظ حساب مستخدم نظام بدون ملف موارد بشرية صلاحية إدارة المستخدمين.');
      return;
    }
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setError('أدخل الاسم والبريد الإلكتروني ورقم الهاتف.');
      return;
    }
    if ((viewMode === 'branch' || (hasHrProfile && Boolean(id))) && branchIds.length === 0) {
      setError('اختر فرعاً واحداً على الأقل للموظف.');
      return;
    }
    const effectiveCanLogin = !hasHrProfile ? true : canLogin;
    const mustProvidePassword =
      (!id && effectiveCanLogin) || (Boolean(id) && !initialCanLogin && effectiveCanLogin);
    if (mustProvidePassword && password.trim().length < 6) {
      setError('أدخل كلمة مرور من 6 أحرف على الأقل عند تفعيل الدخول للنظام.');
      return;
    }
    if (password.trim().length > 0 && password.trim().length < 6) {
      setError('كلمة المرور يجب أن لا تقل عن 6 أحرف.');
      return;
    }
    if (effectiveCanLogin && selectedRoles.length === 0) {
      setError('اختر دوراً وظيفياً واحداً على الأقل.');
      return;
    }
    const normStart = shiftStart.trim();
    const normEnd = shiftEnd.trim();
    if (hasHrProfile && ((normStart && !HH_MM_RE.test(normStart)) || (normEnd && !HH_MM_RE.test(normEnd)))) {
      setError('أدخل وقت الدوام بصيغة HH:mm (مثال: 09:00 و 17:00).');
      return;
    }

    const effectiveCurrentBranch =
      currentBranchId && (branchIds.length === 0 || branchIds.includes(currentBranchId))
        ? currentBranchId
        : branchIds[0] ?? null;
    const effectiveGlobalView = canEnableGlobalView ? hasGlobalView : false;

    setBusy(true);
    setError(null);
    try {
      if (!hasHrProfile) {
        const userPayload: Record<string, unknown> = {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          active: isActive,
          roles: selectedRoles,
          branch_ids: branchIds,
          current_branch_id: effectiveCurrentBranch,
          has_global_view: effectiveGlobalView,
          ...(password.trim() ? { password: password.trim() } : {}),
        };
        if (id) {
          await settingsAPI.updateUser(id, userPayload);
        } else {
          await settingsAPI.createUser(userPayload);
        }
        toast.success(id ? 'تم تحديث بيانات المستخدم وصلاحياته' : 'تم إنشاء المستخدم بنجاح');
        void hapticSuccess();
        navigation.goBack();
        return;
      }

      const primaryRole = selectedRoles[0] || 'cashier';
      const basePayload: Record<string, unknown> = {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        can_login: effectiveCanLogin,
        is_active: isActive,
        employee_type: employeeType,
        base_salary: baseSalary.trim() ? Number(baseSalary) : 0,
        commission: commission.trim() ? Number(commission) : 0,
        commission_rate: commission.trim() ? Number(commission) : 0,
        bank_transfer: bankTransfer.trim() ? Number(bankTransfer) : 0,
        employment_status: employmentStatus,
        job_title: jobTitle.trim() || null,
        department: department.trim() || null,
        hire_date: hireDate.trim() || null,
        termination_date: terminationDate.trim() ? terminationDate.trim() : null,
        ...(branchIds.length > 0 || !id ? { branch_ids: branchIds } : {}),
        work_days: workDays,
        shift_start: normStart ? normStart.slice(0, 5) : null,
        shift_end: normEnd ? normEnd.slice(0, 5) : null,
        late_grace_minutes: lateGrace.trim() ? Number(lateGrace) : 0,
        late_deduction_per_minute: lateDeduction.trim() ? Number(lateDeduction) : 0,
        absence_deduction_amount: absenceDeduction.trim() ? Number(absenceDeduction) : 0,
        ...(effectiveCanLogin && primaryRole ? { user_type: primaryRole } : {}),
        ...(password.trim() ? { password: password.trim() } : {}),
      };

      let savedUserId = id;
      if (id) {
        await employeesAPI.update(id, basePayload);
      } else {
        const createdRes = await employeesAPI.create(basePayload);
        const createdId = Number((createdRes as unknown as { data?: { id?: number } })?.data?.id ?? 0);
        if (createdId > 0) savedUserId = createdId;
      }

      if (savedUserId && canManageUsers) {
        await settingsAPI.updateUser(savedUserId, {
          phone: phone.trim(),
          active: isActive,
          branch_ids: branchIds,
          current_branch_id: effectiveCurrentBranch,
          has_global_view: effectiveGlobalView,
          ...(effectiveCanLogin && selectedRoles.length > 0 ? { roles: selectedRoles } : {}),
        });
      }

      toast.success(id ? 'تم تحديث بيانات الموظف' : 'تم إنشاء الموظف بنجاح');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const toggleBlock = async () => {
    if (!id || !canManage) return;
    setBusy(true);
    try {
      if (!hasHrProfile && canManageUsers) {
        await settingsAPI.updateUser(id, { active: !isActive });
      } else {
        await employeesAPI.block(id);
      }
      toast.success(isActive ? 'تم حظر/تعطيل الحساب' : 'تم تفعيل الحساب');
      setBlockConfirm(false);
      await loadData();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const submitPasswordChange = async () => {
    if (!id || newPassword.trim().length < 6) {
      toast.error('كلمة المرور يجب أن لا تقل عن 6 أحرف.');
      return;
    }
    setPasswordBusy(true);
    try {
      if (!hasHrProfile && canManageUsers) {
        await settingsAPI.updateUser(id, { password: newPassword.trim() });
      } else {
        await employeesAPI.updatePassword({ employee_id: id, password: newPassword.trim() });
      }
      toast.success('تم تغيير كلمة المرور بنجاح');
      setPasswordSheetOpen(false);
      setNewPassword('');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setPasswordBusy(false);
    }
  };

  const remove = async () => {
    if (!id || !canManageUsers) return;
    setBusy(true);
    try {
      await settingsAPI.deleteUser(id);
      toast.success('تم حذف المستخدم');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
      setDeleteConfirm(false);
    }
  };

  if (!canManage && !id) {
    return (
      <FormScreenLayout title="موظف" onBack={navigation.goBack}>
        <AppErrorState message="ليس لديك صلاحية لإدارة الموظفين والمستخدمين." />
      </FormScreenLayout>
    );
  }

  if (loading) {
    return (
      <FormScreenLayout title="بيانات المستخدم / الموظف" onBack={navigation.goBack}>
        <AppLoadingState />
      </FormScreenLayout>
    );
  }

  const screenTitle = id
    ? hasHrProfile
      ? 'تعديل ملف موظف'
      : 'تعديل مستخدم نظام'
    : hasHrProfile
      ? 'موظف جديد'
      : 'مستخدم نظام جديد';

  return (
    <FormScreenLayout
      title={screenTitle}
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      cancelLabel="إلغاء"
      onSave={canManage ? () => void save() : undefined}
      saveLoading={busy}
      onDelete={id && canManageUsers ? () => setDeleteConfirm(true) : undefined}
      heroTitle={name.trim() || (hasHrProfile ? 'ملف موظف جديد' : 'مستخدم نظام جديد')}
      heroSubtitle={
        [
          email.trim() ? `\u2066${email.trim()}\u2069` : null,
          hasHrProfile && jobTitle.trim() ? jobTitle.trim() : null,
        ].filter(Boolean).join('\u200F · \u200F') ||
        (hasHrProfile ? 'إعداد ملف الموارد البشرية، الدوام، والراتب' : 'إعداد حساب الدخول، الفروع، والأدوار')
      }
      heroBadge={<AppBadge label={isActive ? 'نشط' : 'معطل'} tone={isActive ? 'success' : 'danger'} />}
    >
      {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}

      <FormSection title="البيانات الأساسية" icon="person">
        <View style={wideRow ? styles.twoColRow : styles.oneColRow}>
          <View style={wideRow ? styles.col : undefined}>
            <AppInput label="الاسم *" value={name} onChangeText={setName} editable={canManage} />
          </View>
          <View style={wideRow ? styles.col : undefined}>
            <AppInput label="رقم الهاتف *" value={phone} onChangeText={setPhone} keyboardType="phone-pad" editable={canManage} />
          </View>
        </View>
        <AppInput label="البريد الإلكتروني *" value={email} onChangeText={setEmail} keyboardType="email-address" editable={canManage} />
        {canManageUsers && !loadedHadHrProfile ? (
          <SwitchRow
            label="إرفاق ملف موارد بشرية (حضور، دوام، ورواتب)"
            value={hasHrProfile}
            onValueChange={(next) => {
              setHasHrProfile(next);
              if (!next) setCanLogin(true);
            }}
            disabled={!canManageEmployees}
          />
        ) : null}
        {!hasHrProfile ? (
          <AppBanner
            tone="info"
            message="هذا الحساب مخصص لدخول النظام والصلاحيات فقط ولن يُدرج في سجلات الحضور أو مسيرات الرواتب."
          />
        ) : null}
      </FormSection>

      <FormSection title="الفروع ونطاق الرؤية" icon="store">
        {!hasHrProfile && viewMode === 'global' ? (
          <Text style={{ ...textStart, color: c.textMuted, fontSize: 12 }}>
            اترك اختيار الفروع فارغاً للسماح للمسؤول بالوصول إلى كل الفروع، أو اختر فروعاً محددة.
          </Text>
        ) : null}
        <View style={styles.chipWrap}>
          {branches.map((b) => {
            const bId = String(b.id);
            const selected = branchIds.includes(bId);
            return (
              <AppChip
                key={bId}
                label={b.name}
                active={selected}
                onPress={canManage ? () => toggleBranch(bId) : undefined}
              />
            );
          })}
        </View>
        {canManageUsers && branches.length > 0 ? (
          <AppSelect
            label="الفرع الافتراضي"
            value={currentBranchId}
            options={currentBranchOptions}
            onChange={(val) => setCurrentBranchId(val || '')}
          />
        ) : null}
        {canManageUsers && viewMode === 'global' ? (
          <SwitchRow
            label="تفعيل العرض العام (كل الفروع)"
            hint={!canEnableGlobalView ? 'يتطلب ربط المستخدم بفرعين على الأقل أو منحه دور مدير فرع' : undefined}
            value={canEnableGlobalView ? hasGlobalView : false}
            onValueChange={setHasGlobalView}
            disabled={!canEnableGlobalView}
          />
        ) : null}
      </FormSection>

      {hasHrProfile ? (
        <>
          <FormSection title="البيانات الوظيفية" icon="badge">
            <View style={wideRow ? styles.twoColRow : styles.oneColRow}>
              <View style={wideRow ? styles.col : undefined}>
                <AppInput label="المسمى الوظيفي" value={jobTitle} onChangeText={setJobTitle} editable={canManage} placeholder="كاشير / طباخ / مدير فرع" />
              </View>
              <View style={wideRow ? styles.col : undefined}>
                <AppInput label="القسم" value={department} onChangeText={setDepartment} editable={canManage} />
              </View>
            </View>
            <View style={wideRow ? styles.twoColRow : styles.oneColRow}>
              <View style={wideRow ? styles.col : undefined}>
                <AppSelect label="حالة التوظيف" value={employmentStatus} options={EMP_STATUS_OPTIONS} onChange={setEmploymentStatus} />
              </View>
              <View style={wideRow ? styles.col : undefined}>
                <AppDatePicker label="تاريخ التعيين" value={hireDate} onChange={setHireDate} />
              </View>
            </View>
            <AppDatePicker label="تاريخ انتهاء الخدمة (اختياري)" value={terminationDate} onChange={setTerminationDate} />
          </FormSection>

          <FormSection title="الراتب والعمولة" icon="payments">
            <AppSelect label="نوع التعاقد والأجر" value={employeeType} options={EMP_TYPE_OPTIONS} onChange={setEmployeeType} />
            <View style={wideRow ? styles.twoColRow : styles.oneColRow}>
              {employeeType === 'salary' || employeeType === 'hybrid' ? (
                <View style={wideRow ? styles.col : undefined}>
                  <AppAmountInput label="الراتب الأساسي" value={baseSalary} onChangeText={setBaseSalary} editable={canManage} />
                </View>
              ) : null}
              {employeeType === 'commission' || employeeType === 'hybrid' ? (
                <View style={wideRow ? styles.col : undefined}>
                  <AppInput label="نسبة العمولة (%)" value={commission} onChangeText={setCommission} keyboardType="decimal-pad" editable={canManage} />
                </View>
              ) : null}
              <View style={wideRow ? styles.col : undefined}>
                <AppAmountInput label="مبلغ التحويل البنكي الثابت" value={bankTransfer} onChangeText={setBankTransfer} editable={canManage} />
              </View>
            </View>
          </FormSection>

          <FormSection title="قواعد وأيام الدوام والتأخير" icon="schedule">
            <Text style={{ ...textStart, color: c.textMuted, fontSize: 12 }}>أيام العمل الأسبوعية</Text>
            <View style={styles.chipWrap}>
              {WORK_DAY_OPTIONS.map((wd) => {
                const selected = workDays.includes(wd.day);
                return (
                  <AppChip
                    key={wd.day}
                    label={wd.label}
                    active={selected}
                    onPress={canManage ? () => toggleWorkDay(wd.day) : undefined}
                  />
                );
              })}
            </View>
            <View style={styles.rowGap}>
              <View style={{ flex: 1 }}>
                <AppInput label="بداية الدوام (HH:mm)" value={shiftStart} onChangeText={setShiftStart} placeholder="09:00" editable={canManage} />
              </View>
              <View style={{ flex: 1 }}>
                <AppInput label="نهاية الدوام (HH:mm)" value={shiftEnd} onChangeText={setShiftEnd} placeholder="17:00" editable={canManage} />
              </View>
            </View>
            <View style={wideRow ? styles.twoColRow : styles.oneColRow}>
              <View style={wideRow ? styles.col : undefined}>
                <AppInput label="فترة السماح للتأخير (دقيقة)" value={lateGrace} onChangeText={setLateGrace} keyboardType="number-pad" editable={canManage} />
              </View>
              <View style={wideRow ? styles.col : undefined}>
                <AppAmountInput label="خصم التأخير / دقيقة" value={lateDeduction} onChangeText={setLateDeduction} editable={canManage} />
              </View>
            </View>
            <AppAmountInput label="خصم يوم الغياب" value={absenceDeduction} onChangeText={setAbsenceDeduction} editable={canManage} />
          </FormSection>
        </>
      ) : null}

      <FormSection title="دخول النظام والأدوار" icon="admin-panel-settings">
        {hasHrProfile ? (
          <SwitchRow label="يمتلك صلاحية الدخول للنظام" value={canLogin} onValueChange={setCanLogin} disabled={!canManage} />
        ) : null}
        {!hasHrProfile || canLogin ? (
          <>
            <Text style={{ ...textStart, color: c.textMuted, fontSize: 12 }}>
              {canManageUsers ? 'الأدوار الوظيفية (يمكن اختيار أكثر من دور)' : 'الدور الوظيفي'}
            </Text>
            {canManageUsers ? (
              <View style={styles.chipWrap}>
                {roleChoices.map((rc) => {
                  const activeRole = selectedRoles.includes(rc.value);
                  return (
                    <AppChip
                      key={rc.value}
                      label={rc.label}
                      active={activeRole}
                      onPress={canManage ? () => toggleRole(rc.value) : undefined}
                    />
                  );
                })}
              </View>
            ) : (
              <AppSelect
                label="الدور الوظيفي *"
                value={selectedRoles[0] ?? 'cashier'}
                options={roleChoices}
                onChange={(val) => setSelectedRoles([val || 'cashier'])}
              />
            )}
            <AppInput
              label={id ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور *'}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              editable={canManage}
            />
          </>
        ) : null}
        <SwitchRow label="الحساب نشط" value={isActive} onValueChange={setIsActive} disabled={!canManage} />
        {id && canManage ? (
          <View style={styles.chipWrap}>
            {(!hasHrProfile || canLogin) ? (
              <AppButton
                title="تغيير كلمة المرور"
                size="sm"
                leftIcon="lock-reset"
                variant="secondary"
                onPress={() => {
                  setNewPassword('');
                  setPasswordSheetOpen(true);
                }}
              />
            ) : null}
            <AppButton
              title={isActive ? 'حظر / تعطيل الحساب' : 'فك حظر الحساب'}
              size="sm"
              leftIcon={isActive ? 'block' : 'check-circle'}
              variant={isActive ? 'dangerGhost' : 'secondary'}
              onPress={() => setBlockConfirm(true)}
            />
          </View>
        ) : null}
      </FormSection>

      <AppBottomSheet
        visible={passwordSheetOpen}
        onClose={() => setPasswordSheetOpen(false)}
        title="تغيير كلمة المرور"
        size="form"
        footer={(
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إلغاء" variant="secondary" style={{ flex: 1 }} onPress={() => setPasswordSheetOpen(false)} disabled={passwordBusy} />
            <AppButton title="حفظ كلمة المرور" style={{ flex: 2 }} loading={passwordBusy} onPress={() => void submitPasswordChange()} />
          </View>
        )}
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          <AppInput label="كلمة المرور الجديدة (6 أحرف فأكثر)" value={newPassword} onChangeText={setNewPassword} secureTextEntry />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={blockConfirm}
        title={isActive ? 'حظر / تعطيل الحساب' : 'إعادة تفعيل الحساب'}
        message={isActive ? `تعطيل دخول ونشاط ${name}؟` : `إعادة تفعيل حساب ${name}؟`}
        confirmLabel={isActive ? 'تعطيل' : 'تفعيل'}
        onConfirm={() => void toggleBlock()}
        onCancel={() => setBlockConfirm(false)}
        loading={busy}
      />

      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف المستخدم"
        message="حذف هذا المستخدم نهائياً؟ لا يمكن التراجع."
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}

const styles = StyleSheet.create({
  twoColRow: { ...flexRow, gap: spacing.md },
  oneColRow: { gap: spacing.md },
  col: { flex: 1 },
  chipWrap: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  rowGap: {
    ...flexRow,
    gap: spacing.sm,
  },
});
