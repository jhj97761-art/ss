// 그림 목록과 문제 만들기
const QUESTION_COUNT = 4;
const CHOICE_COUNT = 3;

// 같은 그림 찾기: 서로 모양과 색이 뚜렷이 다른 그림만 넣는다.
const PICTURES = [
  ['🐶', '강아지'], ['🐰', '토끼'], ['🐸', '개구리'], ['🐤', '병아리'],
  ['🐘', '코끼리'], ['🐟', '물고기'], ['🍌', '바나나'], ['🍓', '딸기'],
  ['🍇', '포도'], ['🚗', '자동차'], ['⚽', '공'], ['🌻', '해바라기']
].map(([emoji, name]) => ({ emoji, name }));

// 숨은 그림 찾기: 윗부분만 보여도 서로 구별되는 동물 얼굴만 넣는다.
const ANIMALS = [
  ['🐰', '토끼'], ['🐶', '강아지'], ['🐼', '판다'], ['🦁', '사자'],
  ['🐸', '개구리'], ['🐷', '돼지'], ['🐤', '병아리']
].map(([emoji, name]) => ({ emoji, name }));

const COVERS = [
  { id: 'bush', name: '풀숲' }, { id: 'box', name: '상자' }, { id: 'house', name: '작은 집' }
];

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 문제 하나: { target, choices: [{ picture, cover, isAnswer }] }
// cover는 숨은 그림 찾기에서만 쓴다. 가림막마다 서로 다른 동물이 하나씩 숨는다.
function makeQuestions(gameType) {
  const pool = gameType === 'hidden_picture' ? ANIMALS : PICTURES;
  return shuffle(pool).slice(0, QUESTION_COUNT).map(target => {
    const others = shuffle(pool.filter(p => p !== target)).slice(0, CHOICE_COUNT - 1);
    const covers = shuffle(COVERS);
    return {
      target,
      choices: shuffle([target, ...others]).map((picture, i) => ({
        picture, cover: covers[i], isAnswer: picture === target
      }))
    };
  });
}
