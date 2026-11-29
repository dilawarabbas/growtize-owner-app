import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Sign in".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Sign in"  />}>
      <Empty title="Sign in" detail="This screen is being built." />
    </Screen>
  );
}
