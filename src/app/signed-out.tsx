import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Signed out".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Signed out"  />}>
      <Empty title="Signed out" detail="This screen is being built." />
    </Screen>
  );
}
