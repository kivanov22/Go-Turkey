import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/src/context/AuthContext';
import { useI18n, LANGS, Lang } from '@/src/i18n';
import { colors, spacing, radius } from '@/src/theme';

export default function Profile() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { t, lang, setLang } = useI18n();

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>{t('app_name')}</Text>
          <Text style={styles.title}>{t('profile')}</Text>
        </View>

        <View style={styles.userCard} testID="profile-user-card">
          {user?.picture ? (
            <Image source={user.picture} style={styles.avatar} contentFit="cover" />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Text style={styles.avatarInitial}>
                {(user?.name || user?.email || 'G')[0].toUpperCase()}
              </Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{user?.name || t('guest')}</Text>
            <Text style={styles.userEmail}>{user?.email || t('not_signed_in')}</Text>
          </View>
          {!user ? (
            <Pressable
              style={styles.actionBtn}
              onPress={() => router.push('/auth')}
              testID="profile-sign-in-button"
            >
              <Text style={styles.actionText}>{t('sign_in')}</Text>
            </Pressable>
          ) : (
            <Pressable
              style={[styles.actionBtn, styles.actionBtnGhost]}
              onPress={logout}
              testID="profile-sign-out-button"
            >
              <Text style={[styles.actionText, { color: colors.brand }]}>{t('sign_out')}</Text>
            </Pressable>
          )}
        </View>

        <Text style={styles.sectionLabel}>{t('language')}</Text>
        <View style={styles.langGrid}>
          {LANGS.map((l) => {
            const active = lang === l.code;
            return (
              <Pressable
                key={l.code}
                style={[styles.langItem, active && styles.langItemActive]}
                onPress={() => setLang(l.code as Lang)}
                testID={`lang-${l.code}`}
              >
                <Text style={[styles.langFlag, active && { color: colors.onBrandPrimary }]}>{l.flag}</Text>
                <Text style={[styles.langLabel, active && { color: colors.onBrandPrimary }]}>{l.label}</Text>
                {active && <Ionicons name="checkmark-circle" size={18} color={colors.onBrandPrimary} />}
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>{t('settings')}</Text>
        <View style={styles.settingsList}>
          <View style={styles.settingRow}>
            <Ionicons name="information-circle-outline" size={20} color={colors.onSurface} />
            <Text style={styles.settingText}>v1.0.0 · Turkey Explorer</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  eyebrow: { fontSize: 12, color: colors.muted, fontWeight: '600', letterSpacing: 1 },
  title: { fontSize: 28, fontWeight: '800', color: colors.onSurface, marginTop: 2 },
  userCard: {
    marginHorizontal: spacing.lg, padding: spacing.lg,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border,
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
  },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surfaceTertiary },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand },
  avatarInitial: { color: colors.onBrandPrimary, fontWeight: '800', fontSize: 22 },
  userName: { fontSize: 16, fontWeight: '800', color: colors.onSurface },
  userEmail: { fontSize: 13, color: colors.muted, marginTop: 2 },
  actionBtn: {
    backgroundColor: colors.brand, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  actionBtnGhost: { backgroundColor: colors.brandTertiary },
  actionText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: 13 },
  sectionLabel: {
    fontSize: 12, color: colors.muted, fontWeight: '700', letterSpacing: 1,
    paddingHorizontal: spacing.lg, marginTop: spacing.xl, marginBottom: spacing.sm,
  },
  langGrid: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  langItem: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
  },
  langItemActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  langFlag: { fontSize: 14, fontWeight: '800', color: colors.muted, width: 28 },
  langLabel: { fontSize: 15, fontWeight: '600', color: colors.onSurface, flex: 1 },
  settingsList: { paddingHorizontal: spacing.lg },
  settingRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
  },
  settingText: { fontSize: 14, color: colors.onSurface, fontWeight: '500' },
});
