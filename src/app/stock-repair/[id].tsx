import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Stock repair".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Stock repair"  />}>
      <Empty title="Stock repair" detail="This screen is being built." />
    </Screen>
  );
}
