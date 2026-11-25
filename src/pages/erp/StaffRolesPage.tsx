import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield, UserPlus, Users, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { dhakaTodayClient, formatBDT } from '../../lib/utils';

interface StaffRow {
  id: number;
  employeeCode: string;
  branchId: number;
  branchName: string;
  fullName: string;
  designation: string;
  phone: string;
  email: string | null;
  salary: string;
  joinDate: string;
  isActive: boolean;
}

interface UserRow {
  id: number;
  email: string;
  fullName: string;
  roleId: number;
  roleCode: string;
  roleName: string;
  branchId: number | null;
  branchName: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  customPermissions: Array<{ permissionCode: string; granted: boolean }>;
}

interface RoleRow {
  id: number;
  code: string;
  name: string;
  description: string | null;
}

interface PermissionRow {
  id: number;
  code: string;
  module: string;
  description: string | null;
}

interface StaffApiResponse {
  staff: StaffRow[];
  users: UserRow[];
  roles: RoleRow[];
  permissions: PermissionRow[];
}

export default function StaffRolesPage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'users' | 'staff'>('users');
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [showInviteUser, setShowInviteUser] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);

  const defaultBranchId =
    selectedBranchId !== 'all' ? Number(selectedBranchId) : branches[0]?.id ?? 1;

  const [staffForm, setStaffForm] = useState({
    branchId: defaultBranchId,
    fullName: '',
    designation: '',
    phone: '',
    email: '',
    salary: '15000',
    joinDate: dhakaTodayClient(),
  });

  const [inviteForm, setInviteForm] = useState({
    email: '',
    fullName: '',
    password: '',
    roleId: 2,
    branchId: String(defaultBranchId),
  });

  const [editUserState, setEditUserState] = useState<{
    roleId: number;
    branchId: string;
    isActive: boolean;
    newPassword: string;
    overrides: Record<string, 'default' | 'grant' | 'revoke'>;
  }>({ roleId: 2, branchId: '', isActive: true, newPassword: '', overrides: {} });

  const branchQuery = selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : '';

  const { data, isLoading } = useQuery({
    queryKey: ['staff-roles', selectedBranchId],
    queryFn: () => apiRequest<StaffApiResponse>(`/api/staff${branchQuery}`),
  });

  const addStaffMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/staff', {
        method: 'POST',
        body: JSON.stringify({
          ...staffForm,
          branchId: Number(staffForm.branchId),
          salary: Number(staffForm.salary),
        }),
      }),
    onSuccess: () => {
      toast('Staff member added to directory.', 'success');
      setShowAddStaff(false);
      setStaffForm({
        branchId: defaultBranchId,
        fullName: '',
        designation: '',
        phone: '',
        email: '',
        salary: '15000',
        joinDate: dhakaTodayClient(),
      });
      queryClient.invalidateQueries({ queryKey: ['staff-roles'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const inviteUserMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/users/invite', {
        method: 'POST',
        body: {
          email: inviteForm.email,
          fullName: inviteForm.fullName,
          password: inviteForm.password || undefined,
          roleId: Number(inviteForm.roleId),
          branchId: inviteForm.branchId ? Number(inviteForm.branchId) : null,
        },
      }),
    onSuccess: () => {
      toast('ERP user provisioned. They can sign in with email/password or Google.', 'success');
      setShowInviteUser(false);
      setInviteForm({ email: '', fullName: '', password: '', roleId: 2, branchId: String(defaultBranchId) });
      queryClient.invalidateQueries({ queryKey: ['staff-roles'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const updateUserMutation = useMutation({
    mutationFn: () => {
      if (!editingUser) throw new Error('No user selected');
      const permissionOverrides = Object.entries(editUserState.overrides)
        .filter(([, mode]) => mode !== 'default')
        .map(([permissionCode, mode]) => ({
          permissionCode,
          granted: mode === 'grant',
        }));

      return apiRequest(`/api/users/${editingUser.id}`, {
        method: 'PATCH',
        body: {
          roleId: Number(editUserState.roleId),
          branchId: editUserState.branchId ? Number(editUserState.branchId) : null,
          isActive: editUserState.isActive,
          newPassword: editUserState.newPassword || undefined,
          permissionOverrides,
        },
      });
    },
    onSuccess: () => {
      toast('User role and permissions updated.', 'success');
      setEditingUser(null);
      queryClient.invalidateQueries({ queryKey: ['staff-roles'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const openEditUser = (u: UserRow) => {
    const overrides: Record<string, 'default' | 'grant' | 'revoke'> = {};
    for (const ov of u.customPermissions) {
      overrides[ov.permissionCode] = ov.granted ? 'grant' : 'revoke';
    }
    setEditingUser(u);
    setEditUserState({
      roleId: u.roleId,
      branchId: u.branchId ? String(u.branchId) : '',
      isActive: u.isActive,
      newPassword: '',
      overrides,
    });
  };

  const userRows = data?.users ?? [];
  const staffRows = data?.staff ?? [];
  const roleRows = data?.roles ?? [];
  const permRows = data?.permissions ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('staffRoles')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Manage branch staff directory, RBAC access roles, branch restrictions, and custom permission overrides.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddStaff(true)}
            className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            <span>Add Staff</span>
          </button>
          <button
            type="button"
            onClick={() => setShowInviteUser(true)}
            className="h-9 px-3.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>Provision ERP User</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'users'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              ERP Users & RBAC ({userRows.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('staff')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'staff'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Staff Payroll Directory ({staffRows.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="py-10 text-center text-sm text-slate-500">Loading directory...</div>
          ) : tab === 'users' ? (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Assigned Branch</th>
                  <th className="py-3 px-4">Overrides</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {userRows.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">{u.fullName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-sky-700 dark:text-sky-400">
                      {u.roleName}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {u.branchName || 'All Branches (Global)'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                      {u.customPermissions.length > 0
                        ? `${u.customPermissions.length} custom rules`
                        : 'Role defaults'}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          u.isActive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {u.isActive ? 'ACTIVE' : 'DISABLED'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEditUser(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Permissions
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Designation</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4 text-right">Monthly Salary</th>
                  <th className="py-3 px-4">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {staffRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      No staff profiles recorded yet.
                    </td>
                  </tr>
                ) : (
                  staffRows.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono text-xs text-slate-500">{s.employeeCode}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {s.fullName}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{s.designation}</td>
                      <td className="py-3 px-4">{s.branchName}</td>
                      <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-300">
                        {s.phone}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">
                        {formatBDT(s.salary)}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-500">{s.joinDate}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add Staff Modal */}
      {showAddStaff && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Add Staff Member</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addStaffMutation.mutate();
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Branch
                </label>
                <select
                  value={staffForm.branchId}
                  onChange={(e) => setStaffForm({ ...staffForm, branchId: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={staffForm.fullName}
                  onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Designation
                  </label>
                  <input
                    type="text"
                    required
                    value={staffForm.designation}
                    onChange={(e) => setStaffForm({ ...staffForm, designation: e.target.value })}
                    placeholder="Receptionist"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    required
                    value={staffForm.phone}
                    onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Monthly Salary (৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={staffForm.salary}
                    onChange={(e) => setStaffForm({ ...staffForm, salary: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Join Date
                  </label>
                  <input
                    type="date"
                    value={staffForm.joinDate}
                    onChange={(e) => setStaffForm({ ...staffForm, joinDate: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddStaff(false)}
                  className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={addStaffMutation.isPending}
                  className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
                >
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pre-provision ERP User Modal */}
      {showInviteUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Pre-Provision ERP User
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Assign a Google account email to a specific RBAC role and clinic branch before their first sign-in.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                inviteUserMutation.mutate();
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Google Email Address
                </label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={inviteForm.fullName}
                  onChange={(e) => setInviteForm({ ...inviteForm, fullName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Initial Password (Optional, min 8 chars)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={inviteForm.password}
                  onChange={(e) => setInviteForm({ ...inviteForm, password: e.target.value })}
                  placeholder="Set password for direct email login"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Role
                  </label>
                  <select
                    value={inviteForm.roleId}
                    onChange={(e) => setInviteForm({ ...inviteForm, roleId: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {roleRows.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Branch Scope
                  </label>
                  <select
                    value={inviteForm.branchId}
                    onChange={(e) => setInviteForm({ ...inviteForm, branchId: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="">All Branches (Super Admin)</option>
                    {branches.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInviteUser(false)}
                  className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={inviteUserMutation.isPending}
                  className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
                >
                  Provision User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Role & Granular Permissions Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <div>
                <h2 className="font-semibold text-slate-900 dark:text-white">
                  Access Control: {editingUser.fullName}
                </h2>
                <div className="text-xs text-slate-500">{editingUser.email}</div>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Base Role
                  </label>
                  <select
                    value={editUserState.roleId}
                    onChange={(e) =>
                      setEditUserState({ ...editUserState, roleId: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {roleRows.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Assigned Branch
                  </label>
                  <select
                    value={editUserState.branchId}
                    onChange={(e) =>
                      setEditUserState({ ...editUserState, branchId: e.target.value })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Account Status
                  </label>
                  <select
                    value={editUserState.isActive ? 'active' : 'disabled'}
                    onChange={(e) =>
                      setEditUserState({ ...editUserState, isActive: e.target.value === 'active' })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="disabled">Disabled</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Reset Password (Leave blank to keep existing)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={editUserState.newPassword}
                  onChange={(e) => setEditUserState({ ...editUserState, newPassword: e.target.value })}
                  placeholder="New password (min 8 characters)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Per-User Granular Permission Overrides
                </h3>
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                  {permRows.map((p) => {
                    const mode = editUserState.overrides[p.code] ?? 'default';
                    return (
                      <div
                        key={p.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {p.code}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">
                            {p.description || p.module}
                          </div>
                        </div>
                        <select
                          value={mode}
                          onChange={(e) =>
                            setEditUserState({
                              ...editUserState,
                              overrides: {
                                ...editUserState.overrides,
                                [p.code]: e.target.value as 'default' | 'grant' | 'revoke',
                              },
                            })
                          }
                          className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                        >
                          <option value="default">Role Default</option>
                          <option value="grant">Explicit Grant</option>
                          <option value="revoke">Explicit Revoke</option>
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => updateUserMutation.mutate()}
                disabled={updateUserMutation.isPending}
                className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
              >
                {updateUserMutation.isPending ? 'Saving...' : 'Save Access Rules'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
