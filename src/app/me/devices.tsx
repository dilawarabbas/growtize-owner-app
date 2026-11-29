import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Devices and security".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Devices and security"  />}>
      <Empty title="Devices and security" detail="This screen is being built." />
    </Screen>
  );
}
