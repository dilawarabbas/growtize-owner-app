import { useCallback, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import type { ParcelStatus } from '@/api/couriers';
import { Overview } from '@/features/couriers/Overview';
import { Parcels, type ParcelPreset } from '@/features/couriers/Parcels';
import { Payments } from '@/features/couriers/Payments';
import { isParcelStatus } from '@/features/couriers/util';
import { AppBar, Tabs } from '@/ui/components';

export type CouriersTab = 'overview' | 'parcels' | 'payments';
const TABS: { key: CouriersTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'parcels', label: 'Parcels' },
  { key: 'payments', label: 'Payments' },
];
const isTab = (v: unknown): v is CouriersTab => v === 'overview' || v === 'parcels' || v === 'payments';

/**
 * Couriers: Overview · Parcels · Payments. `?tab=payments` opens Payments (Today's "Expected from couriers");
 * `?tab=parcels&status=delivered&courier=7` opens Parcels filtered (Apply outcomes' "See them").
 */
export default function CouriersScreen() {
  const params = useLocalSearchParams<{ tab?: string; status?: string; courier?: string }>();
  const [tab, setTab] = useState<CouriersTab>(isTab(params.tab) ? params.tab : 'overview');
  const [preset, setPreset] = useState<ParcelPreset | null>(() => presetFrom(params.status, params.courier));

  // a link into an already open Couriers tab (Today → Payments, Apply outcomes → Parcels): follow the new params,
  // adjusted during render when they change (react.dev: "adjusting state when a prop changes")
  const [seen, setSeen] = useState({ tab: params.tab, status: params.status, courier: params.courier });
  if (seen.tab !== params.tab || seen.status !== params.status || seen.courier !== params.courier) {
    setSeen({ tab: params.tab, status: params.status, courier: params.courier });
    if (isTab(params.tab)) setTab(params.tab);
    const p = presetFrom(params.status, params.courier);
    if (p) setPreset(p);
  }

  const choose = useCallback((k: CouriersTab) => {
    setTab(k);
    router.setParams({ tab: k, status: undefined, courier: undefined });
  }, []);

  const openParcels = useCallback((status: ParcelStatus | null) => {
    setPreset({ status, courier: null, nonce: Date.now() });
    setTab('parcels');
    router.setParams({ tab: 'parcels', status: undefined, courier: undefined });
  }, []);

  const header = (sub: string) => (
    <>
      <AppBar title="Couriers" sub={sub} back={false} avatar />
      <Tabs items={TABS} value={tab} onChange={choose} />
    </>
  );

  if (tab === 'parcels') return <Parcels header={header} preset={preset} />;
  if (tab === 'payments') return <Payments header={header} />;
  return <Overview header={header} openParcels={openParcels} />;
}

function presetFrom(status: string | undefined, courier: string | undefined): ParcelPreset | null {
  if (!isParcelStatus(status) && !courier) return null;
  const c = Number(courier);
  return { status: isParcelStatus(status) ? status : null, courier: Number.isInteger(c) && c > 0 ? c : null, nonce: Date.now() };
}
