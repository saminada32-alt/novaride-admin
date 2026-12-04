'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { payoutsApi } from '@/lib/api';
import { apiErrorMessage, formatCurrency } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { panel } from '@/lib/panel-styles';

type Row = {
    driverId: number;
    driverName: string;
    driverPhone: string;
    balance: number;
    legitimate: number;
    excess: number;
    status: 'ok' | 'inflated' | 'short';
    breakdown: {
        confirmedShamCash: number;
        unconfirmedShamCash: number;
        cashFares: number;
        bonusesAndReferrals: number;
        cancellationPayouts: number;
        pendingPayouts: number;
        paidPayouts: number;
    };
};

const COLORS = { ok: '#22c55e', inflated: '#ef4444', short: '#f59e0b' } as const;

/**
 * Compares each driver's withdrawable balance with what is backed by money
 * the platform really holds. Old balances counted every completed ride's
 * fare (cash rides and unpaid Sham Cash included), so some may be too high.
 * Nothing changes until an admin corrects a balance, with a written reason.
 */
export function ReconciliationTab() {
    const { isAr } = useI18n();
    const [rows, setRows] = useState<Row[]>([]);
    const [loading, setLoading] = useState(true);
    const [onlyIssues, setOnlyIssues] = useState(true);
    const [open, setOpen] = useState<number | null>(null);
    const [fixing, setFixing] = useState<Row | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await payoutsApi.getReconciliation();
            setRows(Array.isArray(res.data) ? res.data : []);
        } catch (e) {
            toast.error(apiErrorMessage(e, isAr ? 'تعذّر تحميل التسوية' : 'Could not load reconciliation'));
        } finally {
            setLoading(false);
        }
    }, [isAr]);

    useEffect(() => { load(); }, [load]);

    const issues = useMemo(() => rows.filter((r) => r.status !== 'ok'), [rows]);
    const inflatedTotal = useMemo(
        () => rows.filter((r) => r.status === 'inflated').reduce((a, r) => a + r.excess, 0),
        [rows],
    );
    const shown = onlyIssues ? issues : rows;

    return (
        <div>
            <div style={{ ...panel.cardSubtle, padding: '14px 18px', marginBottom: 16, fontSize: 13, lineHeight: 1.8, ...panel.textSecondary }}>
                {isAr
                    ? 'قبل ربط الدفع بالتأكيد، كان كل مبلغ رحلة مكتملة يُضاف لرصيد السائق — بما فيها الرحلات النقدية (المبلغ معه أصلاً) ورحلات شام كاش التي لم يدفعها أحد. هنا نقارن كل رصيد بما هو مغطّى فعلاً بأموال وصلت: مدفوعات شام كاش المؤكدة + المكافآت + تعويضات الإلغاء − ما سُحب أو طُلب سحبه. هذه صفحة عرض فقط، ولا يتغير أي رصيد قبل أن تصحّحه أنت.'
                    : 'Before payments were tied to confirmation, every completed ride was added to the driver\'s balance — including cash rides and Sham Cash rides nobody had paid. This compares each balance with what is backed by money that really arrived: confirmed Sham Cash + bonuses + cancellation payouts − payouts requested or paid. View only: no balance changes until you correct it.'}
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
                <div style={{ ...panel.card, padding: '12px 16px', borderInlineStart: `4px solid ${issues.length ? '#ef4444' : '#22c55e'}` }}>
                    <p style={{ fontSize: 12, ...panel.textMuted }}>{isAr ? 'سائقون بحاجة لمراجعة' : 'Drivers to review'}</p>
                    <p style={{ fontSize: 22, fontWeight: 800 }}>{issues.length}</p>
                </div>
                <div style={{ ...panel.card, padding: '12px 16px', borderInlineStart: '4px solid #ef4444' }}>
                    <p style={{ fontSize: 12, ...panel.textMuted }}>{isAr ? 'إجمالي الزيادة عن المغطّى' : 'Total above what is backed'}</p>
                    <p style={{ fontSize: 22, fontWeight: 800, color: inflatedTotal ? '#ef4444' : undefined }}>{formatCurrency(inflatedTotal)}</p>
                </div>
                <label style={{ marginInlineStart: 'auto', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer', ...panel.textSecondary }}>
                    <input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />
                    {isAr ? 'أظهر المشبوهة فقط' : 'Only show mismatches'}
                </label>
            </div>

            {loading ? (
                <p style={{ ...panel.textMuted, padding: 20 }}>{isAr ? 'جاري التحميل...' : 'Loading...'}</p>
            ) : shown.length === 0 ? (
                <div style={{ ...panel.card, padding: 32, textAlign: 'center', ...panel.textMuted }}>
                    {isAr ? 'كل الأرصدة مطابقة لما هو مغطّى' : 'Every balance matches what is backed'}
                </div>
            ) : (
                <div style={{ ...panel.card, overflow: 'hidden' }}>
                    {shown.map((r) => {
                        const c = COLORS[r.status];
                        const risky = r.status === 'inflated' && r.breakdown.pendingPayouts > 0;
                        return (
                            <div key={r.driverId} style={{ borderBottom: '1px solid var(--border)' }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px' }}>
                                    <div style={{ minWidth: 180 }}>
                                        <p style={{ fontSize: 14, fontWeight: 700 }}>{r.driverName || `#${r.driverId}`}</p>
                                        <p style={{ fontSize: 12, ...panel.textMuted }}>{r.driverPhone}</p>
                                        {risky && (
                                            <p style={{ fontSize: 12, marginTop: 4, color: '#ef4444', fontWeight: 700 }}>
                                                {isAr
                                                    ? `لديه طلب سحب معلّق (${formatCurrency(r.breakdown.pendingPayouts)}) — راجع قبل الموافقة`
                                                    : `Has a pending payout (${formatCurrency(r.breakdown.pendingPayouts)}) — review before approving`}
                                            </p>
                                        )}
                                    </div>
                                    <Cell label={isAr ? 'الرصيد الحالي' : 'Current balance'} value={formatCurrency(r.balance)} />
                                    <Cell label={isAr ? 'المغطّى فعلاً' : 'Backed by money'} value={formatCurrency(r.legitimate)} />
                                    <Cell label={isAr ? 'الفرق' : 'Difference'} value={`${r.excess > 0 ? '+' : ''}${formatCurrency(r.excess)}`} color={c} />
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        <button onClick={() => setOpen(open === r.driverId ? null : r.driverId)} style={ghost}>
                                            {isAr ? 'التفاصيل' : 'Details'}
                                        </button>
                                        {r.status !== 'ok' && (
                                            <button onClick={() => setFixing(r)} style={{ ...ghost, borderColor: c, color: c }}>
                                                {isAr ? 'تصحيح الرصيد' : 'Correct balance'}
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {open === r.driverId && (
                                    <div style={{ padding: '4px 18px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, fontSize: 12 }}>
                                        <Line l={isAr ? 'شام كاش مؤكد' : 'Confirmed Sham Cash'} v={r.breakdown.confirmedShamCash} sign="+" />
                                        <Line l={isAr ? 'مكافآت وإحالات' : 'Bonuses & referrals'} v={r.breakdown.bonusesAndReferrals} sign="+" />
                                        <Line l={isAr ? 'تعويضات إلغاء' : 'Cancellation payouts'} v={r.breakdown.cancellationPayouts} sign="+" />
                                        <Line l={isAr ? 'سحوبات مدفوعة' : 'Paid payouts'} v={r.breakdown.paidPayouts} sign="−" />
                                        <Line l={isAr ? 'سحوبات معلّقة' : 'Pending payouts'} v={r.breakdown.pendingPayouts} sign="−" />
                                        <Line l={isAr ? 'رحلات نقدية (لا تُحتسب)' : 'Cash rides (not counted)'} v={r.breakdown.cashFares} muted />
                                        <Line l={isAr ? 'شام كاش غير مؤكد (لا يُحتسب)' : 'Unconfirmed Sham Cash (not counted)'} v={r.breakdown.unconfirmedShamCash} muted />
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {fixing && (
                <AdjustDialog
                    row={fixing}
                    onClose={() => setFixing(null)}
                    onDone={() => { setFixing(null); load(); }}
                />
            )}
        </div>
    );
}

const ghost = {
    padding: '7px 12px', borderRadius: 10, cursor: 'pointer', fontSize: 12, fontWeight: 700,
    background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-2)',
} as const;

function Cell({ label, value, color }: { label: string; value: string; color?: string }) {
    return (
        <div style={{ minWidth: 120 }}>
            <p style={{ fontSize: 11, ...panel.textMuted }}>{label}</p>
            <p style={{ fontSize: 15, fontWeight: 800, color }}>{value}</p>
        </div>
    );
}

function Line({ l, v, sign, muted }: { l: string; v: number; sign?: string; muted?: boolean }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, ...(muted ? panel.textMuted : panel.textSecondary) }}>
            <span>{l}</span>
            <b>{sign ?? ''} {formatCurrency(v)}</b>
        </div>
    );
}

function AdjustDialog({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
    const { isAr } = useI18n();
    const suggested = -row.excess; // bring the balance to what is backed
    const [amount, setAmount] = useState(String(suggested));
    const [reason, setReason] = useState(
        isAr ? 'تصحيح رصيد: مبالغ رحلات نقدية/غير مؤكدة أُضيفت قبل ربط الدفع بالتأكيد' : 'Correction: cash/unconfirmed ride fares credited before payments were tied to confirmation',
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const n = Number(amount);
    const valid = Number.isFinite(n) && n !== 0 && reason.trim().length >= 5;
    const after = row.balance + (Number.isFinite(n) ? n : 0);

    async function submit() {
        setBusy(true);
        setError(null);
        try {
            await payoutsApi.adjustBalance(row.driverId, { amount: n, reason: reason.trim() });
            toast.success(isAr ? 'تم تصحيح الرصيد' : 'Balance corrected');
            onDone();
        } catch (e) {
            setError(apiErrorMessage(e, isAr ? 'فشل التصحيح' : 'Failed'));
        } finally {
            setBusy(false);
        }
    }

    const input = { ...panel.input, width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: 14 } as const;

    return (
        <div role="dialog" aria-modal="true"
            style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
            onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <div style={{ ...panel.card, width: 'min(520px, 100%)', padding: 22 }}>
                <h2 style={{ fontSize: 18, fontWeight: 800 }}>{isAr ? 'تصحيح رصيد السائق' : 'Correct driver balance'}</h2>
                <p style={{ fontSize: 13, marginTop: 4, ...panel.textSecondary }}>
                    {row.driverName || `#${row.driverId}`} · {isAr ? 'الرصيد الحالي' : 'current'} <b>{formatCurrency(row.balance)}</b>
                </p>

                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, margin: '14px 0 6px', ...panel.textSecondary }}>
                    {isAr ? 'المبلغ (سالب = خصم)' : 'Amount (negative = deduct)'}
                </label>
                <input value={amount} onChange={(e) => setAmount(e.target.value)} style={input} dir="ltr" inputMode="numeric" />
                <p style={{ fontSize: 12, marginTop: 6, ...panel.textMuted }}>
                    {isAr ? 'الرصيد بعد التصحيح' : 'Balance after'}: <b style={{ color: after < 0 ? '#ef4444' : undefined }}>{formatCurrency(after)}</b>
                    {' · '}{isAr ? 'المقترح يوصله لما هو مغطّى' : 'the suggested amount brings it to what is backed'}
                </p>

                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, margin: '14px 0 6px', ...panel.textSecondary }}>
                    {isAr ? 'السبب (يُسجَّل باسمك)' : 'Reason (recorded under your name)'}
                </label>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} style={{ ...input, resize: 'vertical' }} />

                {error && <p style={{ fontSize: 13, marginTop: 12, color: '#ef4444' }}>{error}</p>}

                <div style={{ display: 'flex', gap: 10, marginTop: 18, justifyContent: 'flex-end' }}>
                    <button onClick={onClose} disabled={busy} style={ghost}>{isAr ? 'إلغاء' : 'Cancel'}</button>
                    <button onClick={submit} disabled={!valid || busy} style={{
                        padding: '9px 16px', borderRadius: 10, border: 0, fontWeight: 800, fontSize: 13,
                        background: '#ef4444', color: '#fff', cursor: valid && !busy ? 'pointer' : 'not-allowed', opacity: valid && !busy ? 1 : 0.5,
                    }}>
                        {busy ? '…' : isAr ? 'نفّذ التصحيح' : 'Apply correction'}
                    </button>
                </div>
            </div>
        </div>
    );
}
