import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Approval".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Approval"  />}>
      <Empty title="Approval" detail="This screen is being built." />
    </Screen>
  );
}
