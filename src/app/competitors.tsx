import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Competitor sites".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Competitor sites"  />}>
      <Empty title="Competitor sites" detail="This screen is being built." />
    </Screen>
  );
}
