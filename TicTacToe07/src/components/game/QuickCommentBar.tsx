import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { QUICK_COMMENTS } from '../../features/game/comments';
import { GAMING_COLORS } from '../../theme/theme';

export const QuickCommentBar = React.memo(function QuickCommentBarView({
  onSelect,
  cooldownActive,
}: {
  onSelect: (commentId: string) => void;
  cooldownActive: boolean;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quick comments"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.triggerBtn,
          { opacity: pressed ? 0.78 : cooldownActive ? 0.55 : 1 },
        ]}>
        <Text style={styles.triggerText}>💬 Quick Comment</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>QUICK COMMENTS</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10}>
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.grid}>
              {QUICK_COMMENTS.map(item => (
                <Pressable
                  key={item.id}
                  disabled={cooldownActive}
                  onPress={() => {
                    onSelect(item.id);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.chip,
                    { opacity: cooldownActive ? 0.45 : pressed ? 0.72 : 1 },
                  ]}>
                  <Text style={styles.chipText}>{item.text}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
});

const styles = StyleSheet.create({
  triggerBtn: {
    alignSelf: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: GAMING_COLORS.glassBorder,
    backgroundColor: 'rgba(18, 20, 32, 0.9)',
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  triggerText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  sheet: {
    backgroundColor: '#111420',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: GAMING_COLORS.glassBorder,
    padding: 16,
    maxHeight: '55%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  closeText: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 16,
    fontWeight: '800',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  chipText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
