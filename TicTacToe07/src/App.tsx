import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from './context/AppContext';
import { RootNavigator } from './navigation/RootNavigator';

export default function App(): React.JSX.Element {
  return <SafeAreaProvider><AppProvider><RootNavigator /></AppProvider></SafeAreaProvider>;
}
