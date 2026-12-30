import { Tabs } from 'expo-router/js-tabs';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { headerOptions } from '@/navigation';
import { useAuth } from '@/state/auth';
import { colors } from '@/theme';

const TABS = [
  { name: 'index', title: 'Home', header: 'Gym Manager', icon: 'home-outline' },
  { name: 'members', title: 'Members', icon: 'people-outline' },
  { name: 'add', title: 'Add', header: 'Register a member', icon: 'person-add-outline' },
  { name: 'records', title: 'Records', header: 'Monthly records', icon: 'calendar-outline' },
  { name: 'notices', title: 'Notices', header: 'Notices from management', icon: 'megaphone-outline' },
  { name: 'more', title: 'More', icon: 'menu-outline' },
];

// The tabs each kind of person gets (the server enforces the same rules). Owner and Managers reach Notices from More.
const VISIBLE = {
  full: ['index', 'members', 'add', 'records', 'more'],
  trainer: ['members', 'more'],
  housekeeping: ['notices', 'members', 'more'],
};

export default function TabsLayout() {
  const { access } = useAuth();
  return (
    <Tabs
      initialRouteName={VISIBLE[access][0]}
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
            href: VISIBLE[access].includes(t.name) ? undefined : null, // null hides the tab
            headerTitle: t.header || t.title,
            tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} size={size} color={color} />,
          }}
        />
      ))}
    </Tabs>
  );
}
