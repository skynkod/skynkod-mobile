import React, { useState, useEffect, useRef, useCallback } from 'react';
import { syncSoon } from '../utils/journey';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, StyleSheet, TextInput, FlatList, Pressable, ActivityIndicator, Platform, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { KodaFace } from '../components/Koda';
import { applyRoutineProposal } from '../utils/koda-tools';
import * as WebBrowser from 'expo-web-browser';
import { askKoda, generateKodaIntroduction, getKodaQuota, hasKodaConsent, giveKodaConsent } from '../utils/koda-ai';
import { getSituation } from '../utils/emergency-plans';
import { useLanguage } from '../utils/LanguageContext';
import { useSkinProfile } from '../utils/useSkinProfile';
import { saveChatMessage, getChatHistory } from '../utils/chat-service';
import { isDiscreet } from '../utils/privacy';
import { useAuth } from '../utils/AuthContext';
import { Screen, Chip, LoadingView, useColors } from '../components/ui';
import { SPACING, RADIUS, TYPE, LIGHT_COLORS } from '../utils/theme';
import { track } from '../utils/analytics';
import { GlossyScope, GTYPE, GFW, glassCard, GlossyFill } from '../components/glossy'
import FeatureIcon from '../components/FeatureIcon'

const SUGGESTIONS = [
  'Build me a simple morning routine',
  'Can I use retinol with vitamin C?',
  'How do I calm a breakout fast?',
  'Which SPF for oily skin?',
];

const intro = (t) => ({ role: 'assistant', content: t(generateKodaIntroduction()), timestamp: new Date().toISOString() });

