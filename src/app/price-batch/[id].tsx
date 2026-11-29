import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Price batch".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Price batch"  />}>
      <Empty title="Price batch" detail="This screen is being built." />
    </Screen>
  );
}
