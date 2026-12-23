import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CHAT_MAX_LENGTH,
  REPORT_REASONS,
  type ChatChannel,
  type ChatMessage,
  type ReportReason,
} from '@gece-yarisi/shared';
import { Icon } from '../components/ui/Icon';
import { errorText } from '../i18n/errors';
import { api } from '../net/api';
import { useRoom } from '../store/room';
import { AVATARS } from '../theme/avatars';
import { colors, fonts, radius, space } from '../theme/tokens';
import {
  clearDraft,
  toggleChat,
  setBlocked,
  useChat,
  useChatDocked,
  useChatEnabled,
} from './store';
import { useVisibleArea } from './useVisibleArea';

const TONE: Record<ChatChannel, { accent: string; row?: string }> = {
  all: { accent: colors.night.glow },
  vampires: { accent: '#FF8A9B', row: 'rgba(200,16,46,0.2)' },
  ghosts: { accent: '#9FB4D8', row: 'rgba(159,180,216,0.12)' },
};

/** Geniş ekranda hep açık duran yazışma sütunu. */
export function ChatDock() {
  if (!useChatDocked()) return null;
  return <Panel style={styles.dock} />;
}

/**
 * Telefonda yazışma penceresi: oyuncu ızgarasının üstünü kaplar, sağdaki panel ve düğmeler
 * (Oylamayı Başlat, Rolüm) erişilebilir kalır. Izgaranın kapsayıcısına konur.
 */
export function ChatOverlay() {
  const open = useChat((s) => s.open);
  const enabled = useChatEnabled();
  const docked = useChatDocked();
  if (!open || !enabled || docked) return null;
  return <Overlay />;
}

function Overlay() {
  const area = useVisibleArea();
  const insets = useSafeAreaInsets();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [focused, setFocused] = useState(false);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  // Klavye açıkken pencere, klavyeden kalan alanın tamamını kaplar.
  const compose = focused && area.keyboard;
  useEffect(() => {
    if (compose) anchor.current?.measureInWindow((x: number, y: number) => setOrigin({ x, y }));
  }, [compose, area.top, area.height]);

  return (
    <View ref={anchor} style={styles.anchor}>
      <Panel
        onFocus={setFocused}
        compact={compose}
        onClose={toggleChat}
        style={
          compose
            ? {
                position: 'absolute',
                left: area.left - origin.x,
                top: area.top - origin.y,
                width: area.width,
                height: area.height,
                borderRadius: 0,
                borderWidth: 0,
                paddingLeft: Math.max(insets.left, space.md),
                paddingRight: Math.max(insets.right, space.md),
              }
            : styles.fill
        }
      />
    </View>
  );
}

function Panel({
  style,
  compact = false,
  onFocus,
  onClose,
}: {
  style?: StyleProp<ViewStyle>;
  /** Klavye açık: başlığı gizle, yer mesajlara kalsın */
  compact?: boolean;
  onFocus?: (focused: boolean) => void;
  onClose?: () => void;
}) {
  const { t } = useTranslation();
  const channel = useRoom((s) => s.view?.chat ?? null);
  return (
    <View style={[styles.panel, style]}>
      {!compact && (
        <View style={styles.header}>
          <Text style={[styles.title, channel && { color: TONE[channel].accent }]}>
            {t(`chat.title.${channel ?? 'all'}`)}
          </Text>
          {onClose && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chat.close')}
              hitSlop={10}
              onPress={onClose}
              style={styles.close}
            >
              <Icon name="close" size={18} color={colors.text.secondary} />
            </Pressable>
          )}
        </View>
      )}
      <Messages />
      <Composer channel={channel} onFocus={onFocus} />
    </View>
  );
}

