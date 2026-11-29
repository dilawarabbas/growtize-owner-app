import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Growtize Pulse".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Growtize Pulse"  />}>
      <Empty title="Growtize Pulse" detail="This screen is being built." />
    </Screen>
  );
}
