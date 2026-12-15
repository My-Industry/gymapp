import { Tabs } from 'expo-router/js-tabs';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { headerOptions } from '@/navigation';
import { colors } from '@/theme';

const TABS = [
  { name: 'index', title: 'Home', header: 'Gym Manager', icon: 'home-outline' },
  { name: 'members', title: 'Members', icon: 'people-outline' },
  { name: 'add', title: 'Add', header: 'Register a member', icon: 'person-add-outline' },
  { name: 'records', title: 'Records', header: 'Monthly records', icon: 'calendar-outline' },
  { name: 'more', title: 'More', icon: 'menu-outline' },
];

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: headerOptions.headerStyle,
        headerTitleStyle: headerOptions.headerTitleStyle,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            headerTitle: t.header || t.title,
            tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} size={size} color={color} />,
          }}
        />
      ))}
    </Tabs>
  );
}