function KodaScreenInner({ route, navigation }) {
  const colors = useColors();
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const profile = useSkinProfile(user?.id);
  const [messages, setMessages] = useState([intro(t)]);
  const [inputText, setInputText] = useState('');

  // Opened from Home's "Why?": start with the question typed in, ready to send.
  const prefill = route?.params?.prefill;
  // Opened from another flow (routine builder): show a back arrow to it, and
  // forget it once the user leaves so the Koda tab opens normally next time.
  const returnTo = route?.params?.returnTo;
  useFocusEffect(
    useCallback(() => () => {
      if (navigation?.getState?.()) navigation.setParams({ returnTo: undefined, prefill: undefined });
    }, [navigation])
  );
  useEffect(() => {
    if (prefill) setInputText(prefill);
  }, [prefill]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  // Free users: 3 questions a week, back every Monday. null = unknown/unlimited.
  const [quota, setQuota] = useState(null);
  useFocusEffect(useCallback(() => { getKodaQuota().then(q => q && setQuota(q)); }, [user?.id]));
  const limited = quota && !quota.unlimited;
  const outOfQuestions = limited && quota.left <= 0;
  const listRef = useRef(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!user?.id) {
        setInitialLoading(false);
        return;
      }
      const result = await getChatHistory(user.id, 50);
      if (active && result.success && result.data?.length > 0) {
        setMessages([intro(t), ...result.data]);
      }
      if (active) setInitialLoading(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Discreet mode deletes the saved conversation: on each visit, nothing of it
  // stays on screen or goes to Koda as context (audit 2026-11-30).
  useFocusEffect(useCallback(() => {
    if (user?.id) isDiscreet(user.id).then(d => { if (d) setMessages([intro(t)]); }).catch(() => {});
  }, [user?.id]));

  // Asked once, before the first question: where her messages go (audit 2026-11-30).
  const [consent, setConsent] = useState(undefined);
  useFocusEffect(useCallback(() => {
    if (user?.id) hasKodaConsent(user.id).then(setConsent).catch(() => setConsent(false));
  }, [user?.id]));
  const agree = async () => {
    try {
      await giveKodaConsent(user.id);
      setConsent(true);
    } catch (error) {
      setConsent(false);
      Alert.alert(t('Error'), t('Check your connection and try again.')); // no more silent failure offline (bug hunt 2026-12-01)
    }
  };

  // Koda's routine proposals (Lita, 2026-12-01): applied only on her tap.
  const markProposal = (message, proposal, status) => setMessages(prev => prev.map(m => (m === message
    ? { ...m, proposals: m.proposals.map(x => (x.id === proposal.id ? { ...x, status } : x)) } : m)));
  const confirmProposal = async (message, proposal) => {
    try {
      const res = await applyRoutineProposal(user.id, proposal);
      if (res.rekod) {
        markProposal(message, proposal, 'Your Rekod routine is changed from Rekod: choose the step there.');
        navigation.navigate('Rekod');
        return;
      }
      markProposal(message, proposal, res.already ? 'Already in your routine.' : res.notThere ? 'It wasn’t in that routine.' : proposal.action === 'add' ? 'Added to your routine.' : 'Removed from your routine.');
    } catch (error) {
      Alert.alert(t('Error'), t('Check your connection and try again.'));
    }
  };

  const scrollToBottom = () => setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);

  const send = async (text) => {
    const content = (text ?? inputText).trim();
    if (!content || loading || consent !== true) return;
    setInputText('');

    const userMessage = { role: 'user', content, timestamp: new Date().toISOString() };
    const history = messages;
    setMessages(prev => [...prev, userMessage]);
    setLoading(true);
    scrollToBottom();
    // Discreet mode: Koda conversations aren't kept.
    const keep = user?.id && !(await isDiscreet(user.id));
    track('koda_message'); // only that a message was sent, never its content

    let reply;
    try {
      const response = await askKoda(content, history, language, profile);
      if (response.error === 'weekly_limit') {
        // No error bubble: the gentle card below takes over. Her question isn't
        // left unanswered in the chat: it goes back in the box, for when she can ask.
        setMessages(prev => prev.filter(m => m !== userMessage));
        setInputText(content);
        setQuota(q => ({ ...(q || {}), unlimited: false, left: 0, resetsAt: response.resetsAt }));
        setLoading(false);
        return;
      }
      if (keep) await saveChatMessage(user.id, userMessage);
      reply = response.error
        ? { role: 'assistant', content: t(response.message) || t('Sorry, something went wrong.'), timestamp: new Date().toISOString(), error: true }
        : response;
      if (!response.error && typeof response.left === 'number') setQuota(q => ({ ...(q || {}), unlimited: false, left: response.left }));
    } catch (error) {
      if (keep) saveChatMessage(user.id, userMessage);
      reply = { role: 'assistant', content: t('Oops! Connection issue. Please try again.'), timestamp: new Date().toISOString(), error: true };
    }

    setMessages(prev => [...prev, reply]);
    // Error bubbles stay local so they never get replayed to the API.
    if (user?.id && !reply.error) { if (keep) saveChatMessage(user.id, reply); syncSoon(user.id, 2000); }
    setLoading(false);
    scrollToBottom();
  };

  if (initialLoading) return <LoadingView label={t('Loading your chat…')} />;

  const showSuggestions = messages.length <= 1 && !loading;

  const renderItem = ({ item }) => {
    const isUser = item.role === 'user';
    return (
      <View style={[styles.row, isUser ? styles.rowUser : styles.rowKoda]}>
        {/* Koda's own face (Lita, 2026-11-09): calm when something went wrong or her skin needs a plan, happy otherwise. */}
        {!isUser ? <KodaFace mood={item.error || item.plan ? 'calm' : 'happy'} size={34} /> : null}
        <View
          style={[
            styles.bubble,
            isUser
              ? { backgroundColor: colors.primary, borderBottomRightRadius: 6 }
              : { ...glassCard(colors), borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: 6 },
            item.error && { backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft },
          ]}
        >
          <Text style={[GTYPE.body, { color: isUser ? colors.onPrimary : item.error ? colors.danger : colors.text }]}>{item.content}</Text>
          {!isUser && item.plan && getSituation(item.plan) ? (
            <Pressable
              onPress={() => navigation.navigate('Emergency', { situation: item.plan, openedAt: Date.now() })}
              style={({ pressed }) => [styles.planButton, { backgroundColor: colors.primary, overflow: 'hidden', opacity: pressed ? 0.85 : 1 }]}
            ><GlossyFill />
              <FeatureIcon name="medkit-outline" size={16} color={colors.onPrimary} />
              <Text style={[GTYPE.caption, { color: colors.onPrimary, ...GFW('700'), flexShrink: 1 }]}>
                {t('Start the 7-day plan')} · {t(getSituation(item.plan).title)}
              </Text>
            </Pressable>
          ) : null}
          {/* The web pages Koda read for this answer (Lita, 2026-12-01) */}
          {!isUser && item.sources?.length ? (
            <View style={{ marginTop: 8, gap: 2 }}>
              <Text style={[GTYPE.caption, { color: colors.muted, ...GFW('700') }]}>{t('Sources')}</Text>
              {item.sources.map(src => (
                <Text key={src.url} onPress={() => (/^https:\/\//i.test(src.url || '') ? WebBrowser.openBrowserAsync(src.url).catch(() => {}) : null)} numberOfLines={1} style={[GTYPE.caption, { color: colors.primary }]}>{src.title}</Text>
              ))}
            </View>
          ) : null}
          {/* A routine change Koda proposed: nothing happens until she confirms */}
          {!isUser && item.proposals?.length ? item.proposals.map(pr => (
            <View key={pr.id} style={[styles.proposal, { backgroundColor: colors.primarySoft }]}>
              <Text style={[GTYPE.caption, { color: colors.text, ...GFW('700') }]}>
                {pr.action === 'add'
                  ? t('Add {product} to your {period} routine?', { product: `${pr.product.brand} ${pr.product.name}`, period: t(pr.period === 'morning' ? 'morning' : 'evening') })
                  : t('Remove {product} from your {period} routine?', { product: `${pr.product.brand} ${pr.product.name}`, period: t(pr.period === 'morning' ? 'morning' : 'evening') })}
              </Text>
              {pr.status ? (
                <Text style={[GTYPE.caption, { color: colors.muted, marginTop: 4 }]}>{t(pr.status)}</Text>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <Pressable onPress={() => confirmProposal(item, pr)} style={[styles.proposalBtn, { backgroundColor: colors.primary }]} accessibilityRole="button">
                    <Text style={[GTYPE.caption, { color: colors.onPrimary, ...GFW('700') }]}>{t('Confirm')}</Text>
                  </Pressable>
                  <Pressable onPress={() => markProposal(item, pr, 'Not changed.')} style={[styles.proposalBtn, { borderColor: colors.border, borderWidth: 1 }]} accessibilityRole="button">
                    <Text style={[GTYPE.caption, { color: colors.text, ...GFW('700') }]}>{t('No, thanks')}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )) : null}
          <Text style={[styles.time, { color: isUser ? colors.onPrimary : colors.muted }]}>
            {new Date(item.timestamp || item.created_at || Date.now()).toLocaleTimeString(language === 'fr' ? 'fr-FR' : [], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </View>
    );
  };

  const canSend = inputText.trim().length > 0 && !loading;

  return (
    <Screen scroll={false} keyboard back={!!returnTo} title="Koda" subtitle={t('Your AI skin coach')} contentStyle={{ paddingHorizontal: 0 }}>
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item, idx) => `${item.id || item.timestamp}-${idx}`}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        onContentSizeChange={scrollToBottom}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        ListFooterComponent={
          <>
            {loading ? (
              <View style={[styles.row, styles.rowKoda]}>
                {/* Thinking: curious, bobbing gently, and saying so. */}
                <KodaFace mood="curious" size={34} float />
                <View style={[styles.bubble, { ...glassCard(colors), borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={[GTYPE.caption, { color: colors.textSecondary }]}>{t('Koda is thinking…')}</Text>
                </View>
              </View>
            ) : null}
            {showSuggestions ? (
              <View style={styles.suggestions}>
                {SUGGESTIONS.map(s => (
                  <Chip key={s} label={t(s)} onPress={() => send(t(s))} />
                ))}
              </View>
            ) : null}
          </>
        }
      />

      {consent === false ? (
        <View style={[styles.outCard, { borderTopColor: colors.border, backgroundColor: colors.bg }]}>
          <Text style={[GTYPE.bodyStrong, { color: colors.text, textAlign: 'center' }]}>{t('Before you ask Koda')}</Text>
          <Text style={[GTYPE.caption, { color: colors.textSecondary, textAlign: 'center', marginTop: 4, lineHeight: 18 }]}>
            {t('Koda’s answers come from Claude, an AI by Anthropic, our AI provider in the United States. To answer you, your messages are sent to Anthropic with your skin profile, your routine and the names of your products, and, if you agreed to share your health details, your journal and your sleep. Koda can search the web for you, and remembers what matters for your skin (you see and delete it in Privacy). Anthropic doesn’t use any of it to train its AI. Koda gives skincare tips, not medical advice.')}
          </Text>
          <Pressable onPress={agree} accessibilityRole="button" style={({ pressed }) => [styles.unlock, { opacity: pressed ? 0.85 : 1 }]}>
            <Text style={{ color: '#FFFFFF', ...GFW('700'), fontSize: 15 }}>{t('I agree')}</Text>
          </Pressable>
        </View>
      ) : outOfQuestions ? (
        <View style={[styles.outCard, { borderTopColor: colors.border, backgroundColor: colors.bg }]}>
          <Text style={[GTYPE.bodyStrong, { color: colors.text, textAlign: 'center' }]}>{t("You've used your {n} free questions this week 🌸", { n: quota.limit || 3 })}</Text>
          <Text style={[GTYPE.caption, { color: colors.textSecondary, textAlign: 'center', marginTop: 4, lineHeight: 18 }]}>
            {t('Koda will be back for you on Monday, with {n} new free questions.', { n: quota.limit || 3 })}{'\n'}{t('Want to keep chatting now? Premium gives you Koda every day.')}
          </Text>
          <Pressable onPress={() => navigation.navigate('Premium')}
            style={({ pressed }) => [styles.unlock, { opacity: pressed ? 0.85 : 1 }]}>
            <Ionicons name="diamond" size={15} color={LIGHT_COLORS.accent} />
            <Text style={{ color: '#FFFFFF', ...GFW('700'), fontSize: 15 }}>{t('Unlock Koda with Premium')}</Text>
          </Pressable>
          <Text style={[GTYPE.caption, { color: colors.muted, textAlign: 'center', marginTop: SPACING.sm }]}>{t('See you Monday 👋')}</Text>
        </View>
      ) : (
      <>
      {limited ? (
        <Text style={[styles.quotaLine, { color: quota.left === 1 ? colors.primary : colors.muted }]}>
          {quota.left === 1
            ? t('This is your last free question this week. Make it count! 💬')
            : quota.left >= (quota.limit || 3)
              ? t('Every Monday, you get {n} free questions with Koda 🌸', { n: quota.limit || 3 })
              : t('{n} free questions left this week · back to {limit} on Monday', { n: quota.left, limit: quota.limit || 3 })}
        </Text>
      ) : null}
      <View style={[styles.composer, { borderTopColor: colors.border, backgroundColor: colors.bg }]}>
        <TextInput
          style={[styles.input, { ...glassCard(colors), borderColor: colors.border, color: colors.text }]}
          placeholder={t('Ask Koda anything…')}
          placeholderTextColor={colors.muted}
          value={inputText}
          onChangeText={setInputText}
          multiline
          editable={!loading}
        />
        <Pressable
          onPress={() => send()}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel={t('Send')}
          style={[styles.send, { backgroundColor: colors.primary, overflow: 'hidden', opacity: canSend ? 1 : 0.4 }]}
        ><GlossyFill />
          <Ionicons name="arrow-up" size={20} color={colors.onPrimary} />
        </Pressable>
      </View>
      </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  proposal: { marginTop: 10, borderRadius: 14, padding: 10 },
  proposalBtn: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  list: { paddingHorizontal: SPACING.xl, paddingBottom: SPACING.lg, gap: SPACING.md },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: SPACING.sm },
  quotaLine: { fontSize: 12, textAlign: 'center', paddingHorizontal: SPACING.xl, paddingTop: SPACING.sm },
  outCard: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: SPACING.xl, paddingTop: SPACING.lg, paddingBottom: SPACING.lg },
  unlock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 999, backgroundColor: LIGHT_COLORS.secondary, marginTop: SPACING.lg },
  rowUser: { justifyContent: 'flex-end' },
  rowKoda: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.lg },
  time: { fontSize: 10, marginTop: 4, opacity: 0.7, alignSelf: 'flex-end' },
  planButton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, marginTop: 10, alignSelf: 'flex-start' },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginTop: SPACING.sm },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: SPACING.sm, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, maxHeight: 120, minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: SPACING.lg, paddingTop: 12, paddingBottom: 12, fontSize: 15 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});


// The glossy universe (Lita, 2026-10-28): same screen, in pink glass by day and deep plum at night.
export default function KodaScreen(props) {
  return <GlossyScope><KodaScreenInner {...props} /></GlossyScope>
}
