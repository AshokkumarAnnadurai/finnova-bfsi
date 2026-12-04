import React, { useEffect, useState } from 'react';
import { Building2, Plus, RotateCcw, Shield, Sliders, UserCog, Users } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { LoadingState } from '../components/ui/States';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { AuditLog, UserProfile, UserRole } from '../types';

interface RoleDef {
  id: string;
  name: UserRole;
  description: string;
  permissions: string[];
}
interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  manager: string;
  status: string;
}
interface Department {
  id: string;
  name: string;
  head: string;
  memberCount: number;
  description: string;
}
interface SystemConfig {
  environmentLabel: string;
  institutionName: string;
  defaultCurrency: string;
  highValueTxnThreshold: number;
  autoFlagAmlThreshold: number;
  minLoanCreditScore: number;
  sessionTimeoutMinutes: number;
  aiAssistantEnabled: boolean;
  aiModelName: string;
}

export function SettingsPage() {
  const { user, hasPermission, refreshSession } = useAuth();
  const { toast } = useToast();

  const canManage = hasPermission('settings:manage');
  const canAudit = hasPermission('audit:view');

  const [tab, setTab] = useState<'profile' | 'users' | 'roles' | 'org' | 'config' | 'audit'>(
    canManage ? 'users' : 'profile'
  );
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    department: user?.department || '',
    branch: user?.branch || '',
  });

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    role: 'Relationship Manager' as UserRole,
    department: 'Wealth & Retail Advisory',
    branch: 'HQ - Manhattan Central',
    password: 'FinNovaUser!2026',
  });

  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [newBranch, setNewBranch] = useState({ code: '', name: '', city: '', manager: '' });

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        users: UserProfile[];
        roles: RoleDef[];
        branches: Branch[];
        departments: Department[];
        systemConfig: SystemConfig;
        auditLogs: AuditLog[];
      }>('/api/settings');
      setUsers(res.users);
      setRoles(res.roles);
      setBranches(res.branches);
      setDepartments(res.departments);
      setConfig(res.systemConfig);
      setAuditLogs(res.auditLogs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/settings/profile', {
        method: 'PUT',
        body: JSON.stringify(profileForm),
      });
      await refreshSession();
      toast('Profile Updated', 'Your user profile settings have been saved.', 'success');
    } catch (err) {
      toast('Update Failed', err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/settings/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      toast('User Created', `${newUser.name} added as ${newUser.role}.`, 'success');
      setUserModalOpen(false);
      setNewUser((p) => ({ ...p, name: '', email: '' }));
      await loadSettings();
    } catch (err) {
      toast('Create Failed', err instanceof Error ? err.message : 'Unable to create user.', 'error');
    }
  };

  const toggleUserStatus = async (u: UserProfile) => {
    const nextStatus = u.status === 'Active' ? 'Inactive' : 'Active';
    await apiRequest(`/api/settings/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    toast('User Status Updated', `${u.name} is now ${nextStatus}.`, 'success');
    await loadSettings();
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/settings/branches', {
        method: 'POST',
        body: JSON.stringify(newBranch),
      });
      toast('Branch Added', `${newBranch.name} added to branch directory.`, 'success');
      setBranchModalOpen(false);
      setNewBranch({ code: '', name: '', city: '', manager: '' });
      await loadSettings();
    } catch (err) {
      toast('Error', err instanceof Error ? err.message : 'Unable to add branch.', 'error');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    try {
      await apiRequest('/api/settings/config', {
        method: 'PUT',
        body: JSON.stringify(config),
      });
      toast('Configuration Saved', 'System thresholds updated.', 'success');
    } catch (err) {
      toast('Error', err instanceof Error ? err.message : 'Unable to save configuration.', 'error');
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await apiRequest('/api/settings/reset-demo', { method: 'POST' });
      toast('Demo Dataset Restored', 'All 100 customers, 120 accounts, and sample records reset.', 'success');
      setResetConfirmOpen(false);
      await loadSettings();
    } catch (err) {
      toast('Reset Failed', err instanceof Error ? err.message : 'Unable to reset demo data.', 'error');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Administration"
        description="Manage users, RBAC roles and permissions, branches, departments, system thresholds, and audit trails."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Settings' }]}
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { key: 'profile', label: 'Profile Settings', icon: UserCog, visible: true },
          { key: 'users', label: 'User Management', icon: Users, visible: canManage },
          { key: 'roles', label: 'Roles & Permissions', icon: Shield, visible: canManage },
          { key: 'org', label: 'Branches & Departments', icon: Building2, visible: canManage },
          { key: 'config', label: 'System Configuration', icon: Sliders, visible: canManage },
          { key: 'audit', label: 'Audit Logs', icon: Shield, visible: canAudit },
        ]
          .filter((t) => t.visible)
          .map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === t.key ? 'bg-[#10243A] text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
      </div>

      {loading ? (
        <LoadingState label="Loading platform settings..." />
      ) : tab === 'profile' ? (
        <form onSubmit={handleSaveProfile} className="max-w-xl rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-[#10243A]">My Profile Settings</h3>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={profileForm.name}
              onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
            <input
              type="text"
              value={profileForm.department}
              onChange={(e) => setProfileForm({ ...profileForm, department: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Branch</label>
            <input
              type="text"
              value={profileForm.branch}
              onChange={(e) => setProfileForm({ ...profileForm, branch: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="pt-2">
            <button type="submit" className="rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white">
              Save Profile
            </button>
          </div>
        </form>
      ) : tab === 'users' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setUserModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Add Staff User
            </button>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Department / Branch</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#10243A]">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#0F9D8D]">{u.role}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <span>{u.department}</span>
                      <span className="block text-slate-400">{u.branch}</span>
                    </td>
                    <td className="px-4 py-3"><Badge label={u.isDemo ? 'Demo Profile' : 'Standard'} tone={u.isDemo ? 'teal' : 'neutral'} /></td>
                    <td className="px-4 py-3"><Badge label={u.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleUserStatus(u)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'roles' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {roles.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#10243A]">{r.name}</h3>
                <Badge label={`${r.permissions.includes('*') ? 'Full Access' : `${r.permissions.length} perms`}`} tone="teal" />
              </div>
              <p className="text-xs text-slate-600">{r.description}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {r.permissions.map((p) => (
                  <span key={p} className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-700">
                    {p}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'org' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#10243A]">Branches ({branches.length})</h3>
              <button
                type="button"
                onClick={() => setBranchModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#10243A] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Branch
              </button>
            </div>
            <div className="space-y-2.5">
              {branches.map((b) => (
                <div key={b.id} className="rounded-lg border border-slate-100 p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#10243A]">{b.name} ({b.code})</p>
                    <p className="text-slate-500">{b.city} &bull; Manager: {b.manager}</p>
                  </div>
                  <Badge label={b.status} />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#10243A]">Departments ({departments.length})</h3>
            <div className="space-y-2.5">
              {departments.map((d) => (
                <div key={d.id} className="rounded-lg border border-slate-100 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-[#10243A]">{d.name}</p>
                    <span className="font-semibold text-[#0F9D8D]">{d.memberCount} staff</span>
                  </div>
                  <p className="text-slate-500 mt-1">{d.description}</p>
                  <p className="text-slate-400 mt-0.5">Head: {d.head}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : tab === 'config' && config ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveConfig} className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#10243A]">Platform Thresholds &amp; Configuration</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Institution Name</label>
              <input
                type="text"
                value={config.institutionName}
                onChange={(e) => setConfig({ ...config, institutionName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">High-Value TXN Alert ($)</label>
                <input
                  type="number"
                  value={config.highValueTxnThreshold}
                  onChange={(e) => setConfig({ ...config, highValueTxnThreshold: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Auto-Flag AML Threshold ($)</label>
                <input
                  type="number"
                  value={config.autoFlagAmlThreshold}
                  onChange={(e) => setConfig({ ...config, autoFlagAmlThreshold: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Min Loan Credit Score</label>
                <input
                  type="number"
                  value={config.minLoanCreditScore}
                  onChange={(e) => setConfig({ ...config, minLoanCreditScore: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">AI Model (Server-Side)</label>
                <input
                  type="text"
                  value={config.aiModelName}
                  onChange={(e) => setConfig({ ...config, aiModelName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button type="submit" className="rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white">
              Save Configuration
            </button>
          </form>

          <div className="rounded-xl border border-rose-200 bg-white p-6 shadow-xs space-y-4 h-fit">
            <h3 className="text-sm font-bold text-[#10243A]">Demo Environment Controls</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Restore the FinNova stakeholder demonstration database back to its clean initial seeded state (100
              customers, 120 accounts, 250 transactions, 40 loans, 30 policies, 15 claims, 25 compliance cases, 50
              notifications).
            </p>
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-4 py-2 text-xs font-semibold text-rose-700"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Demo Dataset
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(a.timestamp)}</td>
                  <td className="px-4 py-2.5 font-semibold text-[#10243A]">{a.actorName} ({a.actorRole})</td>
                  <td className="px-4 py-2.5">{a.module}</td>
                  <td className="px-4 py-2.5 font-mono">{a.action}</td>
                  <td className="px-4 py-2.5 font-mono">{a.targetId}</td>
                  <td className="px-4 py-2.5 text-slate-600">{a.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add User Modal */}
      <Modal open={userModalOpen} onClose={() => setUserModalOpen(false)} title="Create Staff Account" maxWidth="max-w-md">
        <form onSubmit={handleCreateUser} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
            <input
              type="email"
              required
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.name}>{r.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Temporary Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setUserModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white">
              Create User
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Branch Modal */}
      <Modal open={branchModalOpen} onClose={() => setBranchModalOpen(false)} title="Add Banking Branch" maxWidth="max-w-md">
        <form onSubmit={handleCreateBranch} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Branch Code *</label>
            <input
              type="text"
              required
              placeholder="FNV-SEA-01"
              value={newBranch.code}
              onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Branch Name *</label>
            <input
              type="text"
              required
              value={newBranch.name}
              onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">City *</label>
            <input
              type="text"
              required
              value={newBranch.city}
              onChange={(e) => setNewBranch({ ...newBranch, city: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Branch Manager</label>
            <input
              type="text"
              value={newBranch.manager}
              onChange={(e) => setNewBranch({ ...newBranch, manager: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setBranchModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white">
              Add Branch
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDemo}
        loading={resetting}
        danger
        title="Reset Demo Dataset?"
        message="This will restore all demo records (customers, accounts, transactions, loans, insurance policies, claims, compliance cases, and notifications) back to their initial seeded values."
        confirmLabel="Reset Demo Data"
      />
    </div>
  );
}
