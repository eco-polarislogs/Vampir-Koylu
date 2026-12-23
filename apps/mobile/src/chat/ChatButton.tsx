import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { IconButton } from '../components/ui/IconButton';
import { colors, fonts } from '../theme/tokens';
import { toggleChat, useChat, useChatDocked, useChatEnabled } from './store';

/** Telefonda yazışmayı açar/kapatır; kapalıyken okunmamış mesaj sayısını gösterir. */
export function ChatButton() {
  const { t } = useTranslation();
  const enabled = useChatEnabled();
  const docked = useChatDocked();
  const unread = useChat((s) => s.unread);
  if (!enabled || docked) return null;
  return (
    <View>
      <IconButton
        icon="chat"
        label={unread > 0 ? t('chat.openUnread', { count: unread }) : t('chat.open')}
        onPress={toggleChat}
      />
      {unread > 0 && (
        <View pointerEvents="none" style={styles.badge}>
          <Text style={styles.count}>{unread > 9 ? '9+' : unread}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.blood.base,
  },
  count: { fontFamily: fonts.bodySemi, fontSize: 11, color: '#fff' },
});
