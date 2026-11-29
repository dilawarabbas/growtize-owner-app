import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Unlock".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Unlock"  />}>
      <Empty title="Unlock" detail="This screen is being built." />
    </Screen>
  );
}
