/*
 integrated_app_enhanced.js
 Enhances the page with:
 - client-side OCR (Tesseract.js)
 - Web Speech API (fallback)
 - MediaRecorder upload to /api/asr (server-side ASR like OpenAI Whisper)
 - Translate proxy to /api/translate
 - TTS via /api/tts (server-side ElevenLabs) or browser fallback
*/
(function(){
  const byId = id => document.getElementById(id);
  const show = (msg, level='info')=>{ if(window.showNotification) window.showNotification(msg, level); else console.log(level, msg); };

  async function postJson(url, body){
    try{
      const res = await fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
      return await res.json();
    }catch(e){
      return { error: String(e) };
    }
  }

  // OCR using Tesseract.js (loaded via CDN in the original page)
  async function performOCROnImage(imgSrc){
    const out = byId('extracted-text');
    if(!imgSrc){ show('ابتدا تصویر انتخاب شود','warning'); return ''; }
    out.innerHTML = '<div class="quantum-loader"></div><div>در حال OCR...</div>';
    try{
      const { createWorker } = Tesseract;
      const worker = createWorker({ logger: m=>{} });
      await worker.load();
      await worker.loadLanguage('eng+fas+ara');
      await worker.initialize('eng+fas+ara');
      const { data } = await worker.recognize(imgSrc);
      await worker.terminate();
      const text = (data && data.text) ? data.text.trim() : '';
      out.innerHTML = text ? '<pre>'+escapeHtml(text)+'</pre>' : '<div>متنی یافت نشد</div>';
      if(window.createAROverlay) try{ createAROverlay(escapeHtml(text)); }catch(e){console.warn(e);}
      return text;
    }catch(e){
      out.innerHTML = '<div>خطا در OCR: '+escapeHtml(String(e))+'</div>';
      return '';
    }
  }

  // translateText calls /api/translate
  async function translateText(){
    const srcEl = byId('source-text');
    const targetEl = byId('target-lang');
    if(!srcEl) return;
    const text = srcEl.value.trim();
    if(!text){ show('متن وارد نشده','warning'); return; }
    const target = targetEl ? targetEl.value : 'en';
    const resBox = byId('translation-result');
    resBox.innerHTML = '<div class="quantum-loader"></div><div>در حال ترجمه...</div>';
    const resp = await postJson('/api/translate', { text, target });
    if(resp.error){ resBox.innerHTML = '<div class="error">خطا: '+escapeHtml(resp.error)+'</div>'; return; }
    resBox.innerHTML = '<div class="p-4">'+escapeHtml(resp.translated || resp.translation || '')+'</div>';
    return resp.translated || resp.translation || '';
  }

  // MediaRecorder based audio capture and server-side ASR
  async function recordAndTranscribe(durationSec=6){
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ show('دستگاه شما از ضبط صوت پشتیبانی نمی‌کند','error'); return; }
    try{
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
      recorder.start();
      show('شروع ضبط صدا: '+durationSec+' ثانیه','info');
      await new Promise(r=>setTimeout(r, durationSec*1000));
      recorder.stop();
      await new Promise(res=> recorder.onstop = res);
      stream.getTracks().forEach(t=>t.stop());
      const blob = new Blob(chunks, { type: 'audio/webm' });
      // send to /api/asr
      const fd = new FormData();
      fd.append('file', blob, 'recording.webm');
      const resp = await fetch('/api/asr', { method:'POST', body: fd });
      const json = await resp.json();
      if(json.error){ show('ASR error: '+json.error,'error'); return null; }
      const text = json.text || json.transcript || '';
      const recogEl = byId('recognized-text');
      if(recogEl) recogEl.textContent = text;
      // auto-translate
      const target = byId('speech-target-lang') ? byId('speech-target-lang').value : 'en';
      const trans = await postJson('/api/translate', { text, target });
      const tEl = byId('translated-speech');
      if(tEl) tEl.textContent = trans.translated || trans.translation || '';
      return text;
    }catch(e){
      show('خطا در ضبط یا ارسال: '+String(e),'error');
      return null;
    }
  }

  // TTS: try server-side /api/tts first; fallback to browser SpeechSynthesis
  async function playTranslatedSpeech(){
    const translatedEl = byId('translated-speech') || byId('translation-result');
    if(!translatedEl) return;
    const text = translatedEl.textContent.trim();
    if(!text){ show('متن ترجمه‌ای وجود ندارد','warning'); return; }
    // try server-side TTS
    try{
      const resp = await fetch('/api/tts', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text, voice: 'alloy' }) });
      if(resp.ok){
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.play();
        return;
      }
    }catch(e){
      console.warn('Server TTS failed', e);
    }
    // browser fallback
    const utter = new SpeechSynthesisUtterance(text);
    const voices = speechSynthesis.getVoices();
    if(voices && voices.length) utter.voice = voices.find(v=>v.lang && v.lang.startsWith('fa')) || voices[0];
    speechSynthesis.speak(utter);
  }

  function escapeHtml(s){ return s? String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') : ''; }

  // Expose globally
  window.performOCROnImage = performOCROnImage;
  window.translateText = translateText;
  window.recordAndTranscribe = recordAndTranscribe;
  window.playTranslatedSpeech = playTranslatedSpeech;

  // Wire existing UI if present
  document.addEventListener('DOMContentLoaded', ()=>{
    const tb = byId('translate-btn'); if(tb) tb.addEventListener('click', e=>{ e.preventDefault(); translateText(); });
    const recBtn = byId('record-btn'); if(recBtn) recBtn.addEventListener('click', e=>{ e.preventDefault(); recordAndTranscribe(6); });
    const speakBtns = document.querySelectorAll('[data-play-translation]'); speakBtns.forEach(b=>b.addEventListener('click', e=>{ e.preventDefault(); playTranslatedSpeech(); }));
    console.log('integrated_app_enhanced loaded');
  });
})();