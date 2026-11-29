// Tiny UI kit for the POC. Plain React Native components, no design system.
import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

export function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{title}</Text>
      {children}
    </ScrollView>
  );
}

export function Button({ label, onPress, disabled, kind = 'primary' }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  kind?: 'primary' | 'secondary' | 'danger';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, styles[kind], (disabled || pressed) && styles.dim]}
    >
      <Text style={[styles.buttonText, kind === 'secondary' && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

/**
 * Text field. `sensitive` is for recovery words: it disables autocorrect, spell-check, autofill and
 * (Android) IME suggestions via keyboardType="visible-password". Residual risk: a third-party
 * keyboard can still log keystrokes; secureTextEntry is not used because words must stay readable
 * while typing and it does not work with multiline on Android.
 */
export function Field(props: TextInputProps & { label: string; sensitive?: boolean }) {
  const { label, sensitive, ...rest } = props;
  const sensitiveProps: TextInputProps = sensitive
    ? {
        autoComplete: 'off',
        importantForAutofill: 'no',
        spellCheck: false,
        contextMenuHidden: true,
        keyboardType: Platform.OS === 'android' ? 'visible-password' : 'default',
      }
    : {};
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput autoCapitalize="none" autoCorrect={false} style={styles.input} {...sensitiveProps} {...rest} />
    </View>
  );
}

export function Body({ children }: { children: ReactNode }) {
  return <Text style={styles.body}>{children}</Text>;
}

export function Mono({ children }: { children: ReactNode }) {
  return <Text selectable style={styles.mono}>{children}</Text>;
}

export function Warning({ children }: { children: ReactNode }) {
  return <Text style={styles.warning}>{children}</Text>;
}

export function Busy({ label }: { label: string }) {
  return (
    <View style={styles.busy}>
      <ActivityIndicator />
      <Text style={styles.body}>{label}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { padding: 20, paddingTop: 56, gap: 12 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 4 },
  body: { fontSize: 16, lineHeight: 22, color: '#222' },
  mono: { fontFamily: 'monospace', fontSize: 14, color: '#111' },
  warning: { fontSize: 15, lineHeight: 21, backgroundColor: '#fff3cd', borderColor: '#c9a227', borderWidth: 1, padding: 10, borderRadius: 6 },
  field: { gap: 4 },
  label: { fontSize: 14, fontWeight: '600', color: '#333' },
  input: { borderWidth: 1, borderColor: '#bbb', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, fontSize: 16 },
  button: { paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  primary: { backgroundColor: '#1d4ed8' },
  secondary: { backgroundColor: '#e5e7eb' },
  danger: { backgroundColor: '#b91c1c' },
  dim: { opacity: 0.55 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  secondaryText: { color: '#111' },
  busy: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  word: { width: '46%', fontFamily: 'monospace', fontSize: 16, padding: 8, backgroundColor: '#f3f4f6', borderRadius: 6 },
});
