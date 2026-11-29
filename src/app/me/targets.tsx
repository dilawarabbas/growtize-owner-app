import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Monthly targets".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Monthly targets"  />}>
      <Empty title="Monthly targets" detail="This screen is being built." />
    </Screen>
  );
}
