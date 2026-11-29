import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Couriers".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Couriers" back={false} avatar />}>
      <Empty title="Couriers" detail="This screen is being built." />
    </Screen>
  );
}
