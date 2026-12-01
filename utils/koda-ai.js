import { viewHeaders } from './premium';
import { supabase } from './supabase';
import { buildKodaContext } from './koda-context';
import { runKodaTools } from './koda-tools';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

// Her consent before her messages go to the AI provider (App Store 5.1.2(i),
// audit 2026-11-30), kept in her account with its date, like Dekod's.
export const hasKodaConsent = async (userId) => {
  const { data } = await supabase.from('users').select('consent_koda_at').eq('id', userId).maybeSingle();
  return !!data?.consent_koda_at;
};
export const giveKodaConsent = async (userId) => {
  const { error } = await supabase.from('users').update({ consent_koda_at: new Date().toISOString() }).eq('id', userId);
  if (error) throw error;
};

// Koda runs through our backend, which holds the model key and checks the
// Supabase session. Only { role, content } is sent; the server cleans the rest.
export const askKoda = async (userMessage, conversationHistory = [], language = 'en', profile = null) => {
  if (!API_URL) {
    return {
      error: 'missing_api_url',
      message: "Koda isn't configured yet: add EXPO_PUBLIC_API_URL to .env.local and restart Expo.",
    };
  }

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      return { error: 'not_signed_in', message: 'Please sign in to chat with Koda.' };
    }

    const messages = [...conversationHistory, { role: 'user', content: userMessage }]
      .filter(m => m && !m.error)
      .map(({ role, content }) => ({ role, content }));

    // The user's week (journal, routine, recent products, patterns, plan).
    const context = await buildKodaContext(session.user?.id).catch(() => null);

    // Koda's tools (Lita, 2026-12-01): when Koda asks for one, the app runs it with her
    // data and sends the result back, with the same context, until Koda answers.
    const headers = {
      'content-type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      ...(await viewHeaders(session.user?.id)),
    };
    const turn = [];
    const proposals = [];
    let response;
    let data = {};
    // The server signs each tool step; the next request brings the ticket back (security audit 2026-12-02).
    let ticket = null;
    for (let round = 0; round < 6; round++) {
      response = await fetch(`${API_URL.replace(/\/$/, '')}/koda`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ messages, turn, ticket, language, profile, context }),
      });
      data = await response.json().catch(() => ({}));
      if (!response.ok || !data.pending) break;
      ticket = data.ticket || null;
      turn.push({ role: 'assistant', content: data.assistant || [] });
      if (data.toolCalls?.length) turn.push({ role: 'user', content: await runKodaTools(session.user?.id, data.toolCalls, proposals) });
    }
    if (data.pending) data = { error: 'too_many_steps' };

    if (data.error === 'refusal') {
      return { error: 'refusal', message: "I can't help with that one. Try asking another way?" };
    }

    if (data.error === 'weekly_limit') {
      return { error: 'weekly_limit', left: 0, resetsAt: data.resetsAt, message: "You've used your free questions this week." };
    }

    // The server keeps her consent too (bug hunt 2026-12-01).
    if (data.error === 'consent_required') {
      return { error: 'consent_required', message: 'Koda needs your OK first: close this screen and open Koda again to accept.' };
    }

    if (data.error === 'daily_limit') {
      return {
        error: 'daily_limit',
        message: "You've used your Koda questions for today. Come back tomorrow! 🌙",
      };
    }

    if (!response.ok || data.error) {
      return {
        error: data.error || `HTTP ${response.status}`,
        message: response.status === 401
          ? 'Your session expired. Please sign in again.'
          : 'Sorry, something went wrong. Please try again.',
      };
    }

    return {
      role: 'assistant',
      content: data.content || 'No response',
      // A suggested 7-day plan id, shown as a button under the reply.
      plan: data.plan || null,
      // Free questions left this week (null when unlimited).
      left: typeof data.left === 'number' ? data.left : null,
      // The web pages behind the answer, and the routine changes waiting for her OK.
      sources: Array.isArray(data.sources) ? data.sources : [],
      proposals,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    return {
      error: error.message,
      message: '⚠️ Connection error. Make sure you\'re online and try again.',
    };
  }
};

// { unlimited } or { left, limit, resetsAt } for this week's free questions.
export const getKodaQuota = async () => {
  try {
    if (!API_URL) return null;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return null;
    const response = await fetch(`${API_URL.replace(/\/$/, '')}/koda/quota`, { headers: { Authorization: `Bearer ${session.access_token}`, ...(await viewHeaders(session.user?.id)) } });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
};

export const getKodaSuggestion = (skinConditions = []) => {
  const suggestions = {
    'Acne-prone': '💡 Have you tried a consistent spot treatment routine?',
    'Sensitive': '💡 Consider introducing one new product at a time.',
    'Dry': '💡 Try hydrating serums before moisturizer for extra hydration.',
    'Oily': '💡 Niacinamide can help control excess oil production.',
    'Aging': '💡 Retinol at night and vitamin C in the morning work great together.',
    'Redness': '💡 Centella asiatica is excellent for calming inflammation.',
    'Dehydrated': '💡 Hyaluronic acid works best on damp skin.',
  };

  if (skinConditions.length === 0) {
    return '💡 Tell me about your skin type so I can give better advice!';
  }

  const condition = skinConditions[0];
  return suggestions[condition] || '💡 What specific skincare concern can I help with?';
};

export const generateKodaIntroduction = () => {
  return `Hi! I'm Koda, your AI skin coach. 👋

I'm here to help you with:
• Personalized skincare routines
• Product recommendations
• Ingredient information
• Emergency skin rescue plans
• Skin tracking & analysis

Ask me anything about your skin! What can I help with today?`;
};

// Koda searches the web for products that do the same job as hers, when the catalogue
// has none (Lita, 2026-12-01). `job`: { kind, active, dose, spf, mineral } from rekod's jobOf.
// Answers { products: [{ brand, name, why, url, listFound }] } or { error }.
export const kodaFind = async ({ product, job, exclude = [], language = 'en' }) => {
  if (!API_URL) return { error: 'missing_api_url' };
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { error: 'not_signed_in' };
    const response = await fetch(`${API_URL.replace(/\/$/, '')}/koda/find`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({
        product: { brand: product?.brand || '', name: product?.name || '', category: product?.category || '', ingredients_text: product?.ingredients_text || '' },
        kind: job?.kind, active: job?.active, dose: job?.dose, spf: job?.spf, mineral: !!job?.mineral,
        exclude, language,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.error) return { error: data.error || `HTTP ${response.status}` };
    return { products: Array.isArray(data.products) ? data.products : [] };
  } catch (error) {
    return { error: 'network' };
  }
};
