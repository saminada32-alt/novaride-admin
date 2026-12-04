'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { walletApi } from '@/lib/api';
import { apiErrorMessage } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { panel } from '@/lib/panel-styles';
import { AdminMediaImage, adminMediaSrc } from '@/components/ui/AdminMediaImage';

export type ApprovableTopup = {
    id: number;
    amount: number | string;
    method: 'sham_cash' | 'bank' | 'cash';
    reference?: string;
    receiptUrl?: string | null;
};

type Accounts = {
    currencySymbol?: string;
    shamCash?: { phone?: string; accountId?: string; accountName?: string };
    bank?: { bankName?: string; accountName?: string; accountNumber?: string };
};

const fmt = (n: number) => n.toLocaleString('en-US');

/**
 * Approving a top-up adds real money to a driver's wallet. The admin has to
 * look the transfer up in the receiving account, copy its transaction number
 * (one number can only ever back one top-up) and state what actually arrived.
 */
export function TopupApproveDialog({
    request, driverLabel, onClose, onDone,
}: {
    request: ApprovableTopup;
    driverLabel: string;
    onClose: () => void;
    onDone: () => void;
}) {
    const { isAr } = useI18n();
    const claimed = Number(request.amount);
    const [txRef, setTxRef] = useState('');
    const [received, setReceived] = useState(String(claimed));
    const [verified, setVerified] = useState(false);
    const [accounts, setAccounts] = useState<Accounts | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        walletApi.getReceivingAccounts().then((r) => setAccounts(r.data)).catch(() => setAccounts(null));
    }, []);

    const needsRef = request.method === 'sham_cash';
    const receivedNum = Number(received);
    const validAmount = Number.isFinite(receivedNum) && receivedNum > 0;
    const refOk = !needsRef || txRef.trim().length >= 4;
    const canSubmit = verified && validAmount && refOk && !busy;
    const differs = validAmount && receivedNum !== claimed;
    const full = adminMediaSrc(request.receiptUrl);

    async function submit() {
        setBusy(true);
        setError(null);
        try {
            await walletApi.approveTopup(request.id, {
                verified: true,
                transactionRef: txRef.trim() || undefined,
                receivedAmount: receivedNum,
            });
            toast.success(isAr ? 'تم شحن رصيد السائق' : 'Driver wallet topped up');
            onDone();
        } catch (e) {
            setError(apiErrorMessage(e, isAr ? 'فشل الاعتماد' : 'Approval failed'));
        } finally {
            setBusy(false);
        }
    }

    const label = { fontSize: 12, fontWeight: 700, marginBottom: 6, display: 'block', ...panel.textSecondary } as const;
    const input = { ...panel.input, width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: 14 } as const;

    return (
        <div
            role="dialog"
            aria-modal="true"
            style={{
                position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
            }}
            onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
        >
            <div style={{ ...panel.card, width: 'min(560px, 100%)', maxHeight: '92vh', overflowY: 'auto', padding: 22 }}>
                <h2 style={{ fontSize: 18, fontWeight: 800, ...panel.text }}>
                    {isAr ? 'اعتماد طلب الشحن' : 'Approve top-up'}
                </h2>
                <p style={{ fontSize: 13, marginTop: 4, ...panel.textSecondary }}>
                    {driverLabel} · {isAr ? 'طلب' : 'asked for'} <b>{fmt(claimed)}</b>
                </p>

                {full && (
                    <a href={full} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 14 }}
                        title={isAr ? 'افتح الصورة كاملة' : 'Open full image'}>
                        <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)', maxHeight: 260 }}>
                            <AdminMediaImage path={request.receiptUrl} alt="receipt" width="100%" height={260}
                                style={{ objectFit: 'contain', background: 'var(--bg-hover)' }} />
                        </div>
                    </a>
                )}

                <div style={{ ...panel.cardSubtle, padding: '12px 14px', marginTop: 14, fontSize: 13, lineHeight: 1.8 }}>
                    <b>{isAr ? 'تحقق قبل الاعتماد' : 'Check before approving'}</b>
                    <ol style={{ margin: '6px 0 0', paddingInlineStart: 18, ...panel.textSecondary }}>
                        <li>
                            {isAr ? 'افتح حساب' : 'Open the'}{' '}
                            {request.method === 'bank' ? (isAr ? 'البنك' : 'bank account') : (isAr ? 'شام كاش المستلِم' : 'receiving Sham Cash account')}
                            {request.method === 'sham_cash' && (accounts?.shamCash?.accountId || accounts?.shamCash?.phone) && (
                                <> ({accounts.shamCash.accountId || accounts.shamCash.phone}{accounts.shamCash.accountName ? ` · ${accounts.shamCash.accountName}` : ''})</>
                            )}
                            {request.method === 'bank' && accounts?.bank?.accountNumber && (
                                <> ({accounts.bank.bankName} · {accounts.bank.accountNumber})</>
                            )}
                        </li>
                        <li>{isAr ? 'ابحث عن التحويل الوارد بنفس المبلغ ووقت الإرسال' : 'Find the incoming transfer with the same amount and time'}</li>
                        <li>{isAr ? 'انسخ رقم العملية من سجل الحساب (وليس من الصورة فقط)' : 'Copy its transaction number from the account history, not only from the screenshot'}</li>
                    </ol>
                </div>

                <div style={{ marginTop: 14 }}>
                    <label style={label}>
                        {isAr ? 'رقم العملية' : 'Transaction number'}{needsRef ? ' *' : ` (${isAr ? 'اختياري' : 'optional'})`}
                    </label>
                    <input value={txRef} onChange={(e) => setTxRef(e.target.value)} style={input} dir="ltr"
                        placeholder={isAr ? 'مثال: 1234567890' : 'e.g. 1234567890'} />
                </div>

                <div style={{ marginTop: 12 }}>
                    <label style={label}>{isAr ? 'المبلغ الذي وصل فعلاً' : 'Amount that actually arrived'}</label>
                    <input value={received} onChange={(e) => setReceived(e.target.value)} style={input} dir="ltr" inputMode="numeric" />
                    {differs && (
                        <p style={{ fontSize: 12, marginTop: 6, color: '#f59e0b' }}>
                            {isAr
                                ? `يختلف عن المبلغ المطلوب (${fmt(claimed)}) — سيُشحن ${fmt(receivedNum)} فقط`
                                : `Differs from the requested ${fmt(claimed)} — only ${fmt(receivedNum)} will be credited`}
                        </p>
                    )}
                </div>

                <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 16, fontSize: 13, cursor: 'pointer', ...panel.text }}>
                    <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} style={{ marginTop: 3 }} />
                    <span>
                        {isAr
                            ? 'تأكدت بنفسي أن المبلغ وصل فعلاً إلى حسابنا (وليس فقط من صورة الإشعار)'
                            : 'I checked myself that the money really arrived in our account (not just from the screenshot)'}
                    </span>
                </label>

                {error && <p style={{ fontSize: 13, marginTop: 12, color: '#ef4444' }}>{error}</p>}

                <div style={{ display: 'flex', gap: 10, marginTop: 18, justifyContent: 'flex-end' }}>
                    <button onClick={onClose} disabled={busy} style={{
                        padding: '10px 18px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 13,
                        background: 'transparent', border: '1px solid var(--border)', ...panel.textSecondary,
                    }}>
                        {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button onClick={submit} disabled={!canSubmit} style={{
                        padding: '10px 18px', borderRadius: 10, border: 0, fontWeight: 800, fontSize: 13,
                        background: '#22c55e', color: '#052e16',
                        cursor: canSubmit ? 'pointer' : 'not-allowed', opacity: canSubmit ? 1 : 0.5,
                    }}>
                        {busy ? '…' : isAr ? `اشحن ${validAmount ? fmt(receivedNum) : ''}` : `Credit ${validAmount ? fmt(receivedNum) : ''}`}
                    </button>
                </div>
            </div>
        </div>
    );
}
