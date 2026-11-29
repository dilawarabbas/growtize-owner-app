import { STORES, useStore } from '@/lib/stores';
import { Chip, ChipRow } from './components';

/** All stores · Pansari · Organic Kitchen · Aansa — shared by every tab. */
export function StoreChips({ allowAll = true }: { allowAll?: boolean }) {
  const [store, setStore] = useStore();
  return (
    <ChipRow>
      {allowAll ? <Chip label="All stores" on={store === null} onPress={() => setStore(null)} /> : null}
      {STORES.map((s) => (
        <Chip key={s.id} label={s.name} on={store === s.id} onPress={() => setStore(s.id)} />
      ))}
    </ChipRow>
  );
}
