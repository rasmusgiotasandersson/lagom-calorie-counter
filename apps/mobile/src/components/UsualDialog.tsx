import { Modal, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { UsualQuestion } from '@scc/core';
import { Button } from './Button';
import { Card } from './Card';
import { spacing, useTheme } from './theme';

/** Asks whether a food is one the person had before, ahead of using it. Closing it is a no. */
export function UsualDialog({ usual, read, onAnswer }: UsualQuestion & { onAnswer: (yes: boolean) => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const differs = read.trim().toLocaleLowerCase() !== usual.trim().toLocaleLowerCase();
  return (
    <Modal transparent animationType="fade" onRequestClose={() => onAnswer(false)}>
      <View style={styles.back}>
        <Card>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{t('usual.ask.title', { name: usual })}</Text>
          <Text style={{ color: c.muted }}>{differs ? t('usual.ask.read', { read }) : t('usual.ask.body')}</Text>
          <View style={styles.row}>
            <Button title={t('usual.ask.no')} variant="secondary" onPress={() => onAnswer(false)} />
            <Button title={t('usual.ask.yes')} onPress={() => onAnswer(true)} />
          </View>
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0,0,0,0.5)' },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
