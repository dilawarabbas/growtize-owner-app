import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Order".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Order"  />}>
      <Empty title="Order" detail="This screen is being built." />
    </Screen>
  );
}
