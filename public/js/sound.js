// Web Audio API 효과음. 음원 파일 없이 코드로 소리를 만든다.
// 소리를 못 내는 기기에서도 게임은 계속되어야 하므로 오류는 밖으로 던지지 않는다.
const Sound = (() => {
  let ctx = null;

  // 브라우저는 사용자가 화면을 만진 뒤에만 소리를 허용한다.
  function unlock() {
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch (e) {
      ctx = null;
    }
  }

  function note(freq, start, length, volume) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  // notes: [주파수, 시작 시각(초), 길이(초)]
  function play(notes) {
    unlock();
    if (!ctx) return;
    const now = ctx.currentTime + 0.03;
    notes.forEach(([freq, at, length]) => {
      note(freq, now + at, length, 0.2);
      note(freq * 2, now + at, length * 0.6, 0.05); // 종소리 같은 반짝임
    });
  }

  const C5 = 523.25, E5 = 659.25, F5 = 698.46, G5 = 783.99, A5 = 880, C6 = 1046.5;

  return {
    unlock,
    correct: () => play([[C5, 0, .3], [E5, .12, .3], [G5, .24, .3], [C6, .36, .6]]),
    finish: () => play([
      [G5, 0, .2], [G5, .16, .2], [G5, .32, .2], [C6, .48, .5],
      [A5, .84, .3], [F5, .84, .3], [C6, 1.1, 1], [G5, 1.1, 1], [E5, 1.1, 1]
    ])
  };
})();
