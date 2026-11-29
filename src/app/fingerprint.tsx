import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Turn on fingerprint".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Turn on fingerprint"  />}>
      <Empty title="Turn on fingerprint" detail="This screen is being built." />
    </Screen>
  );
}
