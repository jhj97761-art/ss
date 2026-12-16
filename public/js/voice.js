// 놀이 방법을 한국어로 읽어 준다. 브라우저에 들어 있는 무료 음성 기능만 쓴다.
// 한국어 음성이 없는 기기에서는 아무 소리도 내지 않고 화면의 글만 보인다.
const Voice = (() => {
  const synth = window.speechSynthesis;
  let pending = ''; // 아직 소리가 시작되지 않은 문장

  function koreanVoice() {
    const voices = synth.getVoices().filter(v => v.lang.toLowerCase().startsWith('ko'));
    return voices.find(v => v.localService) || voices[0];
  }

  function stop() {
    pending = '';
    if (synth) synth.cancel();
  }

  function say(text) {
    if (!synth || !window.SpeechSynthesisUtterance) return;
    stop();
    const voice = koreanVoice();
    if (!voice) return;
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.lang = 'ko-KR';
    speech.rate = 0.9;
    speech.pitch = 1.2;
    speech.onstart = () => { if (pending === text) pending = ''; };
    pending = text;
    synth.speak(speech);
  }

  // 일부 브라우저는 click 안에서만 첫 음성을 허용하므로, 시작되지 못한 문장을 다시 읽는다.
  function unlock() {
    if (pending) say(pending);
  }

  if (synth) synth.getVoices(); // 음성 목록을 미리 불러오게 한다
  return { say, stop, unlock };
})();
