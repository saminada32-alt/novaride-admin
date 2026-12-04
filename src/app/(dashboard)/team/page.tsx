'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Header } from '@/components/layout/Header';
import { adminTeamApi } from '@/lib/api';
import { apiErrorMessage } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/lib/i18n';
import { panel } from '@/lib/panel-styles';
import type { Admin, AdminRole } from '@/lib/types';

const ROLES: AdminRole[] = ['SUPERADMIN', 'ADMIN', 'SUPPORT'];

const ROLE_INFO: Record<AdminRole, { ar: string; en: string; descAr: string; descEn: string; color: string }> = {
    SUPERADMIN: {
        ar: 'مدير عام', en: 'Super admin', color: '#a855f7',
        descAr: 'كل شيء، بما فيه إدارة الفريق والإعدادات وتسعير الرحلات.',
        descEn: 'Everything, including the team, settings and pricing.',
    },
    ADMIN: {
        ar: 'مدير تشغيل', en: 'Operations admin', color: '#6366f1',
        descAr: 'التشغيل اليومي: الرحلات والسائقين والمالية واعتماد الشحن والسحب والتوثيق. بدون إدارة الفريق والإعدادات.',
        descEn: 'Day-to-day: rides, drivers, finance, top-ups, payouts and verification. No team or settings.',
    },
    SUPPORT: {
        ar: 'دعم', en: 'Support', color: '#22c55e',
        descAr: 'عرض الرحلات والسائقين والركاب والرد على الشكاوى والدردشة. بدون أي صفحة مالية أو تعديل.',
        descEn: 'View rides, drivers and riders, answer complaints and chat. No money pages, no edits.',
    },
};

type Dialog =
    | { kind: 'create' }
    | { kind: 'password'; admin: Admin }
    | null;

