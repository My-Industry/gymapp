import { Alert, Linking } from 'react-native';

/** Opens WhatsApp, email or a web page, with a message when the phone has nothing for it. */
export async function openLink(url) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert("Couldn't open that", url);
  }
}
