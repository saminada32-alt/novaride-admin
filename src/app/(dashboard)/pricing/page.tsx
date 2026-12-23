'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/lib/i18n';
import { Header } from '@/components/layout/Header';
import { pricingApi } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';

/* ───────────────────────── types ───────────────────────── */

// Fields hold what was typed (strings), so "2." survives while typing; they are converted on save.
type Num = number | string;

type PeakRule = { start: string; end: string; multiplier: Num; label?: string };
type SurgeTier = { minRatio: Num; multiplier: Num; level: string };

type PricingConfig = {
    roundingStep: Num;
    crossZoneSurchargePercent: Num;
    useGoogleDistance: boolean;
    vehicleMultipliers: Record<string, Num>;
    peakHours: PeakRule[];
    geoSurgeEnabled: boolean;
    geoSurgeMinDrivers: Num;
    geoSurgeTiers: SurgeTier[];
    demandSurgeEnabled: boolean;
    demandSurgeThreshold: Num;
    demandSurgeMultiplier: Num;
    demandSurgeHighMultiplier: Num;
    waitingFreeMinutes: Num;
    waitingFeePerMinute: Num;
    noShowWaitMinutes: Num;
    noShowFee: Num;
    stopFeePerStop: Num;
    cancelFeeSearching: Num;
    cancelFeeAssigned: Num;
    cancelFeeArrivedPercent: Num;
    cancelFeeArrived: Num;
    cancelFeeOnboard: Num;
    cancelFeeDriverShare: Num;
    driverCancelCompensation: Num;
    [k: string]: unknown;
};

type SurgeZone = { code: string; surgeMultiplier: number | string };

type Zone = {
    id: number;
    code: string;
    labelAr: string;
    labelEn: string;
    baseFare: Num;
    pricePerKm: Num;
    pricePerMinute: Num;
    avgSpeedKmh: Num;
    active: boolean;
};

/** Config fields this page edits (all are accepted by UpdatePricingConfigDto in novaride-api). */
const CONFIG_KEYS = [
    'roundingStep', 'crossZoneSurchargePercent', 'useGoogleDistance', 'vehicleMultipliers', 'peakHours',
    'geoSurgeEnabled', 'geoSurgeMinDrivers', 'geoSurgeTiers', 'demandSurgeEnabled', 'demandSurgeThreshold',
    'demandSurgeMultiplier', 'demandSurgeHighMultiplier', 'waitingFreeMinutes', 'waitingFeePerMinute',
    'noShowWaitMinutes', 'noShowFee', 'stopFeePerStop', 'cancelFeeSearching', 'cancelFeeAssigned',
    'cancelFeeArrivedPercent', 'cancelFeeArrived', 'cancelFeeOnboard', 'cancelFeeDriverShare',
    'driverCancelCompensation',
] as const;

const ZONE_KEYS = ['baseFare', 'pricePerKm', 'pricePerMinute', 'avgSpeedKmh'] as const;

const VEHICLE_NAMES: Record<string, { ar: string; en: string; rider: boolean }> = {
    car: { ar: 'سيارة عادية', en: 'Car', rider: true },
    taxi: { ar: 'تكسي أصفر', en: 'Yellow taxi', rider: true },
    suv: { ar: 'جيب', en: 'SUV', rider: true },
    vip: { ar: 'VIP', en: 'VIP', rider: true },
    airport: { ar: 'سيارة مطار', en: 'Airport', rider: true },
    women: { ar: 'سيارة نسائية', en: 'Women', rider: true },
    van: { ar: 'فان', en: 'Van', rider: true },
    microbus: { ar: 'مكرو', en: 'Microbus', rider: true },
    motor: { ar: 'موتور', en: 'Motorcycle', rider: true },
    motorcycle: { ar: 'موتور', en: 'Motorcycle', rider: true },
    bike: { ar: 'دراجة', en: 'Bike', rider: false },
    scooter: { ar: 'سكوتر', en: 'Scooter', rider: false },
    wheelchair_accessible: { ar: 'سيارة مجهزة (ذوي الاحتياجات)', en: 'Accessible', rider: false },
    water_tanker: { ar: 'صهريج مياه', en: 'Water tanker', rider: false },
    moving_truck: { ar: 'نقل عفش', en: 'Moving truck', rider: false },
    car_wash: { ar: 'غسيل سيارات', en: 'Car wash', rider: false },
};

const toNum = (v: unknown): number => {
    const n = typeof v === 'string' ? Number(v.trim() === '' ? NaN : v) : Number(v);
    return Number.isFinite(n) ? n : NaN;
};

/* ───────────────────────── small UI pieces ───────────────────────── */

const box: React.CSSProperties = {
    background: 'rgba(255,255,255,0.02)',
    border: '1px solid rgba(255,255,255,0.07)',
    borderRadius: 16,
    padding: 24,
    marginBottom: 16,
};

function Card({ n, title, desc, children }: {
    n?: number; title: string; desc?: string; children: React.ReactNode;
}) {
    return (
        <section style={box}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: '#fff', margin: 0 }}>
                {n != null && (
                    <span style={{
                        display: 'inline-block', width: 24, height: 24, lineHeight: '24px', textAlign: 'center',
                        borderRadius: 12, background: 'rgba(99,102,241,0.25)', color: '#a5b4fc',
                        fontSize: 12, marginInlineEnd: 8,
                    }}>{n}</span>
                )}
                {title}
            </h3>
            {desc && <p style={{ fontSize: 13, color: '#8b8b95', margin: '6px 0 18px', lineHeight: 1.7 }}>{desc}</p>}
            {!desc && <div style={{ height: 14 }} />}
            {children}
        </section>
    );
}

