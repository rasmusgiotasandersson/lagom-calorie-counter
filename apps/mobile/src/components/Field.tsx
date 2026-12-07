import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { radius, spacing, TOUCH, useTheme } from './theme';

interface Props extends TextInputProps {
  label: string;
  error?: string;
}

/** A labelled text input; the label is also its accessibility label. */
export function Field({ label, error, style, ...rest }: Props) {
  const c = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: c.muted }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.placeholder}
        {...rest}
        style={[styles.input, { color: c.text, borderColor: error ? c.danger : c.border, backgroundColor: c.inputBg }, rest.multiline && styles.multiline, style]}
      />
      {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, fontSize: 16 },
  multiline: { minHeight: 110, paddingTop: spacing.md, textAlignVertical: 'top' },
});
