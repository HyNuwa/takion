import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { usePreventScreenCapture } from 'expo-screen-capture';
import {
  BackupError,
  DEFAULT_DEVNET_RPC,
  benchScrypt,
  createBackupFile,
  deriveAccount,
  formatLamports,
  generateMnemonic,
  getBalanceLamports,
  isValidMnemonic,
  normalizeMnemonic,
  openBackupFile,
  parseSolToLamports,
  requestDevnetAirdrop,
  sendSolTransfer,
  type Address,
} from '@takion/p16-core';
import { random } from './random';
import { pickBackupFile, shareBackupFile } from './backupIO';
import {
  AuthFailedError,
  VaultKeyInvalidatedError,
  canUseBiometricVault,
  markRecoveryConfirmed,
  sealVault,
  getRecoveryConfirmed,
  unlockMnemonic,
} from './vaultStore';
import { Body, Busy, Button, Field, Mono, Screen, Warning, styles } from './ui';

export type Route =
  | { name: 'welcome' }
  | { name: 'create' }
  | { name: 'backup'; mnemonic?: string }
  | { name: 'home' }
  | { name: 'restore'; reason?: 'invalidated' }
  | { name: 'send' }
  | { name: 'bench' }
  | { name: 'words' };

export interface Nav {
  go: (route: Route) => void;
  refresh: () => Promise<void>;
  address: string | null;
  recoveryConfirmed: string | null;
}

const RPC_URL = process.env.EXPO_PUBLIC_DEVNET_RPC ?? DEFAULT_DEVNET_RPC;
const MIN_PASSWORD = 10;

function errorText(e: unknown): string {
  if (e instanceof BackupError) {
    if (e.code === 'decrypt_failed') return 'Wrong password, or the file was modified.';
    if (e.code === 'address_mismatch') return 'The file does not match its own address check. Do not use it.';
    return `Not a valid backup file (${e.code}).`;
  }
  return e instanceof Error ? e.message : String(e);
}

// --- Welcome ------------------------------------------------------------------------------

export function WelcomeScreen({ nav }: { nav: Nav }) {
  return (
    <Screen title="Takion P16 · R2 Lite">
      <Body>Devnet only. This POC creates a local Solana wallet protected by your biometrics.</Body>
      <Body>Your money is protected by your 12 words or your backup file, not by your email.</Body>
      {!canUseBiometricVault() && (
        <Warning>This device has no strong biometrics enrolled. Enrol a fingerprint or face first.</Warning>
      )}
      <Button label="Create a new wallet" onPress={() => nav.go({ name: 'create' })} />
      <Button kind="secondary" label="Restore from backup file or 12 words" onPress={() => nav.go({ name: 'restore' })} />
      <Button kind="secondary" label="Benchmark scrypt" onPress={() => nav.go({ name: 'bench' })} />
    </Screen>
  );
}

// --- Create: show words, confirm, seal ----------------------------------------------------

export function CreateScreen({ nav }: { nav: Nav }) {
  usePreventScreenCapture('r2lite-words');
  const mnemonic = useMemo(() => generateMnemonic(random), []);
  const words = mnemonic.split(' ');
  const checks = useMemo(() => pickDistinct(3, words.length), [words.length]);
  const [step, setStep] = useState<'show' | 'confirm' | 'sealing'>('show');
  const [answers, setAnswers] = useState<string[]>(['', '', '']);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    const ok = checks.every((idx, i) => answers[i].trim().toLowerCase() === words[idx]);
    if (!ok) return setError('Some words do not match. Check your paper and try again.');
    setError(null);
    setStep('sealing');
    try {
      await sealVault(mnemonic);
      await markRecoveryConfirmed('words');
      await nav.refresh();
      nav.go({ name: 'backup', mnemonic });
    } catch (e) {
      setError(errorText(e));
      setStep('confirm');
    }
  };

  if (step === 'show') {
    return (
      <Screen title="Your 12 words">
        <Warning>Write these words on paper, in order. Anyone who sees them controls your money. Screenshots are blocked.</Warning>
        <View style={styles.words}>
          {words.map((w, i) => (
            <Text key={i} style={styles.word}>{`${i + 1}. ${w}`}</Text>
          ))}
        </View>
        <Button label="I wrote them down" onPress={() => setStep('confirm')} />
      </Screen>
    );
  }
  return (
    <Screen title="Confirm your words">
      {checks.map((idx, i) => (
        <Field
          key={idx}
          label={`Word #${idx + 1}`}
          sensitive
          value={answers[i]}
          onChangeText={(t) => setAnswers((a) => a.map((v, j) => (j === i ? t : v)))}
        />
      ))}
      {error && <Warning>{error}</Warning>}
      {step === 'sealing' ? (
        <Busy label="Sealing the vault key (biometric prompt)…" />
      ) : (
        <>
          <Button label="Confirm and protect with biometrics" onPress={confirm} />
          <Button kind="secondary" label="Show the words again" onPress={() => setStep('show')} />
        </>
      )}
    </Screen>
  );
}