function Field({ label, value, onChange, unit, hint }: {
    label: string; value: Num; onChange: (v: string) => void; unit?: string; hint?: string;
}) {
    return (
        <div style={{ marginBottom: 6 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#d4d4d8', marginBottom: 6 }}>
                {label}
            </label>
            <div style={{ position: 'relative' }}>
                <input
                    inputMode="decimal"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    style={{
                        width: '100%', height: 42, padding: unit ? '0 14px 0 56px' : '0 14px',
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: 10, color: '#f4f4f5', fontSize: 14,
                        boxSizing: 'border-box', direction: 'ltr', textAlign: 'right',
                    }}
                />
                {unit && (
                    <span style={{
                        position: 'absolute', left: 12, top: 0, height: 42, display: 'flex',
                        alignItems: 'center', fontSize: 12, color: '#71717a', pointerEvents: 'none',
                    }}>{unit}</span>
                )}
            </div>
            {hint && <p style={{ fontSize: 12, color: '#71717a', margin: '5px 0 0', lineHeight: 1.6 }}>{hint}</p>}
        </div>
    );
}

function Toggle({ label, checked, onChange, hint }: {
    label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string;
}) {
    return (
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', margin: '4px 0 12px' }}>
            <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
                style={{ marginTop: 3, width: 16, height: 16 }} />
            <span>
                <span style={{ fontSize: 14, color: '#e4e4e7', fontWeight: 600 }}>{label}</span>
                {hint && <span style={{ display: 'block', fontSize: 12, color: '#71717a', marginTop: 3, lineHeight: 1.6 }}>{hint}</span>}
            </span>
        </label>
    );
}

const grid = (cols: number): React.CSSProperties => ({
    display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 14,
});

const miniBtn: React.CSSProperties = {
    background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#d4d4d8',
    borderRadius: 8, padding: '6px 12px', fontSize: 12, cursor: 'pointer',
};

/* ───────────────────────── page ───────────────────────── */

export default function PricingPage() {
    const { isAr } = useI18n();
    const t = (ar: string, en: string) => (isAr ? ar : en);
    const cur = t('ل.س', 'SYP');

    const [config, setConfig] = useState<PricingConfig | null>(null);
    const [zones, setZones] = useState<Zone[]>([]);
    const [snapshot, setSnapshot] = useState('');
    const [surgeMap, setSurgeMap] = useState<SurgeZone[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [special, setSpecial] = useState<SpecialRow[]>([]);
    const [specialSnapshot, setSpecialSnapshot] = useState('');
    const [specialFailed, setSpecialFailed] = useState(false);

    // "Try a price" calculator
    const [calcKm, setCalcKm] = useState<Num>(5);
    const [calcMin, setCalcMin] = useState<Num>(12);
    const [calcZone, setCalcZone] = useState<number | null>(null);

    async function load() {
        setLoading(true);
        try {
            const [cfg, zn, surge, sp] = await Promise.all([
                pricingApi.getConfig(),
                pricingApi.getZones(),
                pricingApi.getSurgeMap().catch(() => ({ data: {} })),
                pricingApi.getSpecialServices().catch(() => null),
            ]);
            const spRows = sp
                ? (sp.data as SpecialRow[]).filter((r) => SPECIAL_LAYOUT[r.serviceType]).map(normaliseSpecial)
                : [];
            setSpecial(spRows);
            setSpecialSnapshot(JSON.stringify(spRows.map((r) => r.rules)));
            setSpecialFailed(!sp);
            // The API sends decimals as "80.00"; show them as 80.
            const clean = (v: unknown) =>
                typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? String(Number(v)) : v;
            const c = { ...cfg.data } as PricingConfig;
            for (const k of CONFIG_KEYS) c[k] = clean(c[k]) as never;
            const z = (zn.data as Zone[]).map((x) => {
                const copy = { ...x } as Record<string, unknown>;
                for (const k of ZONE_KEYS) copy[k] = clean(copy[k]);
                return copy as unknown as Zone;
            });
            setConfig(c);
            setZones(z);
            setSurgeMap(surge.data?.zones ?? []);
            setSnapshot(JSON.stringify({ c: pick(c), z: z.map(pickZone) }));
            setCalcZone((prev) => prev ?? z[0]?.id ?? null);
        } catch {
            toast.error(t('فشل تحميل الأسعار', 'Failed to load pricing'));
        } finally {
            setLoading(false);
        }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { load(); }, []);

    const dirty = useMemo(
        () => !!config && (
            snapshot !== JSON.stringify({ c: pick(config), z: zones.map(pickZone) })
            || specialSnapshot !== JSON.stringify(special.map((r) => r.rules))
        ),
        [config, zones, snapshot, special, specialSnapshot],
    );

    const set = <K extends keyof PricingConfig>(k: K, v: PricingConfig[K]) =>
        setConfig((c) => (c ? { ...c, [k]: v } : c));
    const setZone = (id: number, patch: Partial<Zone>) =>
        setZones((zs) => zs.map((z) => (z.id === id ? { ...z, ...patch } : z)));
    const setSpecialFlat = (type: string, key: keyof SpecialRules, v: string) =>
        setSpecial((rs) => rs.map((r) => (r.serviceType === type ? { ...r, rules: { ...r.rules, [key]: v } } : r)));
    const setSpecialMap = (type: string, key: keyof SpecialRules, k: string, v: string) =>
        setSpecial((rs) => rs.map((r) => (r.serviceType === type
            ? { ...r, rules: { ...r.rules, [key]: { ...(r.rules[key] as Record<string, Num>), [k]: v } } }
            : r)));

    /* ── save ── */
    async function save() {
        if (!config) return;

        const payload: Record<string, unknown> = {};
        for (const k of CONFIG_KEYS) {
            const val = config[k];
            if (val === undefined || val === null) continue;
            if (k === 'vehicleMultipliers') {
                const out: Record<string, number> = {};
                for (const [id, m] of Object.entries(val as Record<string, Num>)) out[id] = toNum(m);
                if (Object.values(out).some((n) => Number.isNaN(n) || n <= 0)) {
                    return toast.error(t('مضاعف نوع المركبة لازم يكون رقم أكبر من صفر', 'Vehicle multipliers must be numbers above 0'));
                }
                payload[k] = out;
            } else if (k === 'peakHours') {
                const out = (val as PeakRule[]).map((r) => ({ ...r, multiplier: toNum(r.multiplier) }));
                if (out.some((r) => Number.isNaN(r.multiplier) || r.multiplier < 1 || !r.start || !r.end)) {
                    return toast.error(t('تحقق من أوقات الذروة: لازم وقت بداية ونهاية ومضاعف 1 أو أكثر', 'Check peak hours: start, end and a multiplier of 1 or more'));
                }
                payload[k] = out;
            } else if (k === 'geoSurgeTiers') {
                const out = (val as SurgeTier[]).map((r) => ({ ...r, minRatio: toNum(r.minRatio), multiplier: toNum(r.multiplier) }));
                if (out.some((r) => Number.isNaN(r.minRatio) || Number.isNaN(r.multiplier) || r.multiplier < 1)) {
                    return toast.error(t('تحقق من درجات الزيادة التلقائية', 'Check the automatic surge steps'));
                }
                payload[k] = out;
            } else if (typeof val === 'boolean') {
                payload[k] = val;
            } else {
                const n = toNum(val);
                if (Number.isNaN(n) || n < 0) {
                    return toast.error(t(`قيمة غير صحيحة: ${k}`, `Invalid value: ${k}`));
                }
                payload[k] = n;
            }
        }

        const zonePayloads: Array<[number, Record<string, unknown>]> = [];
        for (const z of zones) {
            const body: Record<string, unknown> = { active: z.active };
            for (const k of ZONE_KEYS) {
                const n = toNum(z[k]);
                if (Number.isNaN(n) || n < 0) {
                    return toast.error(t(`قيمة غير صحيحة في منطقة ${z.labelAr}`, `Invalid value in zone ${z.labelEn}`));
                }
                body[k] = n;
            }
            zonePayloads.push([z.id, body]);
        }

        const specialPayloads: Array<[string, Record<string, unknown>]> = [];
        const savedSpecial = JSON.parse(specialSnapshot || '[]') as SpecialRules[];
        for (let i = 0; i < special.length; i++) {
            const row = special[i];
            if (JSON.stringify(row.rules) === JSON.stringify(savedSpecial[i])) continue; // untouched
            const body = specialPayload(row, t);
            if (typeof body === 'string') return toast.error(`${isAr ? row.labelAr : row.labelEn}: ${body}`);
            specialPayloads.push([row.serviceType, body]);
        }

        setSaving(true);
        try {
            await pricingApi.updateConfig(payload);
            for (const [id, body] of zonePayloads) await pricingApi.updateZone(id, body);
            for (const [type, body] of specialPayloads) await pricingApi.updateSpecialService(type, body);
            toast.success(t('تم حفظ الأسعار', 'Pricing saved'));
            await load();
        } catch (e) {
            const msg = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
            toast.error(msg ? (Array.isArray(msg) ? msg.join(', ') : String(msg)) : t('فشل الحفظ', 'Save failed'));
        } finally {
            setSaving(false);
        }
    }

    /* ── "try a price" ── */
    const calcZoneObj = zones.find((z) => z.id === calcZone) ?? zones[0];
    function fareFor(multiplier: Num): number | null {
        if (!calcZoneObj || !config) return null;
        const base = toNum(calcZoneObj.baseFare), pk = toNum(calcZoneObj.pricePerKm);
        const pm = toNum(calcZoneObj.pricePerMinute);
        const km = toNum(calcKm), mn = toNum(calcMin), m = toNum(multiplier), step = toNum(config.roundingStep);
        if ([base, pk, pm, km, mn, m].some(Number.isNaN)) return null;
        // Same rule as the server: no minimum fare, just base + distance + time, times the type.
        const raw = (base + km * pk + mn * pm) * m;
        return step > 0 ? Math.round(raw / step) * step : Math.round(raw);
    }

    if (loading || !config) {
        return (
            <>
                <Header title={t('الأسعار', 'Pricing')} />
                <div style={{ padding: 32, color: '#71717a' }}>{t('جاري التحميل...', 'Loading...')}</div>
            </>
        );
    }

    const vehicleEntries = Object.entries(config.vehicleMultipliers);
    const riderVehicles = vehicleEntries.filter(([id]) => VEHICLE_NAMES[id]?.rider);
    const otherVehicles = vehicleEntries.filter(([id]) => !VEHICLE_NAMES[id]?.rider);
    const vName = (id: string) => (VEHICLE_NAMES[id] ? t(VEHICLE_NAMES[id].ar, VEHICLE_NAMES[id].en) : id);

    return (
        <>
            <Header title={t('الأسعار', 'Pricing')} />
            <div style={{ padding: '28px 32px 120px', maxWidth: 820 }}>
                <p style={{ fontSize: 14, color: '#a1a1aa', lineHeight: 1.8, marginBottom: 22 }}>
                    {t(
                        'كل أسعار التطبيق من هون. عدّل الأرقام ثم اضغط «حفظ» بالأسفل. الأسعار كلها بالليرة السورية الجديدة. ما يتغيّر شي قبل ما تضغط حفظ.',
                        'All app prices are here. Change the numbers, then press Save at the bottom. Nothing changes until you save.',
                    )}
                </p>

                {/* 1 ─ trip price per zone */}
                <Card n={1}
                    title={t('سعر الرحلة', 'Trip price')}
                    desc={t(
                        'سعر الرحلة = فتح العداد + (الكيلومترات × سعر الكم) + (الدقائق × سعر الدقيقة). ما في حد أدنى: إذا الانطلاق والوصول بنفس المكان الأجرة 0 وما بينحجز الطلب. السعر بيتحدد حسب المنطقة اللي بتبدأ منها الرحلة.',
                        'Price = starting fee + (km × price per km) + (minutes × price per minute). There is no minimum: the same pickup and drop-off costs 0 and cannot be booked. It follows the zone the ride starts in.',
                    )}>
                    {zones.map((z) => {
                        const live = surgeMap.find((s) => s.code === z.code);
                        return (
                            <div key={z.id} style={{
                                border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 16,
                                marginBottom: 12, opacity: z.active ? 1 : 0.55,
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                                    <strong style={{ color: '#fff', fontSize: 14 }}>{isAr ? z.labelAr : z.labelEn}</strong>
                                    {live && Number(live.surgeMultiplier) > 1 && (
                                        <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: 'rgba(245,158,11,0.18)', color: '#fbbf24' }}>
                                            {t('ازدحام الآن', 'Surge now')} ×{live.surgeMultiplier}
                                        </span>
                                    )}
                                    <label style={{ marginInlineStart: 'auto', fontSize: 12, color: '#a1a1aa', display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                                        <input type="checkbox" checked={z.active} onChange={(e) => setZone(z.id, { active: e.target.checked })} />
                                        {t('المنطقة مفعّلة', 'Zone active')}
                                    </label>
                                </div>
                                <div style={grid(3)}>
                                    <Field label={t('فتح العداد', 'Starting fee')} unit={cur} value={z.baseFare}
                                        onChange={(v) => setZone(z.id, { baseFare: v })} />
                                    <Field label={t('سعر الكيلومتر', 'Per km')} unit={cur} value={z.pricePerKm}
                                        onChange={(v) => setZone(z.id, { pricePerKm: v })} />
                                    <Field label={t('سعر الدقيقة', 'Per minute')} unit={cur} value={z.pricePerMinute}
                                        onChange={(v) => setZone(z.id, { pricePerMinute: v })} />
                                </div>
                            </div>
                        );
                    })}
                    <div style={{ marginTop: 14, maxWidth: 320 }}>
                        <Field label={t('تقريب السعر لأقرب', 'Round the price to the nearest')} unit={cur} value={config.roundingStep}
                            onChange={(v) => set('roundingStep', v)}
                            hint={t('مثلاً 5 = الأسعار بتنتهي بـ 0 أو 5', 'e.g. 5 = prices end in 0 or 5')} />
                    </div>
                </Card>

                {/* 2 ─ vehicle types */}
                <Card n={2}
                    title={t('أنواع المركبات', 'Vehicle types')}
                    desc={t(
                        'كل نوع له مضاعف على سعر الرحلة. 1 = نفس السعر، 1.3 = أغلى 30%، 0.75 = أرخص 25%. إذا شلت نوعاً من القائمة بيختفي من تطبيق الراكب. الموتور لازم يضل أقل رقم.',
                        'Each type multiplies the trip price. 1 = same price, 1.3 = 30% more, 0.75 = 25% less. Keep the motorcycle the lowest number.',
                    )}>
                    <div style={{
                        background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)',
                        borderRadius: 12, padding: 14, marginBottom: 16,
                    }}>
                        <p style={{ fontSize: 13, color: '#c7d2fe', margin: '0 0 10px', fontWeight: 600 }}>
                            {t('جرّب سعر رحلة:', 'Try a ride price:')}
                        </p>
                        <div style={grid(zones.length > 1 ? 3 : 2)}>
                            <Field label={t('المسافة', 'Distance')} unit={t('كم', 'km')} value={calcKm} onChange={setCalcKm} />
                            <Field label={t('المدة', 'Duration')} unit={t('دقيقة', 'min')} value={calcMin} onChange={setCalcMin} />
                            {zones.length > 1 && (
                                <div>
                                    <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#d4d4d8', marginBottom: 6 }}>
                                        {t('المنطقة', 'Zone')}
                                    </label>
                                    <select value={calcZone ?? ''} onChange={(e) => setCalcZone(Number(e.target.value))}
                                        style={{ width: '100%', height: 42, background: 'rgba(255,255,255,0.04)', color: '#f4f4f5', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: '0 10px' }}>
                                        {zones.map((z) => <option key={z.id} value={z.id}>{isAr ? z.labelAr : z.labelEn}</option>)}
                                    </select>
                                </div>
                            )}
                        </div>
                        <p style={{ fontSize: 12, color: '#818cf8', margin: '8px 0 0' }}>
                            {t('السعر المحسوب بدون ذروة أو ازدحام.', 'Calculated without peak hours or surge.')}
                        </p>
                    </div>

                    {[[t('أنواع تظهر للراكب', 'Shown to riders'), riderVehicles], [t('خدمات وأنواع أخرى', 'Other services'), otherVehicles]].map(([title, list]) => (
                        (list as [string, Num][]).length > 0 && (
                            <div key={title as string} style={{ marginBottom: 14 }}>
                                <p style={{ fontSize: 12, color: '#71717a', margin: '0 0 8px' }}>{title as string}</p>
                                <div style={grid(2)}>
                                    {(list as [string, Num][]).map(([id, m]) => (
                                        <div key={id} style={{
                                            display: 'flex', alignItems: 'center', gap: 12,
                                            border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '10px 14px',
                                        }}>
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontSize: 14, color: '#f4f4f5', fontWeight: 600 }}>{vName(id)}</div>
                                                <div style={{ fontSize: 12, color: '#4ade80', marginTop: 2 }}>
                                                    {fareFor(m) != null ? formatCurrency(fareFor(m)!) : '—'}
                                                </div>
                                            </div>
                                            <div style={{ width: 90, display: 'flex', alignItems: 'center', gap: 4 }}>
                                                <span style={{ color: '#71717a' }}>×</span>
                                                <input
                                                    inputMode="decimal" value={m}
                                                    onChange={(e) => set('vehicleMultipliers', { ...config.vehicleMultipliers, [id]: e.target.value })}
                                                    style={{
                                                        width: '100%', height: 38, padding: '0 8px', textAlign: 'center',
                                                        background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
                                                        borderRadius: 8, color: '#f4f4f5', fontSize: 14, direction: 'ltr',
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )
                    ))}
                </Card>

                {/* 3 ─ peak hours */}
                <Card n={3}
                    title={t('أوقات الذروة', 'Peak hours')}
                    desc={t(
                        'بهالأوقات بيرتفع سعر كل الرحلات بالمضاعف اللي بتحدده (مثلاً 1.2 = زيادة 20%). الوقت بتوقيت دمشق، ولازم النهاية تكون بعد البداية بنفس اليوم.',
                        'During these times every ride price is multiplied (e.g. 1.2 = +20%). Damascus time; the end must be after the start on the same day.',
                    )}>
                    {config.peakHours.length === 0 && (
                        <p style={{ fontSize: 13, color: '#71717a' }}>{t('ما في أوقات ذروة.', 'No peak hours.')}</p>
                    )}
                    {config.peakHours.map((r, i) => {
                        const upd = (patch: Partial<PeakRule>) =>
                            set('peakHours', config.peakHours.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                        return (
                            <div key={i} style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr 0.8fr auto', gap: 10, alignItems: 'end', marginBottom: 10 }}>
                                <Field label={t('الاسم', 'Label')} value={r.label ?? ''} onChange={(v) => upd({ label: v })} />
                                <TimeField label={t('من', 'From')} value={r.start} onChange={(v) => upd({ start: v })} />
                                <TimeField label={t('إلى', 'To')} value={r.end} onChange={(v) => upd({ end: v })} />
                                <Field label={t('المضاعف', 'Multiplier')} value={r.multiplier} onChange={(v) => upd({ multiplier: v })} />
                                <button type="button" style={{ ...miniBtn, height: 42, marginBottom: 6, color: '#f87171' }}
                                    onClick={() => set('peakHours', config.peakHours.filter((_, j) => j !== i))}>
                                    {t('حذف', 'Delete')}
                                </button>
                            </div>
                        );
                    })}
                    <button type="button" style={miniBtn}
                        onClick={() => set('peakHours', [...config.peakHours, { label: '', start: '07:00', end: '09:00', multiplier: '1.2' }])}>
                        + {t('إضافة وقت ذروة', 'Add peak time')}
                    </button>
                </Card>

                {/* 4 ─ waiting / no show / stops */}
                <Card n={4}
                    title={t('الانتظار والتوقف وعدم الحضور', 'Waiting, stops and no-show')}>
                    <div style={grid(2)}>
                        <Field label={t('دقائق انتظار مجانية عند الراكب', 'Free waiting minutes')} unit={t('دقيقة', 'min')} value={config.waitingFreeMinutes}
                            onChange={(v) => set('waitingFreeMinutes', v)} />
                        <Field label={t('سعر دقيقة الانتظار بعدها', 'Price per extra waiting minute')} unit={cur} value={config.waitingFeePerMinute}
                            onChange={(v) => set('waitingFeePerMinute', v)} />
                        <Field label={t('بعد كم دقيقة بيقدر السائق يبلّغ «الراكب ما حضر»', 'Minutes before the driver can report no-show')} unit={t('دقيقة', 'min')} value={config.noShowWaitMinutes}
                            onChange={(v) => set('noShowWaitMinutes', v)} />
                        <Field label={t('رسم عدم الحضور', 'No-show fee')} unit={cur} value={config.noShowFee}
                            onChange={(v) => set('noShowFee', v)} />
                        <Field label={t('رسم كل نقطة توقف إضافية بالرحلة', 'Fee per extra stop')} unit={cur} value={config.stopFeePerStop}
                            onChange={(v) => set('stopFeePerStop', v)} />
                    </div>
                </Card>

                {/* 5 ─ cancellation */}
                <Card n={5}
                    title={t('رسوم الإلغاء', 'Cancellation fees')}
                    desc={t('شو بيدفع الراكب إذا ألغى الرحلة، حسب مرحلة الرحلة.', 'What the rider pays for cancelling, by ride stage.')}>
                    <div style={grid(2)}>
                        <Field label={t('ألغى وهو عم يدوّر على سائق', 'While searching for a driver')} unit={cur} value={config.cancelFeeSearching}
                            onChange={(v) => set('cancelFeeSearching', v)} hint={t('0 = مجاناً', '0 = free')} />
                        <Field label={t('ألغى بعد ما سائق قبل الطلب', 'After a driver accepted')} unit={cur} value={config.cancelFeeAssigned}
                            onChange={(v) => set('cancelFeeAssigned', v)} />
                        <Field label={t('ألغى بعد ما وصل السائق (نسبة من الأجرة)', 'After the driver arrived (% of fare)')} unit="%" value={config.cancelFeeArrivedPercent}
                            onChange={(v) => set('cancelFeeArrivedPercent', v)}
                            hint={t('مثلاً 20 = خمس الأجرة. 0 = استخدم المبلغ الثابت جنبها.', 'e.g. 20 = a fifth of the fare. 0 = use the fixed amount next to it.')} />
                        <Field label={t('بعد وصول السائق: مبلغ ثابت', 'After arrival: fixed amount')} unit={cur} value={config.cancelFeeArrived}
                            onChange={(v) => set('cancelFeeArrived', v)}
                            hint={t('بيُستخدم فقط إذا النسبة = 0', 'Only used when the percentage is 0')} />
                        <Field label={t('ألغى بعد ما ركب أو بدأت الرحلة', 'After boarding / trip started')} unit={cur} value={config.cancelFeeOnboard}
                            onChange={(v) => set('cancelFeeOnboard', v)}
                            hint={t('ما بيكون أقل من رسم ما بعد الوصول', 'Never lower than the after-arrival fee')} />
                        <Field label={t('حصة السائق من رسم الإلغاء', "Driver's share of the cancel fee")} value={config.cancelFeeDriverShare}
                            onChange={(v) => set('cancelFeeDriverShare', v)}
                            hint={t('من 0 إلى 1. مثلاً 0.8 = 80% للسائق والباقي للمنصة', '0 to 1. e.g. 0.8 = 80% to the driver, the rest to the platform')} />
                        <Field label={t('تعويض الراكب إذا السائق ألغى', 'Rider credit when the driver cancels')} unit={cur} value={config.driverCancelCompensation}
                            onChange={(v) => set('driverCancelCompensation', v)} />
                    </div>
                </Card>

                {/* 6 ─ special services */}
                <SpecialServicesCard rows={special} failed={specialFailed} zones={zones} cur={cur} isAr={isAr}
                    setFlat={setSpecialFlat} setMap={setSpecialMap} />

                {/* 7 ─ advanced */}
                <section style={box}>
                    <button type="button" onClick={() => setShowAdvanced((s) => !s)}
                        style={{ background: 'none', border: 'none', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', padding: 0, width: '100%', textAlign: 'start' }}>
                        <span style={{ color: '#71717a', marginInlineEnd: 8 }}>{showAdvanced ? '▼' : '◀'}</span>
                        {t('إعدادات متقدمة (الازدحام التلقائي والمسافة)', 'Advanced (automatic surge and distance)')}
                    </button>
                    {showAdvanced && (
                        <div style={{ marginTop: 18 }}>
                            <Toggle label={t('رفع السعر تلقائياً بالمناطق المزدحمة', 'Raise prices automatically in busy areas')}
                                checked={config.geoSurgeEnabled} onChange={(v) => set('geoSurgeEnabled', v)}
                                hint={t('بيقارن عدد الطلبات بعدد السائقين القريبين وبيرفع السعر على قدّه.', 'Compares open requests with nearby drivers and raises the price accordingly.')} />
                            {config.geoSurgeEnabled && (
                                <div style={{ marginBottom: 18, paddingInlineStart: 26 }}>
                                    <div style={{ maxWidth: 320 }}>
                                        <Field label={t('أقل عدد سائقين لحساب الازدحام', 'Minimum drivers to count')} value={config.geoSurgeMinDrivers}
                                            onChange={(v) => set('geoSurgeMinDrivers', v)} />
                                    </div>
                                    <p style={{ fontSize: 12, color: '#71717a', margin: '10px 0 8px' }}>
                                        {t('درجات الزيادة: إذا نسبة (الطلبات ÷ السائقين) وصلت للرقم، بيتضاعف السعر.', 'Steps: when requests ÷ drivers reaches the ratio, the price is multiplied.')}
                                    </p>
                                    {config.geoSurgeTiers.map((tier, i) => {
                                        const upd = (patch: Partial<SurgeTier>) =>
                                            set('geoSurgeTiers', config.geoSurgeTiers.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                                        return (
                                            <div key={i} style={{ ...grid(3), marginBottom: 8 }}>
                                                <div style={{ alignSelf: 'end', paddingBottom: 12, color: '#a1a1aa', fontSize: 13 }}>{tier.level}</div>
                                                <Field label={t('النسبة', 'Ratio')} value={tier.minRatio} onChange={(v) => upd({ minRatio: v })} />
                                                <Field label={t('المضاعف', 'Multiplier')} value={tier.multiplier} onChange={(v) => upd({ multiplier: v })} />
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            <Toggle label={t('طريقة الزيادة القديمة (حسب عدد الطلبات بالمنطقة)', 'Legacy demand surge (by open requests)')}
                                checked={config.demandSurgeEnabled} onChange={(v) => set('demandSurgeEnabled', v)}
                                hint={t('بتشتغل فقط إذا الزيادة التلقائية فوق مطفية.', 'Only works while the automatic surge above is off.')} />
                            {config.demandSurgeEnabled && !config.geoSurgeEnabled && (
                                <div style={{ ...grid(3), paddingInlineStart: 26, marginBottom: 18 }}>
                                    <Field label={t('عدد الطلبات لتفعيلها', 'Requests to trigger')} value={config.demandSurgeThreshold}
                                        onChange={(v) => set('demandSurgeThreshold', v)} />
                                    <Field label={t('المضاعف العادي', 'Multiplier')} value={config.demandSurgeMultiplier}
                                        onChange={(v) => set('demandSurgeMultiplier', v)} />
                                    <Field label={t('المضاعف العالي', 'High multiplier')} value={config.demandSurgeHighMultiplier}
                                        onChange={(v) => set('demandSurgeHighMultiplier', v)} />
                                </div>
                            )}

                            <div style={grid(2)}>
                                <Field label={t('زيادة الرحلات بين منطقتين', 'Cross-zone surcharge')} unit="%" value={config.crossZoneSurchargePercent}
                                    onChange={(v) => set('crossZoneSurchargePercent', v)}
                                    hint={t('بتنضاف إذا الانطلاق والوصول بمنطقتين مختلفتين', 'Added when pickup and drop-off are in different zones')} />
                            </div>
                            <div style={{ marginTop: 12 }}>
                                <Toggle label={t('استخدام Google لحساب المسافة والزمن', 'Use Google for distance and time')}
                                    checked={config.useGoogleDistance} onChange={(v) => set('useGoogleDistance', v)}
                                    hint={t('إذا مطفي، بيحسب بخط مستقيم وسرعة متوسطة للمنطقة.', 'When off, uses a straight line and the zone average speed.')} />
                            </div>
                            {zones.length > 0 && (
                                <div style={{ marginTop: 6 }}>
                                    <p style={{ fontSize: 12, color: '#71717a', margin: '0 0 8px' }}>
                                        {t('السرعة المتوسطة لكل منطقة (تُستخدم لتقدير الزمن بدون Google)', 'Average speed per zone (used for time estimates without Google)')}
                                    </p>
                                    <div style={grid(3)}>
                                        {zones.map((z) => (
                                            <Field key={z.id} label={isAr ? z.labelAr : z.labelEn} unit={t('كم/س', 'km/h')} value={z.avgSpeedKmh}
                                                onChange={(v) => setZone(z.id, { avgSpeedKmh: v })} />
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </section>
            </div>

            {/* save bar */}
            <div style={{
                position: 'fixed', bottom: 0, insetInlineStart: 0, insetInlineEnd: 0, zIndex: 20,
                background: 'rgba(15,15,20,0.96)', borderTop: '1px solid rgba(255,255,255,0.08)',
                // The sidebar (260px, z-index 40) sits over the bar's start edge; keep the buttons clear of it.
                padding: '12px 32px', paddingInlineStart: 292, display: 'flex', alignItems: 'center', gap: 14, backdropFilter: 'blur(8px)',
            }}>
                <button type="button" onClick={save} disabled={saving || !dirty} style={{
                    padding: '11px 28px', borderRadius: 10, fontSize: 14, fontWeight: 700, border: 'none', color: '#fff',
                    background: saving || !dirty ? 'rgba(99,102,241,0.3)' : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                    cursor: saving || !dirty ? 'not-allowed' : 'pointer',
                }}>
                    {saving ? t('جاري الحفظ...', 'Saving...') : t('حفظ التغييرات', 'Save changes')}
                </button>
                {dirty && !saving && (
                    <button type="button" onClick={load} style={miniBtn}>{t('تراجع عن التعديلات', 'Discard changes')}</button>
                )}
                <span style={{ fontSize: 13, color: dirty ? '#fbbf24' : '#52525b' }}>
                    {dirty ? t('في تعديلات غير محفوظة', 'You have unsaved changes') : t('كل شي محفوظ', 'Everything is saved')}
                </span>
            </div>
        </>
    );
}

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
    return (
        <div style={{ marginBottom: 6 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#d4d4d8', marginBottom: 6 }}>{label}</label>
            <input type="time" value={value} onChange={(e) => onChange(e.target.value)}
                style={{
                    width: '100%', height: 42, padding: '0 10px', background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: '#f4f4f5',
                    fontSize: 14, boxSizing: 'border-box', colorScheme: 'dark',
                }} />
        </div>
    );
}

/** The part of the config this page edits, for "unsaved changes" detection. */
function pick(c: PricingConfig) {
    const o: Record<string, unknown> = {};
    for (const k of CONFIG_KEYS) o[k] = c[k];
    return o;
}
function pickZone(z: Zone) {
    const o: Record<string, unknown> = { id: z.id, active: z.active };
    for (const k of ZONE_KEYS) o[k] = z[k];
    return o;
}

/* ───────────────────────── special services (water tanker, car wash, moving) ───────────────────────── */

type SpecialRules = {
    pricePerBarrel?: Num; deliveryFee?: Num; workerFee?: Num;
    services?: Record<string, Num>; vehicles?: Record<string, Num>;
    carTypeMultipliers?: Record<string, Num>; zoneMultipliers?: Record<string, Num>;
};
type SpecialRow = { serviceType: string; labelAr: string; labelEn: string; rules: SpecialRules };

/** Which fields each service shows, in order. Map fields are edited key by key. */
const SPECIAL_LAYOUT: Record<string, {
    flat: Array<[keyof SpecialRules, string, string]>;
    maps: Array<[keyof SpecialRules, string, string, 'price' | 'multiplier']>;
}> = {
    water_tanker: {
        flat: [['pricePerBarrel', 'سعر البرميل الواحد', 'Price per barrel'], ['deliveryFee', 'أجرة التوصيل (مرة وحدة)', 'Delivery fee (once)']],
        maps: [],
    },
    car_wash: {
        flat: [],
        maps: [
            ['services', 'سعر نوع الغسيل (لسيارة صغيرة)', 'Price per wash type (small car)', 'price'],
            ['carTypeMultipliers', 'مضاعف حجم السيارة', 'Car size multiplier', 'multiplier'],
        ],
    },
    moving: {
        flat: [['workerFee', 'أجرة كل عامل', 'Fee per worker']],
        maps: [['vehicles', 'سعر الشاحنة حسب الحجم', 'Truck price by size', 'price']],
    },
};

const SPECIAL_KEY_NAMES: Record<string, [string, string]> = {
    exterior: ['غسيل خارجي', 'Exterior'], interior: ['غسيل داخلي', 'Interior'], full: ['غسيل كامل', 'Full wash'],
    small: ['صغير', 'Small'], medium: ['متوسط', 'Medium'], large: ['كبير', 'Large'],
    car: ['سيارة', 'Car'], sedan: ['سيدان', 'Sedan'], suv: ['جيب', 'SUV'], truck: ['شاحنة', 'Truck'],
};

/** Turns one service's editable strings into the API body, or returns a message when something is wrong. */
function specialPayload(row: SpecialRow, t: (ar: string, en: string) => string): Record<string, unknown> | string {
    const layout = SPECIAL_LAYOUT[row.serviceType];
    const body: Record<string, unknown> = {};
    for (const [key] of layout.flat) {
        const n = toNum(row.rules[key]);
        if (Number.isNaN(n) || n < 0) return t('قيمة غير صحيحة بالسعر', 'Invalid price value');
        body[key] = n;
    }
    const mapKeys: Array<[keyof SpecialRules, 'price' | 'multiplier']> = [
        ...layout.maps.map(([key, , , kind]) => [key, kind] as [keyof SpecialRules, 'price' | 'multiplier']),
        ['zoneMultipliers', 'multiplier'],
    ];
    for (const [key, kind] of mapKeys) {
        const src = (row.rules[key] ?? {}) as Record<string, Num>;
        const out: Record<string, number> = {};
        for (const [k, v] of Object.entries(src)) {
            const n = toNum(v);
            if (Number.isNaN(n) || (kind === 'multiplier' ? n <= 0 : n < 0)) {
                return kind === 'multiplier'
                    ? t('المضاعف لازم يكون رقم أكبر من صفر', 'Multipliers must be numbers above 0')
                    : t('قيمة غير صحيحة بالسعر', 'Invalid price value');
            }
            out[k] = n;
        }
        body[key] = out;
    }
    return body;
}

/** The API sends numbers; the form keeps what was typed (strings). */
function normaliseSpecial(r: SpecialRow): SpecialRow {
    const clean = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) ? String(Number(v)) : '');
    const rules: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r.rules ?? {})) {
        rules[k] = v && typeof v === 'object'
            ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([a, b]) => [a, clean(b)]))
            : clean(v);
    }
    return { ...r, rules: rules as SpecialRules };
}

function SpecialServicesCard({ rows, failed, zones, cur, isAr, setFlat, setMap }: {
    rows: SpecialRow[]; failed: boolean; zones: Zone[]; cur: string; isAr: boolean;
    setFlat: (type: string, key: keyof SpecialRules, v: string) => void;
    setMap: (type: string, key: keyof SpecialRules, k: string, v: string) => void;
}) {
    const t = (ar: string, en: string) => (isAr ? ar : en);

    const keyName = (k: string) => (SPECIAL_KEY_NAMES[k] ? t(SPECIAL_KEY_NAMES[k][0], SPECIAL_KEY_NAMES[k][1]) : k);
    const zoneName = (code: string) => {
        const z = zones.find((x) => x.code === code);
        return z ? (isAr ? z.labelAr : z.labelEn) : code;
    };

    return (
        <Card n={6}
            title={t('الخدمات الخاصة (صهريج، غسيل سيارات، نقل)', 'Special services (water tanker, car wash, moving)')}
            desc={t(
                'أسعار هالخدمات منفصلة عن الرحلات، وبتنحفظ مع باقي الأسعار بزر «حفظ التغييرات». السعر النهائي = السعر × مضاعف المنطقة (1 = نفس السعر، 1.3 = أغلى 30%) وبينقرّب لأقرب خطوة تقريب.',
                'These are priced separately from rides and saved with everything else by «Save changes». Final price = price × zone multiplier (1 = same, 1.3 = 30% more), rounded.',
            )}>
            {failed && <p style={{ fontSize: 13, color: '#f87171' }}>{t('فشل تحميل أسعار الخدمات', 'Failed to load service prices')}</p>}
            {rows.map((row) => {
                const layout = SPECIAL_LAYOUT[row.serviceType];
                const zoneMap = (row.rules.zoneMultipliers ?? {}) as Record<string, Num>;
                return (
                    <div key={row.serviceType} style={{ border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 16, marginBottom: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                            <strong style={{ color: '#fff', fontSize: 14 }}>{isAr ? row.labelAr : row.labelEn}</strong>
                        </div>
                        {layout.flat.length > 0 && (
                            <div style={{ ...grid(layout.flat.length), marginBottom: 12 }}>
                                {layout.flat.map(([key, ar, en]) => (
                                    <Field key={key} label={t(ar, en)} unit={cur} value={(row.rules[key] as Num) ?? ''}
                                        onChange={(v) => setFlat(row.serviceType, key, v)} />
                                ))}
                            </div>
                        )}
                        {layout.maps.map(([key, ar, en, kind]) => (
                            <div key={key} style={{ marginBottom: 12 }}>
                                <p style={{ fontSize: 12, color: '#71717a', margin: '0 0 8px' }}>{t(ar, en)}</p>
                                <div style={grid(3)}>
                                    {Object.entries((row.rules[key] ?? {}) as Record<string, Num>).map(([k, v]) => (
                                        <Field key={k} label={keyName(k)} unit={kind === 'price' ? cur : '×'} value={v}
                                            onChange={(nv) => setMap(row.serviceType, key, k, nv)} />
                                    ))}
                                </div>
                            </div>
                        ))}
                        <div>
                            <p style={{ fontSize: 12, color: '#71717a', margin: '0 0 8px' }}>{t('مضاعف السعر حسب المنطقة', 'Price multiplier by zone')}</p>
                            <div style={grid(3)}>
                                {Object.entries(zoneMap).map(([code, v]) => (
                                    <Field key={code} label={zoneName(code)} unit="×" value={v}
                                        onChange={(nv) => setMap(row.serviceType, 'zoneMultipliers', code, nv)} />
                                ))}
                            </div>
                        </div>
                    </div>
                );
            })}
        </Card>
    );
}
