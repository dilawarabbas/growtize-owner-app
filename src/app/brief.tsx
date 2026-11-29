import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Daily brief".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Daily brief"  />}>
      <Empty title="Daily brief" detail="This screen is being built." />
    </Screen>
  );
}
