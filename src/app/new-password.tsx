import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "New password".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="New password"  />}>
      <Empty title="New password" detail="This screen is being built." />
    </Screen>
  );
}
