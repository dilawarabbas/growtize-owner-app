import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Apply outcomes".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Apply outcomes"  />}>
      <Empty title="Apply outcomes" detail="This screen is being built." />
    </Screen>
  );
}
