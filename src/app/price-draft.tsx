import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "New price draft".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="New price draft"  />}>
      <Empty title="New price draft" detail="This screen is being built." />
    </Screen>
  );
}
