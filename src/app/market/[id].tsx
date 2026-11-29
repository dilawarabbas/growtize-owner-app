import { AppBar, Empty, Screen } from '@/ui/components';

// TODO: built from the design canvas screen "Product".
export default function Placeholder() {
  return (
    <Screen header={<AppBar title="Product"  />}>
      <Empty title="Product" detail="This screen is being built." />
    </Screen>
  );
}
