import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Alert rules".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Alert rules"  />}>
      <Empty title="Alert rules" detail="This screen is being built." />
    </Screen>
  );
}
