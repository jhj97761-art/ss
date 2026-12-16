// 화면 전환과 게임 진행
(() => {
  const WRONG_MS = 450;
  const CORRECT_MS = { same_picture: 1200, hidden_picture: 1600 };
  const HINT_AFTER = 2; // 한 문제에서 이만큼 틀리면 힌트
  const HOLD_MS = 1000;
  const RESULT_LOCK_MS = 900; // 연타로 완료 화면을 지나치지 않도록 잠깐 잠금

  const STAR = 'M32 5l8 17 19 2-14 13 4 19-17-10-17 10 4-19L5 24l19-2z';
  const HEART = 'M32 57C10 41 5 30 5 21 5 11 12 6 19 6c6 0 11 4 13 9 2-5 7-9 13-9 7 0 14 5 14 15 0 9-5 20-27 36z';
  const COLORS = ['#FF9AA8', '#FFC148', '#7CC9EE', '#8ED39A', '#C3A5EE'];

  const $ = id => document.getElementById(id);
  const screens = { home: $('screen-home'), play: $('screen-play'), result: $('screen-result') };
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const state = {
    screen: 'home',  // 'home' | 'play' | 'result'
    round: null      // { gameType, questions, currentIndex, phase: 'answering' | 'wrong' | 'correct' }
  };

  let timer = null; // 진행 타이머는 항상 하나뿐이다
  function later(fn, ms) {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  }

  /* ---------- 화면 전환 ---------- */
  function show(name) {
    clearTimeout(timer); // 이전 화면의 예약 동작 취소
    Voice.stop();
    $('effects').replaceChildren();
    $('party').replaceChildren();
    $('save-note').textContent = '';
    $('exit-hint').classList.remove('show');
    state.screen = name;
    for (const key in screens) screens[key].hidden = key !== name;
    $('account').hidden = name === 'play'; // 게임 중에는 보호자 로그인 버튼을 없앤다
    screens[name].focus({ preventScroll: true });
  }

  function goHome() {
    state.round = null;
    show('home');
  }

  function startRound(gameType) {
    state.round = { gameType, questions: makeQuestions(gameType), currentIndex: 0, phase: 'answering' };
    show('play');
    renderQuestion();
  }

  let resultShownAt = 0;
  function finishRound() {
    show('result');
    resultShownAt = performance.now();
    Sound.finish();
    makeParty();
    saveLog(state.round);
  }

  // 놀이 기록 저장. 축하 화면은 결과를 기다리지 않으며, 실패해도 아이 화면에는 알리지 않는다.
  async function saveLog(round) {
    if (round.saveRequested || !window.savePlayLog) return; // 한 판에 한 번만
    round.saveRequested = true;
    try {
      const saved = await window.savePlayLog(round.gameType, round.questions.length);
      // 저장이 늦게 끝났을 때 다른 화면이나 다음 판에 문구가 나오지 않게 확인한다.
      if (saved && state.round === round && state.screen === 'result') {
        $('save-note').textContent = '놀이 기록이 저장되었어요';
      }
    } catch (e) {
      console.error('놀이 기록 저장 실패:', e);
    }
  }

  /* ---------- 게임 화면 ---------- */
  function renderProgress(doneCount) {
    const total = state.round.questions.length;
    $('progress').setAttribute('aria-label', `${total}문제 중 ${doneCount}문제 완료`);
    $('progress').innerHTML = state.round.questions.map((_, i) =>
      `<svg viewBox="0 0 64 64" class="${i < doneCount ? 'done' : ''}"><circle cx="32" cy="32" r="22"/></svg>`
    ).join('');
  }

  function renderQuestion() {
    const { gameType, questions, currentIndex } = state.round;
    const { target, choices } = questions[currentIndex];
    const hiddenGame = gameType === 'hidden_picture';

    state.round.wrongCount = 0; // 힌트를 줄 때만 쓰고 저장하지 않는다
    renderProgress(currentIndex);
    const prompt = hiddenGame ? '어디에 숨었을까요?' : '똑같은 그림을 찾아요';
    $('prompt').textContent = prompt;
    Voice.say(prompt);

    const targetEl = $('target');
    targetEl.textContent = target.emoji;
    targetEl.setAttribute('aria-label', `찾을 그림: ${target.name}`);
    targetEl.style.animation = 'none'; // 문제마다 등장 애니메이션 다시 시작
    void targetEl.offsetWidth;
    targetEl.style.animation = '';

    $('choices').replaceChildren(...choices.map((choice, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = hiddenGame ? 'card card--hide' : 'card';
      card.dataset.action = 'choose';
      card.dataset.index = i;
      card.setAttribute('aria-label', hiddenGame ? choice.cover.name : choice.picture.name);
      card.innerHTML = hiddenGame
        ? coverBack(choice.cover.id)
          + `<span class="card-emoji">${choice.picture.emoji}</span>`
          + coverFront(choice.cover.id)
        : `<span class="card-emoji">${choice.picture.emoji}</span>`;
      return card;
    }));
  }

  function choose(card) {
    const round = state.round;
    if (!round || round.phase !== 'answering') return; // 피드백 중에는 입력 무시
    const choice = round.questions[round.currentIndex].choices[card.dataset.index];

    if (!choice.isAnswer) {
      round.phase = 'wrong';
      round.wrongCount += 1;
      card.classList.add('wrong');
      later(() => {
        card.classList.remove('wrong');
        round.phase = 'answering';
        if (round.wrongCount >= HINT_AFTER) showHint(round);
      }, WRONG_MS);
      return;
    }

    round.phase = 'correct';
    card.classList.remove('hint');
    card.classList.add('correct', 'open');
    Voice.stop();
    Sound.correct();
    burst(card);
    renderProgress(round.currentIndex + 1);
    later(() => {
      round.currentIndex += 1;
      if (round.currentIndex >= round.questions.length) return finishRound();
      round.phase = 'answering';
      renderQuestion();
    }, CORRECT_MS[round.gameType]);
  }

  function showHint(round) {
    const index = round.questions[round.currentIndex].choices.findIndex(c => c.isAnswer);
    const card = $('choices').children[index];
    card.classList.remove('hint'); // 또 틀리면 처음부터 다시 튄다
    void card.offsetWidth;
    card.classList.add('hint');
  }

  /* ---------- 가림막 SVG: 왼쪽·오른쪽 반쪽이 열린다 ---------- */
  function coverBack(id) {
    if (id === 'bush') return '';
    const [x, y] = id === 'house' ? [42, 112] : [34, 92]; // 닫혔을 때 뒷판이 비치지 않는 크기
    return `<svg viewBox="0 0 200 200"><rect x="${x}" y="${y}" width="${200 - x * 2}" height="${182 - y}" rx="8" fill="#B5814F"/></svg>`;
  }

  function coverFront(id) {
    const shapes = {
      bush: [
        `<g fill="#74BF83"><circle cx="45" cy="140" r="40"/><circle cx="80" cy="120" r="37"/>
         <rect x="10" y="135" width="98" height="50" rx="22"/></g>
         <g fill="#9AD6A3"><circle cx="48" cy="128" r="8"/><circle cx="78" cy="150" r="8"/><circle cx="36" cy="160" r="6"/></g>`,
        `<g fill="#74BF83"><circle cx="155" cy="140" r="40"/><circle cx="120" cy="120" r="37"/>
         <rect x="92" y="135" width="98" height="50" rx="22"/></g>
         <g fill="#9AD6A3"><circle cx="125" cy="118" r="8"/><circle cx="156" cy="142" r="8"/><circle cx="122" cy="162" r="6"/></g>`
      ],
      box: [
        `<rect x="34" y="92" width="66.5" height="90" fill="#EBBd82"/><rect x="26" y="88" width="74.5" height="20" rx="5" fill="#DBA566"/>
         <rect x="90" y="108" width="10.5" height="30" fill="#F8DDB4"/>`,
        `<rect x="99.5" y="92" width="66.5" height="90" fill="#EBBD82"/><rect x="99.5" y="88" width="74.5" height="20" rx="5" fill="#DBA566"/>
         <rect x="99.5" y="108" width="10.5" height="30" fill="#F8DDB4"/>
         <path d="M140 172v-20m-7 7 7-7 7 7" fill="none" stroke="#B5814F" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
      ],
      house: [
        `<rect x="40" y="118" width="60.5" height="66" fill="#FFF8EE"/>
         <path d="M24 122 42 94q3-6 10-6h48.5v42H32q-12 0-8-8z" fill="#F7A79D"/>
         <path d="M40 112q10 9 20 0 10 9 20 0 10 9 20 0" fill="none" stroke="#E88F86" stroke-width="4" stroke-linecap="round"/>
         <rect x="50" y="140" width="24" height="24" rx="5" fill="#BFE6F7" stroke="#FFCB5C" stroke-width="5"/>
         <path d="M84 184v-32q0-10 16.5-10v42z" fill="#FFCB5C"/>`,
        `<rect x="99.5" y="118" width="60.5" height="66" fill="#FFF8EE"/>
         <path d="M176 122 158 94q-3-6-10-6H99.5v42H168q12 0 8-8z" fill="#F7A79D"/>
         <path d="M100 112q10 9 20 0 10 9 20 0 10 9 20 0" fill="none" stroke="#E88F86" stroke-width="4" stroke-linecap="round"/>
         <rect x="126" y="140" width="24" height="24" rx="5" fill="#BFE6F7" stroke="#FFCB5C" stroke-width="5"/>
         <path d="M116 184v-32q0-10-16.5-10v42z" fill="#FFCB5C"/><circle cx="109" cy="166" r="3" fill="#B5814F"/>`
      ]
    }[id];
    return `<svg viewBox="0 0 200 200" class="cover-${id}">
      <g class="half half-l">${shapes[0]}</g><g class="half half-r">${shapes[1]}</g></svg>`;
  }

  /* ---------- 축하 효과 ---------- */
  const random = (min, max) => min + Math.random() * (max - min);

  function burst(card) {
    const box = card.getBoundingClientRect();
    const count = calmMotion.matches ? 5 : 18;
    for (let i = 0; i < count; i++) {
      const size = random(28, 58);
      const angle = (i / count) * Math.PI * 2;
      const distance = box.width * random(.55, .95);
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance;
      const holder = document.createElement('div');
      holder.innerHTML = `<svg viewBox="0 0 64 64" width="${size}" height="${size}"
        fill="${COLORS[i % COLORS.length]}"><path d="${i % 2 ? HEART : STAR}"/></svg>`;
      const el = holder.firstChild;
      el.style.left = `${box.left + box.width / 2 - size / 2}px`;
      el.style.top = `${box.top + box.height / 2 - size / 2}px`;
      $('effects').append(el);

      if (calmMotion.matches) {
        el.style.transform = `translate(${x}px, ${y}px)`;
        setTimeout(() => el.remove(), 1200);
      } else {
        el.animate([
          { transform: 'translate(0, 0) scale(.2)', opacity: 1 },
          { transform: `translate(${x}px, ${y}px) scale(1.1) rotate(40deg)`, opacity: 1, offset: .6 },
          { transform: `translate(${x * 1.15}px, ${y * 1.15 + 40}px) scale(.7) rotate(80deg)`, opacity: 0 }
        ], { duration: random(1000, 1350), easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
      }
    }
  }

  function makeParty() {
    if (calmMotion.matches) return;
    let html = '';
    for (let i = 0; i < 9; i++) {
      const width = random(60, 100);
      html += `<svg class="balloon" viewBox="0 0 60 120" width="${width}"
        style="left:${i * 11 + random(-2, 4)}%;animation-duration:${random(6, 10)}s;animation-delay:${random(0, 3)}s">
        <path d="M30 72q-8 14 0 24t0 22" fill="none" stroke="#B79A86" stroke-width="2"/>
        <path d="M24 74h12l-6-9z" fill="${COLORS[i % 5]}"/>
        <ellipse cx="30" cy="36" rx="26" ry="33" fill="${COLORS[i % 5]}"/>
        <ellipse cx="20" cy="24" rx="6" ry="10" fill="#fff" opacity=".55"/></svg>`;
    }
    for (let i = 0; i < 44; i++) {
      html += `<i class="confetti" style="left:${random(0, 98)}%;width:${random(9, 15)}px;height:${random(12, 22)}px;
        background:${COLORS[i % 5]};animation-duration:${random(3, 6)}s;animation-delay:${random(0, 3)}s"></i>`;
    }
    $('party').innerHTML = html;
  }

  /* ---------- 입력 처리 ---------- */
  function run(button) {
    switch (button.dataset.action) {
      case 'start': return startRound(button.dataset.game);
      case 'choose': return choose(button);
      case 'again':
      case 'home':
        if (performance.now() - resultShownAt < RESULT_LOCK_MS) return;
        return button.dataset.action === 'again' ? startRound(state.round.gameType) : goHome();
    }
  }

  // 유아는 손가락을 미끄러뜨리며 누르므로 click 대신 '누른 버튼 위에서 뗐는지'로 판단한다.
  const pressed = new Map();
  let lastPointerAt = -Infinity;

  document.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const button = e.target.closest('[data-action]');
    if (button) pressed.set(e.pointerId, button);
  });
  document.addEventListener('pointercancel', e => pressed.delete(e.pointerId));
  document.addEventListener('pointerup', e => {
    lastPointerAt = performance.now();
    Sound.unlock();
    const button = pressed.get(e.pointerId);
    pressed.delete(e.pointerId);
    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (button && under && under.closest('[data-action]') === button) run(button);
  });
  // 키보드·화면 읽기 프로그램의 click만 처리한다. 터치 직후 따라오는 click은 무시한다.
  document.addEventListener('click', e => {
    Sound.unlock();
    Voice.unlock();
    if (e.detail !== 0 && performance.now() - lastPointerAt < 700) return;
    const button = e.target.closest('[data-action]');
    if (button) run(button);
  });
  document.addEventListener('contextmenu', e => e.preventDefault());

  // 나가기: 1초 동안 길게 눌러야 한다 (유아 오터치 방지)
  const exit = $('exit');
  let holdTimer = null;
  let hintTimer = null;
  function stopHold() {
    clearTimeout(holdTimer);
    exit.classList.remove('holding');
  }
  exit.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    stopHold();
    exit.classList.add('holding');
    holdTimer = setTimeout(() => { stopHold(); goHome(); }, HOLD_MS);
  });
  exit.addEventListener('pointerup', () => {
    stopHold();
    $('exit-hint').classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => $('exit-hint').classList.remove('show'), 1500);
  });
  exit.addEventListener('pointercancel', stopHold);
  exit.addEventListener('pointerleave', stopHold);
  exit.addEventListener('click', e => { if (e.detail === 0) goHome(); }); // 키보드
})();
