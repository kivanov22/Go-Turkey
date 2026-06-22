import { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, Pressable, KeyboardAvoidingView,
  Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/src/context/AuthContext';
import { colors, spacing, radius } from '@/src/theme';
import { useI18n } from '@/src/i18n';

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { login, register, loginWithGoogle } = useAuth();
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    if (!email.trim() || !password.trim()) {
      setErr('Email and password are required');
      return;
    }
    if (mode === 'register' && !name.trim()) {
      setErr('Name is required');
      return;
    }
    try {
      setBusy(true);
      if (mode === 'login') await login(email.trim(), password);
      else await register(email.trim(), password, name.trim());
      router.back();
    } catch (e: any) {
      setErr(e?.message || 'Auth failed');
    } finally { setBusy(false); }
  };

  const google = async () => {
    setErr(null);
    try {
      setBusy(true);
      await loginWithGoogle();
      router.back();
    } catch (e: any) {
      setErr(e?.message || 'Google sign-in failed');
    } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { paddingTop: insets.top + spacing.md }]}
    >
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.closeBtn} testID="auth-close-button">
          <Ionicons name="close" size={24} color={colors.onSurface} />
        </Pressable>

        <Text style={styles.title}>
          {mode === 'login' ? t('welcome_back') : t('create_account')}
        </Text>
        <Text style={styles.subtitle}>{t('app_name')}</Text>

        <Pressable style={styles.googleBtn} onPress={google} disabled={busy} testID="google-signin-button">
          <Ionicons name="logo-google" size={18} color={colors.onSurface} />
          <Text style={styles.googleText}>{t('continue_with_google')}</Text>
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={styles.divider} />
          <Text style={styles.dividerText}>{t('or')}</Text>
          <View style={styles.divider} />
        </View>

        {mode === 'register' && (
          <View style={styles.field}>
            <Text style={styles.label}>{t('name')}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              style={styles.input}
              placeholder="Ada"
              placeholderTextColor={colors.muted}
              testID="auth-name-input"
            />
          </View>
        )}
        <View style={styles.field}>
          <Text style={styles.label}>{t('email')}</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            style={styles.input}
            placeholder="you@example.com"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            testID="auth-email-input"
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>{t('password')}</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            style={styles.input}
            placeholder="••••••••"
            placeholderTextColor={colors.muted}
            secureTextEntry
            testID="auth-password-input"
          />
        </View>

        {err && <Text style={styles.error} testID="auth-error">{err}</Text>}

        <Pressable style={styles.primaryBtn} onPress={submit} disabled={busy} testID="auth-submit-button">
          {busy ? <ActivityIndicator color={colors.onBrandPrimary} /> : (
            <Text style={styles.primaryText}>
              {mode === 'login' ? t('sign_in') : t('sign_up')}
            </Text>
          )}
        </Pressable>

        <Pressable onPress={() => { setErr(null); setMode(mode === 'login' ? 'register' : 'login'); }} style={styles.switchBtn} testID="auth-switch-mode">
          <Text style={styles.switchText}>
            {mode === 'login' ? `${t('create_account')} →` : `${t('sign_in')} →`}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  closeBtn: { alignSelf: 'flex-end', padding: spacing.sm },
  title: { fontSize: 28, fontWeight: '800', color: colors.onSurface, marginTop: spacing.md },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: spacing.xl, fontWeight: '600', letterSpacing: 1 },
  googleBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.surfaceSecondary, height: 52, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border,
  },
  googleText: { fontSize: 15, fontWeight: '700', color: colors.onSurface },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginVertical: spacing.xl },
  divider: { flex: 1, height: 1, backgroundColor: colors.divider },
  dividerText: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  field: { marginBottom: spacing.md },
  label: { fontSize: 12, color: colors.muted, fontWeight: '700', letterSpacing: 1, marginBottom: 6 },
  input: {
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md, fontSize: 15, color: colors.onSurface,
    borderWidth: 1, borderColor: colors.border,
  },
  error: { color: colors.error, fontSize: 13, marginTop: spacing.sm, fontWeight: '600' },
  primaryBtn: {
    backgroundColor: colors.brand, height: 52, borderRadius: radius.pill,
    alignItems: 'center', justifyContent: 'center', marginTop: spacing.lg,
  },
  primaryText: { color: colors.onBrandPrimary, fontWeight: '800', fontSize: 15 },
  switchBtn: { alignItems: 'center', marginTop: spacing.lg },
  switchText: { color: colors.brand, fontWeight: '700', fontSize: 14 },
});
