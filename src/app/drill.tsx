import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Orders".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Orders"  />}>
      <Empty title="Orders" detail="This screen is being built." />
    </Screen>
  );
}
