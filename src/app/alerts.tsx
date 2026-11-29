import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Alerts".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Alerts"  />}>
      <Empty title="Alerts" detail="This screen is being built." />
    </Screen>
  );
}
