import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '@/src/api';
import { useAuth } from '@/src/context/AuthContext';
import { useI18n, LANGS, Lang } from '@/src/i18n';
import { colors, spacing, radius } from '@/src/theme';

export default function Profile() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const [mine, setMine] = useState<any[]>([]);

  useFocusEffect(useCallback(() => {
    if (!user) { setMine([]); return; }
    api.mySuggestions().then(setMine).catch(() => setMine([]));
  }, [user]));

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

        {user?.is_admin && (
          <Pressable
            style={styles.adminRow}
            onPress={() => router.push('/admin')}
            testID="profile-admin-button"
          >
            <View style={styles.adminIcon}>
              <Ionicons name="shield-checkmark" size={18} color={colors.onBrandPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.adminTitle}>{t('admin_panel')}</Text>
              <Text style={styles.adminSub}>{t('admin_review_suggestions')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        )}

        {user && mine.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>{t('my_suggestions')}</Text>
            <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
              {mine.map((m) => (
                <Pressable
                  key={m.place_id}
                  style={styles.suggestionRow}
                  onPress={() => router.push(`/place/${m.place_id}`)}
                  testID={`mine-${m.place_id}`}
                >
                  <Image source={m.image} style={styles.suggestionImage} contentFit="cover" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.suggestionName} numberOfLines={1}>{m.name}</Text>
                    <Text style={styles.suggestionMeta}>{m.city} · {m.category}</Text>
                  </View>
                  <View style={[
                    styles.badge,
                    m.status === 'approved' ? styles.badgeApproved : styles.badgePending,
                  ]}>
                    <Text style={[
                      styles.badgeText,
                      { color: m.status === 'approved' ? colors.onSuccess : '#fff' },
                    ]}>
                      {m.status === 'approved' ? '✓ ' + (t('approved') || 'Approved') : t('pending')}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}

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
            <Text style={styles.settingText}>v1.2.0 · Turkey Explorer</Text>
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

  adminRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginHorizontal: spacing.lg, marginTop: spacing.md,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surfaceInverse, borderRadius: radius.md,
  },
  adminIcon: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brand,
    alignItems: 'center', justifyContent: 'center',
  },
  adminTitle: { fontSize: 14, fontWeight: '800', color: colors.onSurfaceInverse },
  adminSub: { fontSize: 12, color: colors.borderStrong, marginTop: 2 },

  sectionLabel: {
    fontSize: 12, color: colors.muted, fontWeight: '700', letterSpacing: 1,
    paddingHorizontal: spacing.lg, marginTop: spacing.xl, marginBottom: spacing.sm,
  },

  suggestionRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border,
  },
  suggestionImage: { width: 48, height: 48, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary },
  suggestionName: { fontSize: 14, fontWeight: '700', color: colors.onSurface },
  suggestionMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm },
  badgePending: { backgroundColor: colors.warning },
  badgeApproved: { backgroundColor: colors.success },
  badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },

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
