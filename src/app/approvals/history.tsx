import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Approval history".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Approval history"  />}>
      <Empty title="Approval history" detail="This screen is being built." />
    </Screen>
  );
}
