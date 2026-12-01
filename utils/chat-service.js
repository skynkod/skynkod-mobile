import { supabase } from './supabase';

export const saveChatMessage = async (userId, message) => {
  try {
    const row = {
      user_id: userId,
      role: message.role,
      content: message.content,
      timestamp: message.timestamp || new Date().toISOString(),
    };
    // Koda's sources and routine proposals stay with the answer (Lita, 2026-12-01).
    const meta = (message.sources?.length || message.proposals?.length) ? { sources: message.sources || [], proposals: message.proposals || [] } : null;
    let { error } = await supabase.from('chat_history').insert([meta ? { ...row, meta } : row]);
    // Before the meta column exists on the server: the message itself is never lost.
    if (error && meta) ({ error } = await supabase.from('chat_history').insert([row]));

    if (error) throw error;
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

export const getChatHistory = async (userId, limit = 50) => {
  try {
    const { data, error } = await supabase
      .from('chat_history')
      .select('*')
      .eq('user_id', userId)
      .order('timestamp', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return { success: true, data: data.reverse().map(r => ({ ...r, ...(r.meta || {}) })) };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

export const clearChatHistory = async (userId) => {
  try {
    const { error } = await supabase
      .from('chat_history')
      .delete()
      .eq('user_id', userId);

    if (error) throw error;
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
};
