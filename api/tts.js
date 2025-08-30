const fetch = global.fetch || require('node-fetch');
module.exports = async (req, res) => {
  try{
    const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY;
    const { text, voice } = req.body || {};
    if(!text) return res.status(400).json({ error: 'missing text' });
    if(!ELEVEN_KEY) return res.status(501).json({ error: 'ELEVENLABS_API_KEY not configured - browser TTS fallback available' });
    // ElevenLabs TTS API v1 example
    const payload = { voice: voice || 'alloy', input: text };
    const r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + (voice || 'alloy'), {
      method: 'POST',
      headers: { 'xi-api-key': ELEVEN_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    if(!r.ok) return res.status(500).json({ error: 'eleven_failed', status: r.status });
    const arrayBuf = await r.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', buffer.length);
    return res.end(buffer);
  }catch(err){
    return res.status(500).json({ error: String(err) });
  }
};
