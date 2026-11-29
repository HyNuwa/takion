import { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, StyleSheet } from 'react-native';
import { getActiveAddress, getRecoveryConfirmed } from './src/vaultStore';
import {
  BackupScreen,
  BenchScreen,
  CreateScreen,
  HomeScreen,
  RestoreScreen,
  RevealWordsScreen,
  SendScreen,
  WelcomeScreen,
  type Nav,
  type Route,
} from './src/screens';
import { Busy, Screen } from './src/ui';

/** Reads account 0's address from the unauthenticated active pointer (no biometric prompt). */
async function readVaultAddress(): Promise<string | null> {
  try {
    return await getActiveAddress();
  } catch {
    return null;
  }
}

export default function App() {
  const [route, setRoute] = useState<Route | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [recoveryConfirmed, setRecoveryConfirmed] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setAddress(await readVaultAddress());
    setRecoveryConfirmed(await getRecoveryConfirmed());
  }, []);

  useEffect(() => {
    void (async () => {
      const a = await readVaultAddress();
      await refresh();
      setRoute(a ? { name: 'home' } : { name: 'welcome' });
    })();
  }, [refresh]);

  const nav: Nav = { go: setRoute, refresh, address, recoveryConfirmed };

  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="dark" />
      {route === null && (
        <Screen title="Loading">
          <Busy label="Opening…" />
        </Screen>
      )}
      {route?.name === 'welcome' && <WelcomeScreen nav={nav} />}
      {route?.name === 'create' && <CreateScreen nav={nav} />}
      {route?.name === 'backup' && <BackupScreen nav={nav} mnemonic={route.mnemonic} />}
      {route?.name === 'home' && <HomeScreen nav={nav} />}
      {route?.name === 'restore' && <RestoreScreen nav={nav} reason={route.reason} />}
      {route?.name === 'send' && <SendScreen nav={nav} />}
      {route?.name === 'bench' && <BenchScreen nav={nav} />}
      {route?.name === 'words' && <RevealWordsScreen nav={nav} />}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({ root: { flex: 1, backgroundColor: '#fff' } });