function Messages() {
  const { t } = useTranslation();
  const all = useChat((s) => s.messages);
  const muted = useChat((s) => s.muted);
  const view = useRoom((s) => s.view);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Kullanıcı eskileri okumak için yukarı kaydırdıysa yeni mesajda aşağı çekme. */
  const atEnd = useRef(true);
  const last = useRef({ y: 0, box: '' });
  const shown = all.filter((m) => !muted.has(m.from));
  /** Adına dokunulan mesajın sahibi: engelle / şikâyet et */
  const [picked, setPicked] = useState<ChatMessage | null>(null);
  if (!view) return null;

  if (picked) return <PlayerActions message={picked} onDone={() => setPicked(null)} />;

  return (
    <ScrollView
      ref={list}
      style={styles.list}
      contentContainerStyle={styles.listBody}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={64}
      onScroll={({ nativeEvent: e }) => {
        const y = e.contentOffset.y;
        const box = `${e.layoutMeasurement.height}:${e.contentSize.height}`;
        const end = y + e.layoutMeasurement.height > e.contentSize.height - 40;
        // Klavye açılınca kutu küçülür ve son mesaj kayar; bu, kullanıcının kaydırması değildir.
        if (end) atEnd.current = true;
        else if (box === last.current.box && y < last.current.y) atEnd.current = false;
        last.current = { y, box };
      }}
      onContentSizeChange={() => atEnd.current && list.current?.scrollToEnd({ animated: false })}
      onLayout={() => atEnd.current && list.current?.scrollToEnd({ animated: false })}
      accessibilityLiveRegion="polite"
    >
      {shown.length === 0 && <Text style={styles.empty}>{t('chat.empty')}</Text>}
      {shown.map((m) => {
        const mine = m.from === view.me;
        const avatar = view.players.find((p) => p.id === m.from)?.avatar;
        const color = AVATARS.find((a) => a.key === avatar)?.color ?? colors.text.secondary;
        const tone = TONE[m.channel];
        return (
          <View
            key={m.id}
            style={[styles.row, mine && styles.mine, tone.row && { backgroundColor: tone.row }]}
          >
            <Text style={styles.text}>
              <Text
                style={[styles.name, { color }]}
                onPress={mine ? undefined : () => setPicked(m)}
                accessibilityHint={mine ? undefined : t('chat.actions')}
              >
                {mine ? t('chat.me') : m.nickname}
              </Text>
              {m.channel !== 'all' && (
                <Text style={[styles.tag, { color: tone.accent }]}>
                  {' '}
                  {t(`chat.tag.${m.channel}`)}
                </Text>
              )}
              {'  '}
              {m.text}
            </Text>
          </View>
        );
      })}
      {view.players
        .filter((p) => muted.has(p.id))
        .map((p) => (
          <Pressable key={p.id} accessibilityRole="button" onPress={() => setBlocked(p.id, false)}>
            <Text style={styles.muted}>{t('chat.blocked', { name: p.nickname })}</Text>
          </Pressable>
        ))}
    </ScrollView>
  );
}

