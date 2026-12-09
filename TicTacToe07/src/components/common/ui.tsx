import React, { ReactNode } from 'react';
import { Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AvatarId, ThemeId } from '../../types/models';
import { AVATARS } from '../../config/game';
import { PALETTES } from '../../theme/theme';
import { GamingBackground } from './GamingBackground';

export function Screen({
  theme,
  children,
  scroll = true,
  overlay,
}: {
  theme: ThemeId;
  children: ReactNode;
  scroll?: boolean;
  overlay?: ReactNode;
}): React.JSX.Element {
  const palette = PALETTES[theme];
  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <StatusBar barStyle="light-content" />
      <GamingBackground />
      <SafeAreaView style={styles.safe}>
        {scroll ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
            {children}
          </ScrollView>
        ) : (
          <View style={styles.scroll}>{children}</View>
        )}
      </SafeAreaView>
      {overlay ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {overlay}
        </View>
      ) : null}
    </View>
  );
}

export function Title({ theme, children, subtitle }: { theme: ThemeId; children: ReactNode; subtitle?: string }): React.JSX.Element {
  const palette = PALETTES[theme];
  return (
    <View style={styles.titleWrap}>
      <Text style={[styles.title, { color: palette.text }]}>{children}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: palette.muted }]}>{subtitle}</Text> : null}
    </View>
  );
}

export function AppButton({
  theme,
  label,
  onPress,
  secondary = false,
  disabled = false,
}: {
  theme: ThemeId;
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}): React.JSX.Element {
  const palette = PALETTES[theme];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: secondary ? palette.surface : palette.accent,
          borderColor: secondary ? palette.border : 'rgba(255,255,255,0.2)',
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
          transform: [{ scale: pressed && !disabled ? 0.98 : 1 }],
        },
      ]}>
      <Text style={[styles.buttonText, { color: palette.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ theme, children }: { theme: ThemeId; children: ReactNode }): React.JSX.Element {
  const palette = PALETTES[theme];
  return (
    <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <View pointerEvents="none" style={styles.cardHighlight} />
      {children}
    </View>
  );
}

export function Label({ theme, children, muted = false }: { theme: ThemeId; children: ReactNode; muted?: boolean }): React.JSX.Element {
  const palette = PALETTES[theme];
  return <Text style={[styles.label, { color: muted ? palette.muted : palette.text }]}>{children}</Text>;
}

export function Field({ theme, ...props }: TextInputProps & { theme: ThemeId }): React.JSX.Element {
  const palette = PALETTES[theme];
  return (
    <TextInput
      {...props}
      placeholderTextColor={palette.muted}
      style={[
        styles.field,
        { color: palette.text, backgroundColor: palette.card, borderColor: palette.border },
        props.style,
      ]}
    />
  );
}

export function AvatarPicker({
  theme,
  selected,
  onSelect,
}: {
  theme: ThemeId;
  selected: AvatarId;
  onSelect: (id: AvatarId) => void;
}): React.JSX.Element {
  const palette = PALETTES[theme];
  return (
    <View style={styles.avatarRow}>
      {AVATARS.map(avatar => {
        const isSelected = selected === avatar.id;
        return (
          <Pressable
            key={avatar.id}
            accessibilityRole="button"
            accessibilityLabel={`${avatar.label} avatar`}
            onPress={() => onSelect(avatar.id)}
            style={[
              styles.avatar,
              isSelected ? styles.avatarSelected : styles.avatarUnselected,
              {
                backgroundColor: palette.card,
                borderColor: isSelected ? palette.accent : palette.border,
              },
            ]}>
            <Text style={styles.avatarText}>{avatar.emoji}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function avatarEmoji(id: AvatarId): string {
  return AVATARS.find(item => item.id === id)?.emoji ?? '⭐';
}

export function BackHeader({ theme, title, onBack }: { theme: ThemeId; title: string; onBack: () => void }): React.JSX.Element {
  const palette = PALETTES[theme];
  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={10}>
        <Text style={[styles.back, { color: palette.o }]}>‹</Text>
      </Pressable>
      <Text style={[styles.headerTitle, { color: palette.text }]}>{title}</Text>
      <View style={styles.headerSpacer} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 16, gap: 12 },
  titleWrap: { alignItems: 'center', marginBottom: 4 },
  title: { fontSize: 26, fontWeight: '900', letterSpacing: 1.2, textAlign: 'center' },
  subtitle: { fontSize: 13, textAlign: 'center', marginTop: 4 },
  button: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '800', textAlign: 'center', letterSpacing: 0.4 },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
  },
  cardHighlight: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  label: { fontSize: 14, fontWeight: '700' },
  field: { minHeight: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  avatarRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  avatarSelected: { borderWidth: 2 },
  avatarUnselected: { borderWidth: 1 },
  avatarText: { fontSize: 22 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  back: { fontSize: 36, fontWeight: '700', width: 44 },
  headerTitle: { fontSize: 17, fontWeight: '800', letterSpacing: 0.6 },
  headerSpacer: { width: 44 },
});
