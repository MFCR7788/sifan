'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * M8 · 权限管理
 *
 * 四块（对应需求 v2.0 的 M8 六项功能）：
 *   1. 角色 × 模块 权限矩阵（内置三角色 + 自定义角色，新建 / 复制 / 改名 / 删除 / 实时预览菜单）
 *   2. 人员与例外授权（按人改派角色 / 追加模块，不动角色定义）
 *   3. 平台模板配置（标题 / 正文 / 标签上限 + 图片规格 → M2 适配引擎读取）
 *   4. 变更审计（旧值 / 新值快照）
 *
 * 平台账号绑定沿用 M4 发布闸门里的「平台账号」，这里给入口链接，不重复造表。
 */

interface RoleRow {
  id: string;
  key: string;
  name: string;
  description: string | null;
  level: number;
  modules: string[];
  isSystem: boolean;
  createdAt: string;
}

interface ModMeta {
  id: string;
  name: string;
  icon: string;
  group: string;
  href: string;
}

interface UserRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: string;
  roleName: string;
  roleLevel: number;
  roleModules: string[];
  extraModules: string[];
  effectiveModules: string[];
  grantNote: string | null;
  isActive?: boolean;
}

interface TemplateRow {
  platform: string;
  label: string;
  titleMax: number;
  bodyMax: number;
  hashtagMax: number;
  imageSpec: string;
  notes: string;
  customized: boolean;
}

interface AuditRow {
  id: string;
  actorName: string | null;
  action: string;
  actionLabel: string;
  target: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
}

