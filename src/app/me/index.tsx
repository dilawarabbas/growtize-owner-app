import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Me".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Me"  />}>
      <Empty title="Me" detail="This screen is being built." />
    </Screen>
  );
}