function pickDistinct(count: number, max: number): number[] {
  const out = new Set<number>();
  while (out.size < count) out.add(random(1)[0] % max);
  return [...out].sort((a, b) => a - b);
}

// --- Backup file export -------------------------------------------------------------------

export function BackupScreen({ nav, mnemonic: initial }: { nav: Nav; mnemonic?: string }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [askSaved, setAskSaved] = useState(false);

  const create = async () => {
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError('The passwords do not match.');
    setError(null);
    try {
      setBusy('Unlocking…');
      const mnemonic = initial ?? (await unlockMnemonic()).mnemonic;
      const t0 = Date.now();
      const json = await createBackupFile({
        mnemonic,
        password,
        random,
        onProgress: (p) => setBusy(`Encrypting (scrypt N=2^17)… ${Math.round(p * 100)}%`),
      });
      setBusy(`Encrypted in ${Date.now() - t0} ms. Opening the share sheet…`);
      await shareBackupFile(json);
      // expo-sharing resolves when the sheet closes, with no saved/cancelled result: ask the user.
      setAskSaved(true);
    } catch (e) {
      if (e instanceof VaultKeyInvalidatedError) return nav.go({ name: 'restore', reason: 'invalidated' });
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="Encrypted backup file">
      <Body>
        Choose a backup password. Save the file in Google Drive, iCloud Drive or a USB drive. Without the password the file is useless; we cannot reset it.
      </Body>
      <Field label="Backup password" secureTextEntry value={password} onChangeText={setPassword} />
      <Field label="Repeat password" secureTextEntry value={confirm} onChangeText={setConfirm} />
      {error && <Warning>{error}</Warning>}
      {busy ? <Busy label={busy} /> : <Button label="Create and share backup file" onPress={create} />}
      {askSaved && (
        <>
          <Body>Did you save the file somewhere other than this phone (Drive, iCloud Drive, USB)?</Body>
          <Button
            label="Yes, I saved it"
            onPress={async () => {
              await markRecoveryConfirmed('backup-file');
              await nav.refresh();
              setAskSaved(false);
              setDone(true);
            }}
          />
          <Button kind="secondary" label="No, share it again" onPress={() => setAskSaved(false)} />
        </>
      )}
      {done && <Body>Backup saved. Keep it somewhere other than this phone.</Body>}
      <Button kind="secondary" label={done ? 'Continue' : 'Skip for now'} onPress={() => nav.go({ name: 'home' })} />
    </Screen>
  );
}

// --- Home ---------------------------------------------------------------------------------

export function HomeScreen({ nav }: { nav: Nav }) {
  const [balance, setBalance] = useState<string>('…');
  const [status, setStatus] = useState<string | null>(null);

  const loadBalance = async () => {
    if (!nav.address) return;
    try {
      setBalance(formatLamports(await getBalanceLamports(nav.address as Address, RPC_URL)) + ' SOL');
    } catch (e) {
      setBalance('unavailable (' + errorText(e) + ')');
    }
  };
  useEffect(() => {
    void loadBalance();
  }, [nav.address]);

  const checkKey = async () => {
    setStatus('Waiting for biometrics…');
    try {
      const { address } = await unlockMnemonic();
      setStatus(address === nav.address ? 'Vault key OK: the vault opened and matches.' : 'Vault opened but address differs!');
    } catch (e) {
      if (e instanceof VaultKeyInvalidatedError) return nav.go({ name: 'restore', reason: 'invalidated' });
      setStatus(e instanceof AuthFailedError ? e.message : errorText(e));
    }
  };

  return (
    <Screen title="Wallet (devnet)">
      <Body>Address (m/44'/501'/0'/0')</Body>
      <Mono>{nav.address}</Mono>
      <Body>Balance: {balance}</Body>
      {!nav.recoveryConfirmed && <Warning>Sends are blocked until you save a backup file or confirm your 12 words.</Warning>}
      <Button label="Send devnet SOL" disabled={!nav.recoveryConfirmed} onPress={() => nav.go({ name: 'send' })} />
      <Button kind="secondary" label="Refresh balance" onPress={loadBalance} />
      <Button
        kind="secondary"
        label="Request 1 devnet SOL (airdrop)"
        onPress={async () => {
          try {
            setStatus('Airdrop requested: ' + (await requestDevnetAirdrop(nav.address as Address, RPC_URL)));
          } catch (e) {
            setStatus('Airdrop failed (rate-limited?). Use faucet.solana.com. ' + errorText(e));
          }
        }}
      />
      <Button kind="secondary" label="Export backup file" onPress={() => nav.go({ name: 'backup' })} />
      <Button kind="secondary" label="Check vault key (biometric)" onPress={checkKey} />
      <Button kind="secondary" label="Benchmark scrypt" onPress={() => nav.go({ name: 'bench' })} />
      <Button kind="secondary" label="Show recovery words" onPress={() => nav.go({ name: 'words' })} />
      <Button kind="secondary" label="Restore another wallet" onPress={() => nav.go({ name: 'restore' })} />
      {status && <Body>{status}</Body>}
    </Screen>
  );
}

// --- Send ---------------------------------------------------------------------------------

export function SendScreen({ nav }: { nav: Nav }) {
  const [destination, setDestination] = useState('');
  const [amount, setAmount] = useState('0.01');
  const [rpcUrl, setRpcUrl] = useState(RPC_URL);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Recovery-before-money rule (ADR-004), enforced here too, not only by Home's disabled button.
  if (!nav.recoveryConfirmed) {
    return (
      <Screen title="Send devnet SOL">
        <Warning>Sends are blocked until you save a backup file or confirm your 12 words.</Warning>
        <Button label="Create backup file" onPress={() => nav.go({ name: 'backup' })} />
        <Button kind="secondary" label="Back" onPress={() => nav.go({ name: 'home' })} />
      </Screen>
    );
  }

  const send = async () => {
    setError(null);
    setResult(null);
    if (!(await getRecoveryConfirmed())) return setError('Save a backup file or confirm your 12 words first.');
    let lamports: bigint;
    try {
      lamports = parseSolToLamports(amount);
    } catch (e) {
      return setError(errorText(e));
    }
    try {
      setBusy('Waiting for biometrics…');
      const { mnemonic } = await unlockMnemonic();
      const account = deriveAccount(mnemonic, 0);
      setBusy('Signing and sending…');
      const signature = await sendSolTransfer({ account, destination: destination.trim(), lamports, rpcUrl });
      account.secretKey.fill(0);
      setResult(signature);
    } catch (e) {
      if (e instanceof VaultKeyInvalidatedError) return nav.go({ name: 'restore', reason: 'invalidated' });
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="Send devnet SOL">
      <Field label="Destination address" value={destination} onChangeText={setDestination} />
      <Field label="Amount (SOL)" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <Field label="RPC URL" value={rpcUrl} onChangeText={setRpcUrl} />
      {error && <Warning>{error}</Warning>}
      {busy ? <Busy label={busy} /> : <Button label="Authorize with biometrics and send" onPress={send} />}
      {result && (
        <>
          <Body>Confirmed. Signature:</Body>
          <Mono>{result}</Mono>
          <Button
            kind="secondary"
            label="Open in Solana Explorer"
            onPress={() => Linking.openURL(`https://explorer.solana.com/tx/${result}?cluster=devnet`)}
          />
        </>
      )}
      <Button kind="secondary" label="Back" onPress={() => nav.go({ name: 'home' })} />
    </Screen>
  );
}

// --- Restore (file or words), also the §8 invalidated-key path -----------------------------
// Nothing is wiped before a successful restore: sealVault() writes a new generation and swaps it in
// only after a biometric read-back; replacing a DIFFERENT wallet needs an explicit confirmation.

export function RestoreScreen({ nav, reason }: { nav: Nav; reason?: 'invalidated' }) {
  usePreventScreenCapture('r2lite-restore');
  const [mode, setMode] = useState<'file' | 'words'>('file');
  const [fileText, setFileText] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ mnemonic: string; address: string } | null>(null);

  const seal = async (mnemonic: string) => {
    setBusy('Protecting with biometrics…');
    try {
      await sealVault(mnemonic);
      await markRecoveryConfirmed('restored');
      await nav.refresh();
      nav.go({ name: 'home' });
    } catch (e) {
      const kept = nav.address ? ' Your current wallet on this phone was not changed.' : '';
      setError(errorText(e) + kept);
    } finally {
      setBusy(null);
    }
  };

  const adopt = async (mnemonic: string) => {
    const address = deriveAccount(mnemonic, 0).address;
    if (nav.address && nav.address !== address) {
      setPending({ mnemonic, address });
      return;
    }
    await seal(mnemonic);
  };

  const restoreFromFile = async () => {
    if (!fileText) return setError('Pick a backup file first.');
    setError(null);
    try {
      const t0 = Date.now();
      const opened = await openBackupFile(fileText, password, {
        onProgress: (p) => setBusy(`Decrypting (scrypt N=2^17)… ${Math.round(p * 100)}%`),
      });
      setBusy(`Opened in ${Date.now() - t0} ms: ${opened.address}`);
      await adopt(opened.mnemonic);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const restoreFromWords = async () => {
    const m = normalizeMnemonic(words);
    if (!isValidMnemonic(m)) return setError('These are not 12 valid recovery words (check spelling and order).');
    setError(null);
    await adopt(m);
  };

  if (pending) {
    return (
      <Screen title="Replace the wallet on this phone?">
        <Warning>
          This phone already holds a different wallet. If you continue, it is replaced by the restored one. You can only get the current wallet back with its own backup file or 12 words.
        </Warning>
        <Body>Current wallet</Body>
        <Mono>{nav.address}</Mono>
        <Body>Restored wallet</Body>
        <Mono>{pending.address}</Mono>
        {busy ? (
          <Busy label={busy} />
        ) : (
          <>
            <Button
              kind="danger"
              label="I have the current wallet's backup. Replace it"
              onPress={async () => {
                const { mnemonic } = pending;
                setPending(null);
                await seal(mnemonic);
              }}
            />
            <Button kind="secondary" label="Cancel" onPress={() => setPending(null)} />
          </>
        )}
      </Screen>
    );
  }

  return (
    <Screen title={reason === 'invalidated' ? 'Confirm it is you' : 'Restore wallet'}>
      {reason === 'invalidated' && (
        <Warning>
          Your fingerprint/face settings or screen lock changed, so this phone's key for the wallet was erased by the system. Your money is safe: restore with your backup file or your 12 words.
        </Warning>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button kind={mode === 'file' ? 'primary' : 'secondary'} label="Backup file" onPress={() => setMode('file')} />
        </View>
        <View style={{ flex: 1 }}>
          <Button kind={mode === 'words' ? 'primary' : 'secondary'} label="12 words" onPress={() => setMode('words')} />
        </View>
      </View>
      {mode === 'file' ? (
        <>
          <Button
            kind="secondary"
            label={fileText ? 'File loaded · pick another' : 'Pick backup file'}
            onPress={async () => {
              try {
                const text = await pickBackupFile();
                if (text !== null) setFileText(text);
              } catch (e) {
                setError(errorText(e));
              }
            }}
          />
          <Field label="Backup password" secureTextEntry value={password} onChangeText={setPassword} />
          {busy ? <Busy label={busy} /> : <Button label="Restore from file" onPress={restoreFromFile} />}
        </>
      ) : (
        <>
          <Field label="12 words, separated by spaces" multiline sensitive value={words} onChangeText={setWords} />
          {busy ? <Busy label={busy} /> : <Button label="Restore from words" onPress={restoreFromWords} />}
        </>
      )}
      {error && <Warning>{error}</Warning>}
      <Button kind="secondary" label="Back" onPress={() => nav.go(nav.address ? { name: 'home' } : { name: 'welcome' })} />
    </Screen>
  );
}

// --- Show recovery words (design §2 item 6: export of the 12 words as a last resort) -------
// Unlocks through the biometric-bound vault (expo-secure-store), never expo-local-authentication.
// Words stay hidden until the user confirms; screenshots are blocked; nothing goes to the clipboard.

export function RevealWordsScreen({ nav }: { nav: Nav }) {
  usePreventScreenCapture('r2lite-reveal');
  const [mnemonic, setMnemonic] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => setMnemonic(null), []);

  const unlock = async () => {
    setError(null);
    setBusy(true);
    try {
      setMnemonic((await unlockMnemonic()).mnemonic);
    } catch (e) {
      if (e instanceof VaultKeyInvalidatedError) return nav.go({ name: 'restore', reason: 'invalidated' });
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = () => {
    setMnemonic(null);
    setVisible(false);
    nav.go({ name: 'home' });
  };

  return (
    <Screen title="Recovery words">
      <Warning>
        Anyone who sees these 12 words can take all your money. Make sure nobody is looking and no camera is pointed at the screen. Never type them into a website or send them to anyone, including Takion support.
      </Warning>
      {mnemonic === null ? (
        busy ? (
          <Busy label="Waiting for biometrics…" />
        ) : (
          <Button label="I understand. Unlock with biometrics" onPress={unlock} />
        )
      ) : visible ? (
        <>
          <View style={styles.words}>
            {mnemonic.split(' ').map((w, i) => (
              <Text key={i} style={styles.word}>{`${i + 1}. ${w}`}</Text>
            ))}
          </View>
          <Button kind="secondary" label="Hide words" onPress={() => setVisible(false)} />
        </>
      ) : (
        <Button kind="danger" label="Show the 12 words now" onPress={() => setVisible(true)} />
      )}
      {error && <Warning>{error}</Warning>}
      <Button kind="secondary" label="Done" onPress={leave} />
    </Screen>
  );
}

// --- Benchmark ----------------------------------------------------------------------------

export function BenchScreen({ nav }: { nav: Nav }) {
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<string[]>([]);

  const run = async () => {
    setBusy(true);
    try {
      const r = await benchScrypt(3);
      const engine = (globalThis as { HermesInternal?: unknown }).HermesInternal ? 'Hermes' : 'JSC/other';
      setLines((l) => [
        `${new Date().toISOString()} ${Platform.OS} ${String(Platform.Version)} ${engine}: scrypt N=2^17 r=8 p=1 runs=[${r.runsMs.join(', ')}] ms median=${r.medianMs} ms`,
        ...l,
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Benchmark">
      <Body>Times the backup KDF exactly as used by the backup file (target ≤ ~1 s, design §9 row 9).</Body>
      {busy ? <Busy label="Running 3 × scrypt N=2^17…" /> : <Button label="Run benchmark" onPress={run} />}
      {lines.map((l, i) => (
        <Mono key={i}>{l}</Mono>
      ))}
      <Button kind="secondary" label="Back" onPress={() => nav.go(nav.address ? { name: 'home' } : { name: 'welcome' })} />
    </Screen>
  );
}