const LEVEL_LABEL: Record<number, string> = { 1: '会员', 2: '运营', 3: '管理员' };
const LEVEL_CLASS: Record<number, string> = {
  1: 'border-gray-200 bg-gray-50 text-gray-600',
  2: 'border-sky-200 bg-sky-50 text-sky-700',
  3: 'border-violet-200 bg-violet-50 text-violet-700',
};

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const s = new Date(d.getTime() + 8 * 3600_000);
  const mm = String(s.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(s.getUTCDate()).padStart(2, '0');
  const hh = String(s.getUTCHours()).padStart(2, '0');
  const mi = String(s.getUTCMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

export default function PermissionsBoard() {
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [mods, setMods] = useState<ModMeta[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');

  /** 角色草稿：id → 编辑中的字段 */
  const [drafts, setDrafts] = useState<Record<string, { name: string; description: string; level: number; modules: string[] }>>({});
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [activeRoleId, setActiveRoleId] = useState<string>('');

  /** 新建角色表单 */
  const [newRole, setNewRole] = useState({ key: '', name: '', level: 2, modules: [] as string[] });
  const [showNew, setShowNew] = useState(false);

  /** 人员面板 */
  const [q, setQ] = useState('');
  const [grantEditing, setGrantEditing] = useState<Record<string, { extra: string[]; note: string }>>({});
  const [openGrantId, setOpenGrantId] = useState('');

  /** 平台模板编辑 */
  const [tplDraft, setTplDraft] = useState<Record<string, TemplateRow>>({});

  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<'ok' | 'err'>('ok');

  const say = (msg: string, tone: 'ok' | 'err' = 'ok') => {
    setNotice(msg);
    setNoticeTone(tone);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr('');
    try {
      const [r1, r2, r3, r4] = await Promise.all([
        fetch('/api/console/permissions/roles', { cache: 'no-store' }),
        fetch('/api/console/permissions/users', { cache: 'no-store' }),
        fetch('/api/console/permissions/templates', { cache: 'no-store' }),
        fetch('/api/console/permissions/audit?limit=40', { cache: 'no-store' }),
      ]);
      const j1 = await r1.json();
      const j2 = await r2.json();
      const j3 = await r3.json();
      const j4 = await r4.json();
      if (!r1.ok) throw new Error(j1.error || '加载角色失败');
      const roleList: RoleRow[] = j1.roles ?? [];
      setRoles(roleList);
      setMods(j1.modules ?? []);
      setUsers(j2.users ?? []);
      const tplList: TemplateRow[] = j3.templates ?? [];
      setTemplates(tplList);
      setAudit(j4.items ?? []);

      const d: Record<string, { name: string; description: string; level: number; modules: string[] }> = {};
      for (const r of roleList) {
        d[r.id] = { name: r.name, description: r.description ?? '', level: r.level, modules: [...(r.modules ?? [])] };
      }
      setDrafts(d);
      setDirty({});
      const td: Record<string, TemplateRow> = {};
      for (const t of tplList) td[t.platform] = { ...t };
      setTplDraft(td);
      setActiveRoleId((prev) => (prev && roleList.some((r) => r.id === prev) ? prev : roleList[0]?.id ?? ''));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeRole = useMemo(() => roles.find((r) => r.id === activeRoleId) ?? null, [roles, activeRoleId]);
  const activeDraft = activeRoleId ? drafts[activeRoleId] : undefined;

  /** 实时预览：当前选中角色能看到哪些菜单（按模块注册表顺序） */
  const previewModules = useMemo(() => {
    if (!activeRole) return [];
    if (activeRole.key === 'admin') return mods;
    const list = activeDraft?.modules ?? [];
    return mods.filter((m) => {
      if (m.id === 'M1' || m.id === 'M2') return list.includes('M1') || list.includes('M2');
      return list.includes(m.id);
    });
  }, [activeRole, activeDraft, mods]);

  function toggleRoleModule(roleId: string, moduleId: string) {
    const role = roles.find((r) => r.id === roleId);
    if (!role) return;
    if (role.key === 'admin') {
      say('管理员角色固定拥有全部模块', 'err');
      return;
    }
    setDrafts((prev) => {
      const cur = prev[roleId];
      if (!cur) return prev;
      const has = cur.modules.includes(moduleId);
      const next = has ? cur.modules.filter((m) => m !== moduleId) : [...cur.modules, moduleId];
      return { ...prev, [roleId]: { ...cur, modules: next } };
    });
    setDirty((prev) => ({ ...prev, [roleId]: true }));
  }

  async function saveRole(roleId: string) {
    const d = drafts[roleId];
    if (!d) return;
    if (!d.name.trim()) {
      say('角色名称不能为空', 'err');
      return;
    }
    setBusy(`role-${roleId}`);
    try {
      const res = await fetch(`/api/console/permissions/roles/${roleId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: d.name, description: d.description, level: d.level, modules: d.modules }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '保存失败');
      say(`角色「${d.name}」已保存`);
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '保存失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function copyRole(role: RoleRow) {
    const d = drafts[role.id];
    setShowNew(true);
    setNewRole({
      key: `${role.key}_copy`,
      name: `${d?.name ?? role.name} 副本`,
      level: d?.level ?? role.level,
      modules: [...(d?.modules ?? role.modules)],
    });
    say(`已把「${role.name}」的配置带入新建表单，改个标识后点「创建角色」即可`);
  }

  async function removeRole(role: RoleRow) {
    if (!window.confirm(`确认删除角色「${role.name}」？仍有用户使用时会被拒绝。`)) return;
    setBusy(`del-${role.id}`);
    try {
      const res = await fetch(`/api/console/permissions/roles/${role.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '删除失败');
      say(`角色「${role.name}」已删除`);
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '删除失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function createRole() {
    if (!newRole.key.trim() || !newRole.name.trim()) {
      say('请填写角色标识与名称', 'err');
      return;
    }
    setBusy('create');
    try {
      const res = await fetch('/api/console/permissions/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRole),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '创建失败');
      say(`角色「${newRole.name}」已创建`);
      setShowNew(false);
      setNewRole({ key: '', name: '', level: 2, modules: [] });
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '创建失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function patchUser(userId: string, body: Record<string, unknown>, okText: string) {
    setBusy(`user-${userId}`);
    try {
      const res = await fetch('/api/console/permissions/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, ...body }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '保存失败');
      say(okText);
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '保存失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function saveTemplate(t: TemplateRow) {
    setBusy(`tpl-${t.platform}`);
    try {
      const res = await fetch('/api/console/permissions/templates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: t.platform,
          titleMax: t.titleMax,
          bodyMax: t.bodyMax,
          hashtagMax: t.hashtagMax,
          imageSpec: t.imageSpec,
          notes: t.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '保存失败');
      say(`平台「${t.label}」模板已保存`);
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '保存失败', 'err');
    } finally {
      setBusy('');
    }
  }

  const filteredUsers = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return users;
    return users.filter((u) =>
      [u.name, u.phone, u.email ?? '', u.roleName, u.role].some((v) => String(v).toLowerCase().includes(k))
    );
  }, [users, q]);

  return (
    <div className="space-y-8">
      {notice && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            noticeTone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {notice}
        </div>
      )}
      {loadErr && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          加载失败：{loadErr}
        </div>
      )}

      {/* ── 1) 角色 × 模块 权限矩阵 ── */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-gray-900">角色与权限矩阵</h3>
            <p className="mt-1 text-sm text-gray-500">
              勾选模块即是授权范围 —— 菜单、页面、接口三处读的都是这一份清单。管理员固定全量。
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowNew((v) => !v);
              say('');
            }}
            className="rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-700 hover:border-gray-400"
          >
            ＋ 新建角色
          </button>
        </div>

        {showNew && (
          <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs text-gray-600">
                角色标识（小写字母/下划线）
                <input
                  value={newRole.key}
                  onChange={(e) => setNewRole((p) => ({ ...p, key: e.target.value }))}
                  placeholder="如 content_editor"
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900"
                />
              </label>
              <label className="text-xs text-gray-600">
                角色名称
                <input
                  value={newRole.name}
                  onChange={(e) => setNewRole((p) => ({ ...p, name: e.target.value }))}
                  placeholder="如 内容编辑"
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900"
                />
              </label>
              <label className="text-xs text-gray-600">
                级别
                <select
                  value={newRole.level}
                  onChange={(e) => setNewRole((p) => ({ ...p, level: Number(e.target.value) }))}
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900"
                >
                  <option value={1}>1 · 会员（不进中台）</option>
                  <option value={2}>2 · 运营（进中台）</option>
                  <option value={3}>3 · 管理员（含权限管理）</option>
                </select>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {mods.map((m) => {
                const on = newRole.modules.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setNewRole((p) => ({
                        ...p,
                        modules: on ? p.modules.filter((x) => x !== m.id) : [...p.modules, m.id],
                      }))
                    }
                    className={`rounded-full border px-2.5 py-1 text-xs ${
                      on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-600'
                    }`}
                  >
                    {m.id} {m.name}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={createRole}
                disabled={busy === 'create'}
                className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-800 disabled:opacity-50"
              >
                {busy === 'create' ? '创建中…' : '创建角色'}
              </button>
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-600"
              >
                取消
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_260px]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500">
                  <th className="py-2 pr-3 font-medium">角色</th>
                  {mods.map((m) => (
                    <th key={m.id} className="px-1 py-2 text-center font-medium" title={`${m.id} ${m.name}`}>
                      <div>{m.id}</div>
                      <div className="mt-0.5 text-[0.62rem] text-gray-400">{m.name.slice(0, 4)}</div>
                    </th>
                  ))}
                  <th className="py-2 pl-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((r) => {
                  const d = drafts[r.id];
                  if (!d) return null;
                  const isAdminRole = r.key === 'admin';
                  const active = r.id === activeRoleId;
                  return (
                    <tr key={r.id} className={`border-b border-gray-100 ${active ? 'bg-gray-50' : ''}`}>
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => setActiveRoleId(r.id)}
                          className="flex items-center gap-2 text-left"
                          title="点击查看该角色的菜单预览"
                        >
                          <span className="font-medium text-gray-900">{d.name}</span>
                          <span className={`rounded-full border px-1.5 py-0.5 text-[0.62rem] ${LEVEL_CLASS[d.level] ?? LEVEL_CLASS[1]}`}>
                            {LEVEL_LABEL[d.level] ?? d.level}
                          </span>
                        </button>
                        <div className="mt-0.5 text-[0.68rem] text-gray-400">
                          {r.key}
                          {r.isSystem ? ' · 内置' : ' · 自定义'}
                        </div>
                      </td>
                      {mods.map((m) => {
                        const checked = d.modules.includes(m.id);
                        return (
                          <td key={m.id} className="px-1 py-2.5 text-center">
                            <input
                              type="checkbox"
                              aria-label={`${r.key}-${m.id}`}
                              checked={checked}
                              disabled={isAdminRole}
                              onChange={() => toggleRoleModule(r.id, m.id)}
                              className="h-4 w-4 cursor-pointer accent-gray-900 disabled:cursor-not-allowed"
                            />
                          </td>
                        );
                      })}
                      <td className="py-2.5 pl-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => saveRole(r.id)}
                            disabled={busy === `role-${r.id}`}
                            className={`rounded-md border px-2 py-1 text-xs disabled:opacity-50 ${
                              dirty[r.id]
                                ? 'border-gray-900 bg-gray-900 text-white hover:bg-gray-800'
                                : 'border-gray-200 bg-white text-gray-500 hover:border-gray-300'
                            }`}
                          >
                            {busy === `role-${r.id}` ? '保存中…' : '保存'}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyRole(r)}
                            className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-600 hover:border-gray-400"
                          >
                            复制
                          </button>
                          {!r.isSystem && (
                            <button
                              type="button"
                              onClick={() => removeRole(r)}
                              disabled={busy === `del-${r.id}`}
                              className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              删除
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {roles.length === 0 && !loading && (
                  <tr>
                    <td colSpan={mods.length + 2} className="py-8 text-center text-sm text-gray-400">
                      暂无角色
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* 实时预览：该角色的菜单 */}
          <aside className="rounded-lg border border-gray-200 bg-gray-50 p-4">
            <p className="text-xs font-medium text-gray-500">
              菜单预览 · {activeRole?.name ?? '—'}
            </p>
            <p className="mt-1 text-[0.68rem] text-gray-400">
              该角色进入 /console 后侧栏可见的模块
            </p>
            <ul className="mt-3 space-y-1.5">
              {previewModules.map((m) => (
                <li key={m.id} className="flex items-center gap-2 rounded-md bg-white px-2.5 py-1.5 text-sm text-gray-700">
                  <span aria-hidden>{m.icon}</span>
                  <span className="flex-1">{m.name}</span>
                  <span className="text-[0.62rem] text-gray-400">{m.id}</span>
                </li>
              ))}
              {previewModules.length === 0 && (
                <li className="rounded-md border border-dashed border-gray-300 px-2.5 py-3 text-center text-xs text-gray-400">
                  该角色看不到任何模块（将无法进入中台）
                </li>
              )}
            </ul>
          </aside>
        </div>
      </section>

      {/* ── 2) 人员与例外授权 ── */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-gray-900">人员与例外授权</h3>
            <p className="mt-1 text-sm text-gray-500">
              改派角色即改默认权限；「例外授权」只给这个人额外追加模块，不动角色定义。
            </p>
          </div>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索姓名 / 手机 / 角色"
            className="w-56 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
          />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-xs text-gray-500">
                <th className="py-2 pr-3 font-medium">成员</th>
                <th className="py-2 pr-3 font-medium">角色</th>
                <th className="py-2 pr-3 font-medium">有效模块</th>
                <th className="py-2 font-medium">例外授权</th>
              </tr>
            </thead>
            <tbody className="align-top">
              {filteredUsers.map((u) => {
                const ge = grantEditing[u.id];
                const open = openGrantId === u.id;
                return (
                  <tr key={u.id} className="border-b border-gray-100">
                    <td className="py-3 pr-3">
                      <div className="font-medium text-gray-900">{u.name}</div>
                      <div className="text-[0.68rem] text-gray-400">{u.phone}</div>
                    </td>
                    <td className="py-3 pr-3">
                      <select
                        value={u.role}
                        onChange={(e) => {
                          const target = roles.find((r) => r.key === e.target.value);
                          if (target) patchUser(u.id, { roleKey: target.key }, `已将「${u.name}」改为「${target.name}」`);
                        }}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-800"
                      >
                        {roles.map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.name}（{r.key}）
                          </option>
                        ))}
                        {!roles.some((r) => r.key === u.role) && <option value={u.role}>{u.role}</option>}
                      </select>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex flex-wrap gap-1">
                        {(u.effectiveModules ?? []).map((m) => (
                          <span
                            key={m}
                            className={`rounded px-1.5 py-0.5 text-[0.62rem] ${
                              u.extraModules.includes(m)
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {m}
                          </span>
                        ))}
                        {(u.effectiveModules ?? []).length === 0 && (
                          <span className="text-xs text-gray-400">无</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenGrantId(open ? '' : u.id);
                          setGrantEditing((p) => ({
                            ...p,
                            [u.id]: { extra: [...u.extraModules], note: u.grantNote ?? '' },
                          }));
                        }}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-600 hover:border-gray-400"
                      >
                        {open ? '收起' : u.extraModules.length > 0 ? `已追加 ${u.extraModules.length} 个模块` : '设置例外'}
                      </button>
                      {open && ge && (
                        <div className="mt-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
                          <div className="flex flex-wrap gap-1.5">
                            {mods.map((m) => {
                              const on = ge.extra.includes(m.id);
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() =>
                                    setGrantEditing((p) => ({
                                      ...p,
                                      [u.id]: {
                                        ...p[u.id],
                                        extra: on ? p[u.id].extra.filter((x) => x !== m.id) : [...p[u.id].extra, m.id],
                                      },
                                    }))
                                  }
                                  className={`rounded-full border px-2 py-0.5 text-[0.68rem] ${
                                    on ? 'border-amber-400 bg-amber-100 text-amber-900' : 'border-gray-300 bg-white text-gray-600'
                                  }`}
                                >
                                  {m.id} {m.name}
                                </button>
                              );
                            })}
                          </div>
                          <input
                            value={ge.note}
                            onChange={(e) =>
                              setGrantEditing((p) => ({ ...p, [u.id]: { ...p[u.id], note: e.target.value } }))
                            }
                            placeholder="授权说明（可选），如：临时顶班发布"
                            className="mt-2 w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchUser(
                                u.id,
                                { extraModules: ge.extra, note: ge.note },
                                ge.extra.length > 0 ? `已为「${u.name}」追加 ${ge.extra.length} 个模块` : `已清除「${u.name}」的例外授权`
                              )
                            }
                            disabled={busy === `user-${u.id}`}
                            className="mt-2 rounded-md bg-gray-900 px-3 py-1.5 text-xs text-white hover:bg-gray-800 disabled:opacity-50"
                          >
                            {busy === `user-${u.id}` ? '保存中…' : '保存例外授权'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-sm text-gray-400">
                    没有匹配的成员
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-gray-400">
          平台账号绑定（只存账号 ID + 后台 URL，不存密码）在{' '}
          <a href="/console/publish" className="text-gray-600 underline">
            发布闸门 · 平台账号
          </a>{' '}
          里维护。
        </p>
      </section>

      {/* ── 3) 平台模板配置 ── */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <h3 className="text-base font-semibold text-gray-900">平台模板配置</h3>
        <p className="mt-1 text-sm text-gray-500">
          标题 / 正文 / 标签上限与图片规格。M2 平台适配引擎按这份上限改写文案，改完即时生效。
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-xs text-gray-500">
                <th className="py-2 pr-3 font-medium">平台</th>
                <th className="py-2 pr-2 font-medium">标题上限</th>
                <th className="py-2 pr-2 font-medium">正文上限</th>
                <th className="py-2 pr-2 font-medium">标签上限</th>
                <th className="py-2 pr-2 font-medium">图片规格</th>
                <th className="py-2 pr-2 font-medium">备注</th>
                <th className="py-2 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((t) => {
                const d = tplDraft[t.platform] ?? t;
                return (
                  <tr key={t.platform} className="border-b border-gray-100">
                    <td className="py-2 pr-3">
                      <div className="font-medium text-gray-900">{t.label}</div>
                      <div className="text-[0.65rem] text-gray-400">
                        {t.platform}
                        {t.customized ? ' · 已自定义' : ' · 默认'}
                      </div>
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        type="number"
                        min={0}
                        value={d.titleMax}
                        onChange={(e) =>
                          setTplDraft((p) => ({ ...p, [t.platform]: { ...d, titleMax: Number(e.target.value) } }))
                        }
                        className="w-16 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900"
                        aria-label={`${t.platform}-titleMax`}
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        type="number"
                        min={0}
                        value={d.bodyMax}
                        onChange={(e) =>
                          setTplDraft((p) => ({ ...p, [t.platform]: { ...d, bodyMax: Number(e.target.value) } }))
                        }
                        className="w-20 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900"
                        aria-label={`${t.platform}-bodyMax`}
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        type="number"
                        min={0}
                        value={d.hashtagMax}
                        onChange={(e) =>
                          setTplDraft((p) => ({ ...p, [t.platform]: { ...d, hashtagMax: Number(e.target.value) } }))
                        }
                        className="w-16 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900"
                        aria-label={`${t.platform}-hashtagMax`}
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        value={d.imageSpec}
                        onChange={(e) =>
                          setTplDraft((p) => ({ ...p, [t.platform]: { ...d, imageSpec: e.target.value } }))
                        }
                        className="w-52 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900"
                        aria-label={`${t.platform}-imageSpec`}
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        value={d.notes}
                        onChange={(e) =>
                          setTplDraft((p) => ({ ...p, [t.platform]: { ...d, notes: e.target.value } }))
                        }
                        className="w-40 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-900"
                        aria-label={`${t.platform}-notes`}
                      />
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => saveTemplate(d)}
                        disabled={busy === `tpl-${t.platform}`}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:border-gray-400 disabled:opacity-50"
                      >
                        {busy === `tpl-${t.platform}` ? '保存中…' : '保存'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── 4) 变更审计 ── */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <h3 className="text-base font-semibold text-gray-900">权限变更审计</h3>
        <p className="mt-1 text-sm text-gray-500">最近 40 条：谁在什么时候改了什么，带旧值 / 新值快照。</p>
        <ul className="mt-4 space-y-2">
          {audit.map((a) => (
            <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm">
              <span className="rounded bg-white px-1.5 py-0.5 text-[0.68rem] text-gray-700 ring-1 ring-gray-200">
                {a.actionLabel}
              </span>
              <span className="text-gray-800">{a.target ?? '—'}</span>
              <span className="text-xs text-gray-400">by {a.actorName ?? '系统'}</span>
              <span className="ml-auto text-xs text-gray-400">{fmtTime(a.createdAt)}</span>
            </li>
          ))}
          {audit.length === 0 && (
            <li className="rounded-lg border border-dashed border-gray-300 px-3 py-6 text-center text-sm text-gray-400">
              还没有变更记录。改动角色、授权或平台模板后会在这里留痕。
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
