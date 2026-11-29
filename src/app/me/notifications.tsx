import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Notifications".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Notifications"  />}>
      <Empty title="Notifications" detail="This screen is being built." />
    </Screen>
  );
}
