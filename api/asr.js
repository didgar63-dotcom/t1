const fs = require('fs');
module.exports = async (req, res) => {
  try {
    // If no OPENAI key, return error instructing to use Web Speech API fallback
    const OPENAI_KEY = process.env.OPENAI_API_KEY;
    if(!OPENAI_KEY) return res.json({ error: 'OPENAI_API_KEY not configured on server' });
    // expect multipart/form-data with field 'file'
    const data = await new Promise((resolve,reject)=>{
      let chunks=[];
      req.on('data', c=>chunks.push(c));
      req.on('end', ()=>resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
    // We will forward the raw body to OpenAI's /v1/audio/transcriptions endpoint using fetch and FormData
    const fetch = global.fetch || require('node-fetch');
    const FormData = global.FormData || require('form-data');
    const form = new FormData();
    form.append('file', data, { filename: 'recording.webm' });
    form.append('model', 'whisper-1');
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + OPENAI_KEY },
      body: form
    });
    const j = await r.json();
    if(j && (j.text || j.transcription || j.transcript)) return res.json({ text: j.text || j.transcription || j.transcript });
    // older response shape
    if(j && j.error) return res.json({ error: j.error });
    return res.json({ error: 'no_transcript', detail: j });
  } catch(err){
    return res.status(500).json({ error: String(err) });
  }
};