export default function TeamPage() {
    const { isAr } = useI18n();
    const { user } = useAuth();
    const [admins, setAdmins] = useState<Admin[]>([]);
    const [loading, setLoading] = useState(true);
    const [dialog, setDialog] = useState<Dialog>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    const load = useCallback(async () => {
        try {
            const res = await adminTeamApi.list();
            setAdmins(Array.isArray(res.data) ? res.data : []);
        } catch (e) {
            toast.error(apiErrorMessage(e, isAr ? 'تعذّر تحميل الفريق' : 'Could not load the team'));
        } finally {
            setLoading(false);
        }
    }, [isAr]);

    useEffect(() => { if (user?.role === 'SUPERADMIN') load(); else if (user) setLoading(false); }, [user, load]);

    async function act(id: number, fn: () => Promise<unknown>, okMsg: string) {
        setBusyId(id);
        try {
            await fn();
            toast.success(okMsg);
            await load();
        } catch (e) {
            toast.error(apiErrorMessage(e, isAr ? 'فشل التنفيذ' : 'Failed'));
        } finally {
            setBusyId(null);
        }
    }

    if (user && user.role !== 'SUPERADMIN') {
        return (
            <>
                <Header title={isAr ? 'الفريق والصلاحيات' : 'Team & Roles'} />
                <div style={panel.page}>
                    <div style={{ ...panel.card, padding: 32, textAlign: 'center', ...panel.textMuted }}>
                        {isAr ? 'هذه الصفحة للمدير العام فقط' : 'Only a super admin can manage the team'}
                    </div>
                </div>
            </>
        );
    }

    const ghost = {
        padding: '6px 11px', borderRadius: 9, cursor: 'pointer', fontSize: 12, fontWeight: 700,
        background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-2)',
    } as const;

    return (
        <>
            <Header title={isAr ? 'الفريق والصلاحيات' : 'Team & Roles'} />
            <div style={panel.page}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 22 }}>
                    {ROLES.map((r) => (
                        <div key={r} style={{ ...panel.card, padding: '14px 18px', borderInlineStart: `4px solid ${ROLE_INFO[r].color}` }}>
                            <p style={{ fontSize: 14, fontWeight: 800, color: ROLE_INFO[r].color }}>{isAr ? ROLE_INFO[r].ar : ROLE_INFO[r].en}</p>
                            <p style={{ fontSize: 12, marginTop: 4, lineHeight: 1.7, ...panel.textSecondary }}>{isAr ? ROLE_INFO[r].descAr : ROLE_INFO[r].descEn}</p>
                        </div>
                    ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                    <p style={{ fontSize: 13, ...panel.textMuted }}>
                        {isAr
                            ? 'كل تغيير هنا يُسجَّل في سجل التدقيق. الحساب المعطَّل يخرج من اللوحة فوراً.'
                            : 'Every change here is recorded in the audit log. A disabled account is signed out immediately.'}
                    </p>
                    <button onClick={() => setDialog({ kind: 'create' })} style={{
                        padding: '9px 16px', borderRadius: 10, border: 0, cursor: 'pointer', fontWeight: 800, fontSize: 13,
                        background: 'var(--accent)', color: '#fff',
                    }}>
                        {isAr ? '+ إضافة عضو' : '+ Add member'}
                    </button>
                </div>

                {loading ? (
                    <p style={{ ...panel.textMuted, padding: 20 }}>{isAr ? 'جاري التحميل...' : 'Loading...'}</p>
                ) : (
                    <div style={{ ...panel.card, overflow: 'hidden' }}>
                        {admins.map((a) => {
                            const me = a.id === user?.id;
                            const info = ROLE_INFO[a.role];
                            const disabled = a.isActive === false;
                            return (
                                <div key={a.id} style={{
                                    display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between',
                                    padding: '14px 18px', borderBottom: '1px solid var(--border)', opacity: disabled ? 0.6 : 1,
                                }}>
                                    <div style={{ minWidth: 220 }}>
                                        <p style={{ fontSize: 14, fontWeight: 700 }} dir="ltr">
                                            {a.email}{me ? (isAr ? '  (أنت)' : '  (you)') : ''}
                                        </p>
                                        <p style={{ fontSize: 12, marginTop: 2, ...panel.textMuted }}>
                                            {a.mfaEnabled ? (isAr ? 'التحقق بخطوتين مفعّل' : '2-step verification on') : (isAr ? 'بدون تحقق بخطوتين' : 'No 2-step verification')}
                                            {a.createdAt ? ` · ${new Date(a.createdAt).toLocaleDateString(isAr ? 'ar-SY' : 'en-GB')}` : ''}
                                            {disabled ? ` · ${isAr ? 'معطّل' : 'Disabled'}` : ''}
                                        </p>
                                    </div>

                                    <select
                                        value={a.role}
                                        disabled={me || busyId === a.id}
                                        onChange={(e) => act(a.id, () => adminTeamApi.setRole(a.id, e.target.value), isAr ? 'تم تغيير الدور' : 'Role changed')}
                                        style={{ ...panel.input, padding: '7px 10px', borderRadius: 9, fontSize: 13, color: info.color, fontWeight: 700 }}
                                    >
                                        {ROLES.map((r) => <option key={r} value={r}>{isAr ? ROLE_INFO[r].ar : ROLE_INFO[r].en}</option>)}
                                    </select>

                                    {!me && (
                                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                            <button style={ghost} disabled={busyId === a.id} onClick={() => setDialog({ kind: 'password', admin: a })}>
                                                {isAr ? 'كلمة مرور جديدة' : 'New password'}
                                            </button>
                                            {a.mfaEnabled && (
                                                <button style={ghost} disabled={busyId === a.id} onClick={() => {
                                                    if (window.confirm(isAr ? `إيقاف التحقق بخطوتين لـ ${a.email}؟` : `Turn off 2-step verification for ${a.email}?`)) {
                                                        act(a.id, () => adminTeamApi.resetMfa(a.id), isAr ? 'تم إيقاف التحقق بخطوتين' : '2-step verification turned off');
                                                    }
                                                }}>
                                                    {isAr ? 'إعادة ضبط MFA' : 'Reset MFA'}
                                                </button>
                                            )}
                                            <button
                                                disabled={busyId === a.id}
                                                onClick={() => act(a.id, () => adminTeamApi.setActive(a.id, disabled), disabled ? (isAr ? 'تم تفعيل الحساب' : 'Account enabled') : (isAr ? 'تم تعطيل الحساب' : 'Account disabled'))}
                                                style={{ ...ghost, borderColor: disabled ? '#22c55e' : '#ef4444', color: disabled ? '#22c55e' : '#ef4444' }}
                                            >
                                                {disabled ? (isAr ? 'تفعيل' : 'Enable') : (isAr ? 'تعطيل' : 'Disable')}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {dialog?.kind === 'create' && (
                <MemberDialog
                    title={isAr ? 'إضافة عضو للفريق' : 'Add a team member'}
                    withEmail
                    withRole
                    onClose={() => setDialog(null)}
                    onSubmit={async (v) => {
                        await adminTeamApi.create({ email: v.email!, password: v.password, role: v.role! });
                        toast.success(isAr ? 'تمت إضافة العضو' : 'Member added');
                        setDialog(null);
                        load();
                    }}
                />
            )}
            {dialog?.kind === 'password' && (
                <MemberDialog
                    title={`${isAr ? 'كلمة مرور جديدة لـ' : 'New password for'} ${dialog.admin.email}`}
                    onClose={() => setDialog(null)}
                    onSubmit={async (v) => {
                        await adminTeamApi.resetPassword(dialog.admin.id, v.password);
                        toast.success(isAr ? 'تم تغيير كلمة المرور' : 'Password changed');
                        setDialog(null);
                    }}
                />
            )}
        </>
    );
}

function MemberDialog({
    title, withEmail, withRole, onClose, onSubmit,
}: {
    title: string;
    withEmail?: boolean;
    withRole?: boolean;
    onClose: () => void;
    onSubmit: (v: { email?: string; password: string; role?: string }) => Promise<void>;
}) {
    const { isAr } = useI18n();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState<string>('SUPPORT');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const valid = password.length >= 8 && (!withEmail || /\S+@\S+\.\S+/.test(email));
    const input = { ...panel.input, width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: 14 } as const;
    const label = { display: 'block', fontSize: 12, fontWeight: 700, margin: '12px 0 6px', ...panel.textSecondary } as const;

    async function submit() {
        setBusy(true);
        setError(null);
        try {
            await onSubmit({ email: email.trim(), password, role });
        } catch (e) {
            setError(apiErrorMessage(e, isAr ? 'فشل التنفيذ' : 'Failed'));
            setBusy(false);
        }
    }

    return (
        <div role="dialog" aria-modal="true"
            style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
            onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <div style={{ ...panel.card, width: 'min(460px, 100%)', padding: 22 }}>
                <h2 style={{ fontSize: 17, fontWeight: 800 }}>{title}</h2>

                {withEmail && (
                    <>
                        <label style={label}>{isAr ? 'البريد الإلكتروني' : 'Email'}</label>
                        <input value={email} onChange={(e) => setEmail(e.target.value)} style={input} dir="ltr" type="email" autoComplete="off" />
                    </>
                )}
                <label style={label}>{isAr ? 'كلمة المرور (8 أحرف على الأقل)' : 'Password (at least 8 characters)'}</label>
                <input value={password} onChange={(e) => setPassword(e.target.value)} style={input} dir="ltr" type="password" autoComplete="new-password" />
                {withRole && (
                    <>
                        <label style={label}>{isAr ? 'الدور' : 'Role'}</label>
                        <select value={role} onChange={(e) => setRole(e.target.value)} style={input}>
                            {ROLES.map((r) => <option key={r} value={r}>{isAr ? ROLE_INFO[r].ar : ROLE_INFO[r].en}</option>)}
                        </select>
                    </>
                )}
                <p style={{ fontSize: 12, marginTop: 10, ...panel.textMuted }}>
                    {isAr ? 'أبلغ العضو بكلمة المرور بطريقة آمنة، وانصحه بتغييرها وتفعيل التحقق بخطوتين من الإعدادات.' : 'Share the password securely and ask them to change it and turn on 2-step verification in Settings.'}
                </p>

                {error && <p style={{ fontSize: 13, marginTop: 10, color: '#ef4444' }}>{error}</p>}

                <div style={{ display: 'flex', gap: 10, marginTop: 18, justifyContent: 'flex-end' }}>
                    <button onClick={onClose} disabled={busy} style={{ padding: '9px 16px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 13, background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-2)' }}>
                        {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button onClick={submit} disabled={!valid || busy} style={{
                        padding: '9px 16px', borderRadius: 10, border: 0, fontWeight: 800, fontSize: 13,
                        background: 'var(--accent)', color: '#fff', cursor: valid && !busy ? 'pointer' : 'not-allowed', opacity: valid && !busy ? 1 : 0.5,
                    }}>
                        {busy ? '…' : isAr ? 'حفظ' : 'Save'}
                    </button>
                </div>
            </div>
        </div>
    );
}
