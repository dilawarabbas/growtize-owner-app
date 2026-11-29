import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Courier payment".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Courier payment"  />}>
      <Empty title="Courier payment" detail="This screen is being built." />
    </Screen>
  );
}
