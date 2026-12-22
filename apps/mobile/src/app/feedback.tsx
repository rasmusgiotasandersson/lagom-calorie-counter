import { useState } from 'react';
import { Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { useToast } from '../components/Toast';
import { radius, spacing, useTheme } from '../components/theme';
import { MAX_FEEDBACK, sendFeedback, type About, type FeedbackKind } from '../features/feedback';

const about = (language: string): About => ({
  ...(Constants.expoConfig?.version ? { app: Constants.expoConfig.version } : {}),
  ...(Updates.updateId ? { update: Updates.updateId } : {}),
  system: `${Platform.OS} ${Platform.Version}`,
  ...(Platform.OS === 'android' ? { model: `${Platform.constants.Manufacturer} ${Platform.constants.Model}` } : {}),
  language,
});

export default function Feedback() {
  const { t, i18n } = useTranslation();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    setSending(true);
    const result = await sendFeedback({ kind, text: text.trim(), about: about(i18n.language) });
    setSending(false);
    toast({ message: t(result === 'sent' ? 'feedback.sent' : result === 'tooMany' ? 'feedback.tooMany' : 'feedback.failed') });
    // A failed report stays on screen to be sent again.
    if (result === 'sent') router.back();
  };

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: insets.bottom + spacing.xl }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        {(['bug', 'idea'] as const).map((k) => (
          <Chip key={k} label={t(k === 'bug' ? 'feedback.kind.bug' : 'feedback.kind.idea')} selected={kind === k} onPress={() => setKind(k)} />
        ))}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        maxLength={MAX_FEEDBACK}
        placeholder={t(kind === 'bug' ? 'feedback.placeholder.bug' : 'feedback.placeholder.idea')}
        placeholderTextColor={c.placeholder}
        style={{ minHeight: 160, textAlignVertical: 'top', borderWidth: 1, borderRadius: radius, padding: spacing.md, fontSize: 16, color: c.text, borderColor: c.border, backgroundColor: c.inputBg }}
      />
      <Text style={{ color: c.muted }}>{t('feedback.explain')}</Text>
      <Button title={t('feedback.send')} busy={sending} disabled={text.trim() === ''} onPress={() => void send()} />
    </ScrollView>
  );
}
