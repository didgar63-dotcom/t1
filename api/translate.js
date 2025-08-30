const fetch = global.fetch || require('node-fetch');
module.exports = async (req, res) => {
  try {
    const { text, target } = req.body || {};
    if(!text) return res.status(400).json({ error: 'missing text' });
    const OPENAI_KEY = process.env.OPENAI_API_KEY;
    const DEEPL_KEY = process.env.DEEPL_API_KEY;
    if(OPENAI_KEY){
      // Use OpenAI Chat Completions for high-quality translation
      const system = `You are a helpful translator. Translate the user's text to the target language exactly without adding extra commentary.`;
      const messages = [
        { role:'system', content: system },
        { role:'user', content: `Translate to ${target}: ${text}` }
      ];
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + OPENAI_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gpt-4o-mini', messages, max_tokens: 2000 })
      });
      const j = await r.json();
      const translated = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content ? j.choices[0].message.content.trim() : null;
      if(!translated) return res.json({ error: 'no_translation' });
      return res.json({ translated });
    } else if (DEEPL_KEY) {
      // Call DeepL API
      const params = new URLSearchParams();
      params.append('auth_key', DEEPL_KEY);
      params.append('text', text);
      params.append('target_lang', (target||'EN').toUpperCase());
      const r = await fetch('https://api-free.deepl.com/v2/translate', { method:'POST', body: params });
      const j = await r.json();
      if(j && j.translations && j.translations[0] && j.translations[0].text) return res.json({ translated: j.translations[0].text });
      return res.json({ error: 'deepl_failed', detail: j });
    } else {
      // fallback: echo + tag
      return res.json({ translated: text + ' [translated→' + (target||'en') + ']' });
    }
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
};
