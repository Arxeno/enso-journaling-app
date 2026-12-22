import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';

import { TextButton } from './TextButton';

interface ConfirmActionProps {
  label: string;
  /** What will happen, said plainly before it does. */
  question: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
}

/** For things that can't be undone: the first tap only asks. */
export function ConfirmAction({ label, question, confirm, cancel, onConfirm }: ConfirmActionProps) {
  const { colors } = useTheme();
  const [asking, setAsking] = useState(false);

  if (!asking) return <TextButton label={label} onPress={() => setAsking(true)} />;
  return (
    <View>
      <Text accessibilityLiveRegion="polite" style={[uiType.body, { color: colors.ink }]}>
        {question}
      </Text>
      <View style={styles.answers}>
        <TextButton label={cancel} strong onPress={() => setAsking(false)} />
        <TextButton
          label={confirm}
          onPress={() => {
            setAsking(false);
            onConfirm();
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  answers: { flexDirection: 'row', gap: space.xl },
});
