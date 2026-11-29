import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Numbers".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Numbers" back={false} avatar />}>
      <Empty title="Numbers" detail="This screen is being built." />
    </Screen>
  );
}
