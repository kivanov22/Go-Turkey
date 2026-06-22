import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/api';
import { colors, spacing, radius } from '@/src/theme';
import { useI18n } from '@/src/i18n';
import { localized } from '@/src/utils/localized';

type Tip = {
  tip_id: string;
  category: string;
  title: string;
  summary: string;
  body: string;
  icon: string;
  translations?: Record<string, { title?: string; summary?: string; body?: string }>;
};

const CATS = [
  { key: 'all', labelKey: 'all' },
  { key: 'transport', labelKey: 'cat_transport' },
  { key: 'walking', labelKey: 'cat_walking' },
  { key: 'money', labelKey: 'cat_money' },
  { key: 'etiquette', labelKey: 'cat_etiquette' },
];

export default function TipsScreen() {
  const insets = useSafeAreaInsets();
  const { t, lang } = useI18n();
  const [tips, setTips] = useState<Tip[]>([]);
  const [cat, setCat] = useState<string>('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    api.tips(cat === 'all' ? undefined : cat).then(setTips).catch(() => {});
  }, [cat]);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('app_name')}</Text>
        <Text style={styles.title}>{t('travel_tips')}</Text>
      </View>

      <View style={styles.chipsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {CATS.map((c) => {
            const active = c.key === cat;
            return (
              <Pressable
                key={c.key}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setCat(c.key)}
                testID={`tip-chip-${c.key}`}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{t(c.labelKey)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 120 }}>
        {tips.map((tip) => {
          const open = expanded === tip.tip_id;
          const title = localized(tip, lang, 'title');
          const summary = localized(tip, lang, 'summary');
          const body = localized(tip, lang, 'body');
          return (
            <Pressable
              key={tip.tip_id}
              style={styles.card}
              onPress={() => setExpanded(open ? null : tip.tip_id)}
              testID={`tip-card-${tip.tip_id}`}
            >
              <View style={styles.cardHeader}>
                <View style={styles.iconCircle}>
                  <Ionicons name={tip.icon as any} size={20} color={colors.brand} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{title}</Text>
                  <Text style={styles.cardSummary} numberOfLines={open ? undefined : 2}>{summary}</Text>
                </View>
                <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
              </View>
              {open && <Text style={styles.cardBody}>{body}</Text>}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  eyebrow: { fontSize: 12, color: colors.muted, fontWeight: '600', letterSpacing: 1 },
  title: { fontSize: 28, fontWeight: '800', color: colors.onSurface, marginTop: 2 },
  chipsWrap: { height: 56, justifyContent: 'center' },
  chipsRow: { paddingHorizontal: spacing.lg, gap: spacing.sm, alignItems: 'center' },
  chip: {
    height: 36, paddingHorizontal: spacing.md, borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border,
    justifyContent: 'center', flexShrink: 0,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 13, color: colors.onSurface, fontWeight: '600' },
  chipTextActive: { color: colors.onBrandPrimary },
  card: {
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.lg,
    marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconCircle: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brandTertiary,
    alignItems: 'center', justifyContent: 'center',
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.onSurface, marginBottom: 2 },
  cardSummary: { fontSize: 13, color: colors.onSurfaceTertiary, lineHeight: 18 },
  cardBody: { fontSize: 14, color: colors.onSurface, lineHeight: 22, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
});
