import { Alert } from 'react-native';

export type RemovalPrompt = {
  title: string;
  message: string;
  cancelLabel: string;
  removeLabel: string;
};

export function confirmRemoval({ title, message, cancelLabel, removeLabel }: RemovalPrompt): Promise<boolean> {
  return new Promise(resolve => {
    Alert.alert(title, message, [
      { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      { text: removeLabel, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
