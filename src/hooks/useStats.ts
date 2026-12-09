'use client';

import { useState, useEffect, useCallback } from 'react';
import { driversApi, analyticsApi, healthApi } from '@/lib/api';
import { useRealtime } from '@/lib/realtime';

interface Stats {
    totalDrivers: number;
    approvedDrivers: number;
    pendingDrivers: number;
    onlineDrivers: number;
    totalRides: number;
    completedRides: number;
    activeRides: number;
    cancelledRides: number;
}

interface Health {
    redis: 'ok' | 'down';
    db: 'ok' | 'down';
    uptime: number;
}

export function useStats() {
    const [stats, setStats] = useState<Stats | null>(null);
    const [health, setHealth] = useState<Health | null>(null);
    const [loading, setLoading] = useState(true);
    const { onRefresh } = useRealtime();

    const load = useCallback(async () => {
        try {
            const [all, approved, pending, summaryRes, healthRes] = await Promise.all([
                driversApi.getAll(),
                driversApi.getAll('approved'),
                driversApi.getAll('pending'),
                analyticsApi.summary(),
                healthApi.check(),
            ]);

            const allDrivers: any[] = all.data;
            // Counted by the database over every ride, not over a page of them.
            const rideTotals = summaryRes.data;

            setStats({
                totalDrivers: allDrivers.length,
                approvedDrivers: approved.data.length,
                pendingDrivers: pending.data.length,
                onlineDrivers: allDrivers.filter((d: any) => d.status === 'online').length,
                totalRides: rideTotals.totalRides ?? 0,
                completedRides: rideTotals.completedRides ?? 0,
                activeRides: rideTotals.activeRides ?? 0,
                cancelledRides: rideTotals.cancelledRides ?? 0,
            });

            setHealth(healthRes.data);
        } catch {
            // silent
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
        return onRefresh(load);
    }, [load, onRefresh]);

    return { stats, health, loading, refetch: load };
}