/** Bir oyuncuyu engelle ya da nedenini seçerek şikâyet et (şikâyet edilen de engellenir). */
function PlayerActions({ message, onDone }: { message: ChatMessage; onDone: () => void }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<'menu' | 'reason' | 'sent'>('menu');
  const name = message.nickname;

  async function send(reason: ReportReason) {
    const res = await api.report({ playerId: message.from, reason });
    if (!res.ok) return Alert.alert(errorText(res.error));
    setBlocked(message.from, true);
    setStep('sent');
  }

  const items: { label: string; onPress: () => void }[] =
    step === 'menu'
      ? [
          {
            label: t('chat.block'),
            onPress: () => {
              setBlocked(message.from, true);
              onDone();
            },
          },
          { label: t('chat.report'), onPress: () => setStep('reason') },
          { label: t('common.cancel'), onPress: onDone },
        ]
      : step === 'reason'
        ? [
            ...REPORT_REASONS.map((r) => ({
              label: t(`chat.reason.${r}`),
              onPress: () => void send(r),
            })),
            { label: t('common.cancel'), onPress: onDone },
          ]
        : [{ label: t('common.ok'), onPress: onDone }];

  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.actions}>
      <Text style={styles.actionTitle}>
        {t(
          step === 'menu'
            ? 'chat.actionsTitle'
            : step === 'reason'
              ? 'chat.reasonTitle'
              : 'chat.sent',
          { name },
        )}
      </Text>
      <View style={styles.actionGrid}>
        {items.map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            onPress={a.onPress}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Text style={styles.actionText}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

function Composer({
  channel,
  onFocus,
}: {
  channel: ChatChannel | null;
  onFocus?: (focused: boolean) => void;
}) {
  const { t } = useTranslation();
  const draft = useChat((s) => s.draft);
  const inLobby = useRoom((s) => s.view?.status === 'LOBBY');
  const blocked = useRoom((s) => !!s.view?.chatBlocked);
  const [error, setError] = useState<string | null>(null);

  // Gizli kanala yazılan yarım cümle, faz değişince herkese açık kutuda kalmasın.
  useEffect(() => {
    const written = useChat.getState().draft.channel;
    if (written && written !== 'all' && written !== channel) clearDraft();
  }, [channel]);

  if (blocked) return <Text style={styles.closed}>{t('chat.silenced')}</Text>;
  if (!channel) return <Text style={styles.closed}>{t('chat.asleep')}</Text>;

  async function send() {
    const { text, channel: written } = useChat.getState().draft;
    if (!channel || !text.trim()) return;
    // Herkese yazılmış taslak dar kanala düşebilir; tersi asla (sunucu da reddeder).
    const target = written && written !== 'all' ? written : channel;
    clearDraft();
    const res = await api.chat({ channel: target, text });
    setError(res.ok ? null : errorText(res.error));
    // Gitmediyse yazdığı kaybolmasın — bu arada yenisini yazmaya başlamadıysa.
    if (!res.ok && res.error !== 'WRONG_PHASE' && !useChat.getState().draft.text)
      useChat.setState({ draft: { text, channel: target } });
  }

  const tone = TONE[channel];
  const ready = draft.text.trim().length > 0;
  return (
    <View style={styles.composer}>
      {error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      <View style={[styles.inputRow, { borderColor: tone.accent }]}>
        <TextInput
          value={draft.text}
          onChangeText={(text) => {
            setError(null);
            useChat.setState({ draft: { text, channel } });
          }}
          onFocus={() => onFocus?.(true)}
          onBlur={() => onFocus?.(false)}
          onSubmitEditing={() => void send()}
          submitBehavior="submit"
          returnKeyType="send"
          maxLength={CHAT_MAX_LENGTH}
          placeholder={t(`chat.placeholder.${inLobby ? 'lobby' : channel}`)}
          placeholderTextColor={colors.text.secondary}
          accessibilityLabel={t(`chat.placeholder.${inLobby ? 'lobby' : channel}`)}
          autoComplete="off"
          disableFullscreenUI
          selectionColor={tone.accent}
          style={[styles.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('chat.send')}
          disabled={!ready}
          onPress={() => void send()}
          // Düğmeye basınca kutu odağı (ve klavye) kaybetmesin.
          {...(Platform.OS === 'web' && {
            onMouseDown: (e: { preventDefault(): void }) => e.preventDefault(),
          })}
          style={({ pressed }) => [
            styles.send,
            { backgroundColor: tone.accent },
            !ready && styles.sendOff,
            pressed && styles.pressed,
          ]}
        >
          <Icon name="send" size={18} color="#14101F" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { ...StyleSheet.absoluteFill, zIndex: 10 },
  fill: { flex: 1 },
  // Ekranın sağ kenarına yapışık: sahneler (gün doğumu, saldırı) panelin arkasında düzgün kesilir.
  dock: {
    width: 324,
    marginVertical: -space.md,
    marginRight: -space.xl,
    paddingVertical: space.lg,
    paddingHorizontal: space.md,
    borderRadius: 0,
    borderWidth: 0,
    borderLeftWidth: 1,
    backgroundColor: '#0C0D1A',
  },
  panel: {
    gap: space.sm,
    padding: space.sm + 2,
    borderRadius: radius.lg - 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(12,13,26,0.97)',
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    letterSpacing: 2,
    color: colors.text.secondary,
  },
  close: { width: 32, height: 24, alignItems: 'center', justifyContent: 'center' },
  list: { flex: 1, minHeight: 0 },
  listBody: { flexGrow: 1, justifyContent: 'flex-end', gap: 4 },
  empty: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.text.secondary },
  row: {
    alignSelf: 'flex-start',
    maxWidth: '94%',
    paddingHorizontal: space.sm + 2,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.055)',
  },
  mine: { alignSelf: 'flex-end', backgroundColor: 'rgba(124,92,255,0.24)' },
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.text.primary },
  name: { fontFamily: fonts.bodySemi, fontSize: 13 },
  tag: { fontFamily: fonts.bodySemi, fontSize: 11 },
  actions: { flexGrow: 1, justifyContent: 'center', gap: space.md },
  actionTitle: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    lineHeight: 21,
    color: colors.text.primary,
    textAlign: 'center',
  },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  action: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: colors.bg.elevated,
  },
  actionText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.text.primary },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.text.secondary,
    paddingVertical: 4,
    textDecorationLine: 'underline',
  },
  closed: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.text.secondary,
    textAlign: 'center',
    paddingVertical: space.sm + 2,
  },
  composer: { gap: 4 },
  error: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.danger },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: space.md,
    paddingRight: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.bg.surface,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 44,
    padding: 0,
    fontFamily: fonts.bodyMedium,
    // 16'dan küçük yazıda iPhone tarayıcısı kutuya yakınlaşır.
    fontSize: 16,
    color: colors.text.primary,
  },
  send: {
    width: 40,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.35 },
  pressed: { transform: [{ scale: 0.95 }] },
});
