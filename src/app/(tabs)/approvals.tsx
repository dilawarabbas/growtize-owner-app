import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Approvals".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Approvals" back={false} avatar />}>
      <Empty title="Approvals" detail="This screen is being built." />
    </Screen>
  );
}
