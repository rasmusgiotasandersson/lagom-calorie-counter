import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Card } from './Card';
import { Field } from './Field';
import { spacing, useTheme } from './theme';

interface Props {
  initial: string;
  /** Whether a name is already someone else's, which a variant's may not be. */
  taken: (name: string) => boolean;
  /** The name chosen, or null when the dialog is closed without one. */
  onDone: (name: string | null) => void;
}

/** Asks what a new variant is called. Mounted only while asking, so the field starts fresh. */
export function NameDialog({ initial, taken, onDone }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const [name, setName] = useState(initial);
  const clash = taken(name);
  return (
    <Modal transparent animationType="fade" onRequestClose={() => onDone(null)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.back}>
        <Card>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{t('variant.title')}</Text>
          <Field label={t('library.name')} value={name} onChangeText={setName} autoFocus {...(clash ? { error: t('variant.taken') } : {})} />
          <View style={styles.row}>
            <Button title={t('common.cancel')} variant="ghost" onPress={() => onDone(null)} />
            <Button title={t('common.save')} disabled={clash || !name.trim()} onPress={() => onDone(name.trim())} />
          </View>
        </Card>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0,0,0,0.5)' },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
