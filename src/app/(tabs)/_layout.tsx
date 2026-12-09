import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Icon, type IconName } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { getToday } from '@/api/owner';

/** Material 3 bottom navigation: the active tab's icon sits in a soft green pill. */
function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return (
    <View style={{ width: 64, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.accentSoft : 'transparent' }}>
      <Icon name={name} color={focused ? colors.accentDark : colors.muted} />
    </View>
  );
}

export default function TabsLayout() {
  const today = useQuery({ queryKey: ['today', null], queryFn: () => getToday() });
  const waiting = today.data?.approvals.count;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.fg,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { height: 80, paddingTop: 8, backgroundColor: colors.surface, borderTopColor: colors.line },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12, marginTop: 4 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} /> }} />
      <Tabs.Screen
        name="approvals"
        options={{
          title: 'Approvals',
          tabBarIcon: ({ focused }) => <TabIcon name="approvals" focused={focused} />,
          // the tab's badge is narrow: 1004 showed as "10…"
          tabBarBadge: waiting ? (waiting > 99 ? '99+' : waiting) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.bad, fontFamily: fonts.bold, fontSize: 10 },
        }}
      />
      <Tabs.Screen name="numbers" options={{ title: 'Numbers', tabBarIcon: ({ focused }) => <TabIcon name="numbers" focused={focused} /> }} />
      <Tabs.Screen name="couriers" options={{ title: 'Couriers', tabBarIcon: ({ focused }) => <TabIcon name="truck" focused={focused} /> }} />
      <Tabs.Screen name="market" options={{ title: 'Market', tabBarIcon: ({ focused }) => <TabIcon name="tag" focused={focused} /> }} />
    </Tabs>
  );
}
