import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Allow notifications".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Allow notifications"  />}>
      <Empty title="Allow notifications" detail="This screen is being built." />
    </Screen>
  );
}
