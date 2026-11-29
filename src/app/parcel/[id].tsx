import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Parcel".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Parcel"  />}>
      <Empty title="Parcel" detail="This screen is being built." />
    </Screen>
  );
}
