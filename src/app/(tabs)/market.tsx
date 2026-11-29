import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Market".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Market" back={false} avatar />}>
      <Empty title="Market" detail="This screen is being built." />
    </Screen>
  );
}
