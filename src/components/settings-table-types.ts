import type { Href } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';

export type SettingsTableRow = {
  label: string;
  value?: string;
  href?: Href;
  leading?: LucideIcon;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  testID?: string;
};

export type SettingsTableProps = {
  rows: readonly SettingsTableRow[];
  stackValues?: boolean;
};
