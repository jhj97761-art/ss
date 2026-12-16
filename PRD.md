# PRD: 만 3세 유아용 간단 고르기 게임 웹앱 (가칭)

- 문서 버전: 1.0
- 작성일: 2026-12-16
- 대상 독자: 초보 개발자, AI 코딩 도구

**읽는 방법**

- `[보완]` 표시는 초안에 없어서 이 문서에서 정한 기본값이다. 그대로 구현하되, 바꿀 수 있는 항목은 13장에 모았다.
- 요구사항 번호(예: `PLAY-03`)는 작업 지시와 테스트에서 그대로 인용한다.
- 이 문서에 없는 기능은 만들지 않는다.

---

## 1. 개요

만 3세 유아가 부모·교사와 함께 쓰는 웹 게임이다. 로그인 없이 첫 화면에서 게임을 고르고, 큰 그림 버튼을 눌러 한 판(3~5문제)을 즐긴다.

| 사용자 | 하는 일 | 화면 설계 조건 |
|---|---|---|
| 유아 (만 3세) | 게임 선택, 그림 터치 | 글을 읽지 못한다고 가정한다. 그림만 보고 진행할 수 있어야 한다 |
| 보호자 (부모·교사) | 게임 실행, 원하면 Google 로그인 | 글 안내와 로그인 버튼은 보호자용이다 |

### 용어

| 용어 | 뜻 |
|---|---|
| 한 판 (round) | 게임 시작부터 축하 화면까지. 3~5문제 |
| 문제 (question) | 정답 그림 1개와 선택 버튼 2~3개로 된 한 화면 |
| 정답 그림 (target) | 유아가 찾아야 하는 그림 |
| 놀이 기록 (playLog) | 한 판을 끝냈을 때 Firestore에 저장하는 문서 1개 |

## 2. 범위

**만드는 것 (MVP)**

1. 게임 2종: 같은 그림 찾기(`same_picture`), 숨은 그림 찾기(`hidden_picture`)
2. 화면 3개: 홈, 게임, 축하
3. 정답 효과음·애니메이션, 오답 흔들림
4. 보호자 Google 로그인·로그아웃
5. 로그인한 보호자의 놀이 기록 자동 저장
6. Firestore 보안 규칙, Firebase Hosting 배포

**만들지 않는 것**

- 점수, 감점, 제한 시간, 순위
- 놀이 기록을 보여 주는 화면 (조회 권한만 보안 규칙에 준비한다)
- 유아 프로필, 유아 이름·나이 입력
- Cloud Functions, 유료 이미지·음성 API, 광고, 결제
- Google 이외의 로그인 방식

## 3. 기술 구성

| 영역 | 사용 기술 |
|---|---|
| 화면 | HTML + CSS + JavaScript(ES 모듈). 프레임워크·빌드 도구 없음 `[보완]` |
| 그림 | 기본 이모지, 인라인 SVG |
| 소리 | Web Audio API로 코드에서 생성. 음원 파일 없음 |
| 로그인 | Firebase Authentication, Google 제공업체만 사용 |
| 저장 | Cloud Firestore |
| 배포 | Firebase Hosting (`*.web.app`) |

### 파일 구조 `[보완]`

```text
/
├─ public/
│  ├─ index.html          화면 3개의 마크업
│  ├─ styles.css          레이아웃, 애니메이션
│  └─ js/
│     ├─ app.js           상태 관리, 화면 전환, 이벤트 처리
│     ├─ questions.js     그림 목록, 문제 생성
│     ├─ sound.js         Web Audio 효과음
│     ├─ firebase.js      로그인, Firestore 저장
│     └─ firebase-config.js  Firebase 웹 앱 설정값
├─ firestore.rules
├─ firebase.json
└─ .firebaserc
```

### 구현 조건

- `TECH-01` Firebase JS SDK는 모듈식 API를 CDN에서 불러온다. 버전은 개발 시작 시점의 안정 버전 하나로 고정한다.
- `TECH-02` `firebase.js`는 동적 `import()`로 불러온다. Firebase 로딩이 실패해도 게임은 정상 동작해야 한다.
- `TECH-03` `firebase-config.js`의 값은 공개되어도 되는 식별자다. 데이터 보호는 8장의 보안 규칙이 담당한다. 서비스 계정 키는 저장소와 `public/`에 절대 넣지 않는다.
- `TECH-04` URL 라우팅을 쓰지 않는다. 새로고침하면 홈 화면에서 다시 시작한다.

## 4. 화면 구성

### 4.1 공통

- `UI-01` 한 번에 화면 하나만 보여 준다.
- `UI-02` 선택 버튼은 최소 120×120 CSS px, 버튼 사이 간격은 최소 16px로 한다. `[보완]`
- `UI-03` 너비 320px 이상의 휴대전화, 태블릿, PC에서 가로 스크롤이 없어야 한다. 세로·가로 방향을 모두 지원한다.
- `UI-04` 모든 버튼은 `<button>` 요소로 만들고 `aria-label`을 넣는다. 정답 여부는 `aria-label`에 쓰지 않는다.
- `UI-05` 버튼에 `touch-action: manipulation`을, 게임 영역에 `user-select: none`을 적용해 더블 탭 확대와 글자 선택을 막는다.
- `UI-06` 기기에 `prefers-reduced-motion: reduce`가 설정되어 있으면 움직임 대신 테두리 색 변화로 피드백을 준다. `[보완]`

### 4.2 홈 화면 (`home`)

```text
┌──────────────────────────────┐
│                [보호자 로그인] │
│                              │
│   ┌──────────┐ ┌──────────┐  │
│   │  🐶 🐶   │ │   🐰     │  │
│   │          │ │  (수풀)   │  │
│   │ 같은 그림 │ │ 숨은 그림 │  │
│   │   찾기   │ │   찾기    │  │
│   └──────────┘ └──────────┘  │
└──────────────────────────────┘
```

- `HOME-01` 앱을 열면 홈 화면이 바로 나온다. 로그인 요구, 안내 팝업, 튜토리얼은 없다.
- `HOME-02` 게임 카드 2개를 보여 준다. 카드를 누르면 해당 게임의 첫 문제가 바로 나온다.
- `HOME-03` 오른쪽 위에 로그인 영역을 작게 둔다. 표시 내용은 7장의 로그인 상태를 따른다.

### 4.3 게임 화면 (`play`)

```text
┌──────────────────────────────┐
│ [🏠]         ● ● ○ ○         │  나가기 / 진행 표시
│                              │
│             🐶               │  정답 그림
│      똑같은 그림을 찾아요      │  보호자가 읽어 줄 문장
│                              │
│   ┌──────┐ ┌──────┐ ┌──────┐ │
│   │  🍌  │ │  🐶  │ │  🚗  │ │  선택 버튼 2~3개
│   └──────┘ └──────┘ └──────┘ │
└──────────────────────────────┘
```

- `PLAY-01` 보호자 로그인 버튼과 로그아웃 버튼을 표시하지 않는다. 투명 처리가 아니라 `hidden` 속성이나 DOM 제거로 숨겨 터치와 키보드 포커스가 닿지 않게 한다.
- `PLAY-02` 진행 표시는 점으로 한다. 점의 개수는 이번 판의 문제 수이고, 푼 문제만큼 채운다.
- `PLAY-03` 정답 그림은 선택 버튼 위에 크게 표시한다.
- `PLAY-04` 나가기 버튼(🏠)은 1초 이상 길게 눌러야 동작하고, 홈으로 이동한다. 짧게 누르면 아무 일도 없다. 중간에 나간 판은 저장하지 않는다. `[보완]`

### 4.4 축하 화면 (`result`)

```text
┌──────────────────────────────┐
│            🎉 ⭐ 🎉           │
│           참 잘했어요!         │
│                              │
│  ┌────────────┐ ┌──────────┐ │
│  │ 🔄 한 번 더 │ │ 🏠 다른   │ │
│  │            │ │ 게임 고르기│ │
│  └────────────┘ └──────────┘ │
└──────────────────────────────┘
```

- `RESULT-01` 축하 애니메이션과 완료 효과음을 한 번 재생한다.
- `RESULT-02` `한 번 더`를 누르면 같은 게임을 새 문제로 시작한다.
- `RESULT-03` `다른 게임 고르기`를 누르면 홈 화면으로 이동한다.
- `RESULT-04` 점수, 틀린 횟수, 걸린 시간, 로그인 버튼, 저장 성공·실패 메시지를 표시하지 않는다. `[보완]`

## 5. 게임 규칙

### 5.1 공통 규칙

- `GAME-01` 한 판의 문제 수(`questionCount`)는 판을 시작할 때 3, 4, 5 중 하나로 무작위로 정하고, 판이 끝날 때까지 바꾸지 않는다. `[보완]`
- `GAME-02` 선택 버튼은 첫 문제에서 2개, 이후 문제에서 3개다. `[보완]`
- `GAME-03` 선택지에는 정답이 정확히 1개 있고, 서로 같은 그림이 없다.
- `GAME-04` 한 판 안에서 같은 정답 그림을 두 번 내지 않는다.
- `GAME-05` 정답 버튼의 위치는 문제마다 무작위로 정한다.

### 5.2 같은 그림 찾기 (`same_picture`)

1. 화면 위에 정답 그림을 보여 준다.
2. 선택 버튼마다 그림 1개를 온전히 보여 준다.
3. 정답 그림과 같은 그림의 버튼을 누르면 정답이다.
4. 안내 문장: `똑같은 그림을 찾아요`

### 5.3 숨은 그림 찾기 (`hidden_picture`) `[보완]`

초안에 놀이 방법이 없어 아래와 같이 정했다.

1. 화면 위에 정답 그림을 온전히 보여 준다.
2. 선택 버튼마다 가림막(수풀·상자·구름 SVG) 뒤에 그림이 1개씩 숨어 있다. 그림 아래쪽 40~50%는 가려지고 위쪽은 보인다.
3. 정답 그림이 숨은 버튼을 누르면 정답이다. 버튼 전체가 터치 영역이다.
4. 정답이면 가림막이 아래로 내려가며 그림 전체가 보인다.
5. 안내 문장: `어디에 숨었을까요?`

### 5.4 그림 목록

두 게임이 같은 목록을 쓴다. 서로 모양과 색이 뚜렷이 다른 그림만 넣는다.

| id | 이모지 | 이름 |   | id | 이모지 | 이름 |
|---|---|---|---|---|---|---|
| `dog` | 🐶 | 강아지 |   | `strawberry` | 🍓 | 딸기 |
| `rabbit` | 🐰 | 토끼 |   | `grapes` | 🍇 | 포도 |
| `frog` | 🐸 | 개구리 |   | `car` | 🚗 | 자동차 |
| `chick` | 🐤 | 병아리 |   | `ball` | ⚽ | 공 |
| `elephant` | 🐘 | 코끼리 |   | `sunflower` | 🌻 | 해바라기 |
| `banana` | 🍌 | 바나나 |   | `fish` | 🐟 | 물고기 |

### 5.5 정답·오답 피드백

| 상황 | 화면 | 소리 | 다음 동작 |
|---|---|---|---|
| 정답 | 누른 버튼이 커지고 별이 퍼진다 (약 1.2초) | 밝게 올라가는 짧은 음 | 다음 문제, 마지막 문제면 축하 화면 |
| 오답 | 누른 버튼이 좌우로 부드럽게 흔들린다 (약 0.4초) | **없음** | 같은 문제를 유지하고 다시 고른다 |
| 한 판 완료 | 축하 화면 애니메이션 | 짧은 축하 멜로디 | 사용자가 버튼을 누를 때까지 대기 |

- `FB-01` 오답에 감점, 빨간색, X 표시, 횟수 제한을 쓰지 않는다. 틀린 횟수는 세지도 저장하지도 않는다.
- `FB-02` 피드백이 재생되는 동안 선택 버튼 입력을 무시한다. 연속 터치나 여러 손가락 터치로 문제가 두 번 넘어가면 안 된다.
- `FB-03` 브라우저 정책에 맞춰 `AudioContext`는 첫 터치(게임 카드 누르기) 안에서 만들거나 `resume()`한다.
- `FB-04` 소리 재생에 실패하거나 기기가 무음이어도 게임은 화면 피드백만으로 계속된다.

## 6. 상태 흐름

### 6.1 화면 전환

```mermaid
stateDiagram-v2
    [*] --> home
    home --> play: 게임 카드 누름
    play --> result: 마지막 문제 정답 피드백 종료
    play --> home: 나가기 1초 길게 누름
    result --> play: 한 번 더
    result --> home: 다른 게임 고르기
```

### 6.2 게임 화면 내부 상태 (`phase`)

```mermaid
stateDiagram-v2
    [*] --> answering
    answering --> wrong: 오답 누름
    wrong --> answering: 0.4초 후, 같은 문제
    answering --> correct: 정답 누름
    correct --> answering: 1.2초 후, 다음 문제
    correct --> [*]: 1.2초 후, 마지막 문제였으면 축하 화면
```

- 선택 버튼 입력은 `phase === 'answering'`일 때만 처리한다.
- 홈으로 나갈 때 진행 중인 타이머를 모두 취소한다. 취소하지 않으면 홈에 있는데 축하 화면으로 넘어가는 오류가 생긴다.

### 6.3 앱 상태 객체

브라우저 메모리에만 둔다. `localStorage`에 저장하지 않는다.

```js
const state = {
  screen: 'home',          // 'home' | 'play' | 'result'
  round: null,             // 홈에서는 null
  auth: { status: 'loading', user: null }  // 7장 참고
};

// round 예시
{
  gameType: 'same_picture',  // 'same_picture' | 'hidden_picture'
  questionCount: 4,          // 3~5
  currentIndex: 0,           // 0부터 시작
  phase: 'answering',        // 'answering' | 'wrong' | 'correct'
  saveRequested: false,      // 놀이 기록 중복 저장 방지
  questions: [
    { targetId: 'dog', choiceIds: ['banana', 'dog'] }
  ]
}
```

## 7. 로그인과 놀이 기록 저장

### 7.1 로그인 상태별 표시 (홈 화면에서만)

| `auth.status` | 뜻 | 표시 |
|---|---|---|
| `loading` | Firebase 확인 중 | 로그인 영역 비움. 게임은 바로 시작 가능 |
| `signedOut` | 비로그인 | `보호자 로그인` 버튼 |
| `signingIn` | 로그인 창이 열림 | 비활성화된 `보호자 로그인` 버튼 |
| `signedIn` | 로그인됨 | 보호자 이름과 `로그아웃` 버튼 |
| `unavailable` | Firebase 로딩 실패 | 로그인 영역 숨김. 게임은 정상 동작 |

### 7.2 로그인 요구사항

- `AUTH-01` `signInWithPopup`과 `GoogleAuthProvider`를 사용한다.
- `AUTH-02` 사용자가 로그인 창을 닫으면 메시지 없이 `signedOut`으로 돌아간다. 그 밖의 실패는 로그인 영역에 `로그인하지 못했어요. 다시 시도해 주세요.`를 표시한다.
- `AUTH-03` 상태 변경은 `onAuthStateChanged`로 감지한다. 새로고침해도 로그인은 유지된다(Firebase 기본 동작).
- `AUTH-04` 로그인이 확인되면 `users/{uid}`를 조회하고, 문서가 없을 때만 만든다. 이미 있으면 수정하지 않는다.
- `AUTH-05` Google 계정에 이름이 없으면 `displayName`에 `보호자`를 저장한다. 100자를 넘으면 앞 100자만 저장한다. `[보완]`
- `AUTH-06` `users` 문서 생성에 실패해도 로그인 상태와 게임은 유지한다. 다음에 로그인이 확인될 때 다시 시도한다.

### 7.3 저장 요구사항

저장 시점은 **마지막 문제의 정답 피드백이 끝나 축하 화면으로 넘어가는 순간**이다.

1. `round.saveRequested`가 `true`면 끝낸다.
2. `round.saveRequested`를 `true`로 바꾼다.
3. 로그인 상태가 아니면 Firestore를 호출하지 않고 끝낸다.
4. 로그인 상태면 `playLogs`에 문서 1개를 추가한다.

- `LOG-01` 축하 화면은 저장 결과를 기다리지 않고 바로 표시한다.
- `LOG-02` 저장에 실패하면 `console.error`만 남긴다. 유아 화면에 오류를 띄우지 않고, 앱에서 따로 재시도하지 않는다.
- `LOG-03` 한 판에 기록은 최대 1개다. `한 번 더`로 끝낸 판은 새 기록으로 저장한다.
- `LOG-04` 비로그인 상태에서 끝낸 판은 나중에 로그인해도 저장하지 않는다.

## 8. 데이터 스키마와 보안 규칙

### 8.1 `users/{uid}`

문서 ID는 Firebase Authentication의 `uid`다.

| 필드 | 타입 | 필수 | 조건 |
|---|---|---|---|
| `displayName` | string | O | 1~100자. 보호자의 Google 표시 이름 |
| `createdAt` | timestamp | O | `serverTimestamp()` |

### 8.2 `playLogs/{logId}`

문서 ID는 `addDoc()`이 만드는 자동 ID다.

| 필드 | 타입 | 필수 | 조건 |
|---|---|---|---|
| `userId` | string | O | 로그인한 보호자의 `uid` |
| `gameType` | string | O | `'same_picture'` 또는 `'hidden_picture'` |
| `questionCount` | number (정수) | O | 3~5 |
| `playedAt` | timestamp | O | `serverTimestamp()`. 한 판을 끝낸 시각 |

```js
await addDoc(collection(db, 'playLogs'), {
  userId: auth.currentUser.uid,
  gameType: round.gameType,
  questionCount: round.questionCount,
  playedAt: serverTimestamp()
});
```

- `DATA-01` 표에 없는 필드는 저장하지 않는다. 이메일, 프로필 사진 주소, 유아의 이름·나이, 오답 횟수가 모두 해당한다.

### 8.3 접근 권한

| 대상 | 작업 | 비로그인 | 로그인한 본인 | 다른 로그인 사용자 |
|---|---|---|---|---|
| `users/{uid}` | 조회 | X | O | X |
| `users/{uid}` | 생성 | X | O | X |
| `playLogs/{logId}` | 조회 | X | O | X |
| `playLogs/{logId}` | 생성 | X | O | X |
| 두 컬렉션 | 수정·삭제 | X | X | X |
| 그 밖의 경로 | 모든 작업 | X | X | X |

### 8.4 `firestore.rules`

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isOwner(uid) {
      return request.auth != null && request.auth.uid == uid;
    }

    match /users/{uid} {
      allow get: if isOwner(uid);
      allow create: if isOwner(uid)
        && request.resource.data.keys().hasAll(['displayName', 'createdAt'])
        && request.resource.data.keys().hasOnly(['displayName', 'createdAt'])
        && request.resource.data.displayName is string
        && request.resource.data.displayName.size() >= 1
        && request.resource.data.displayName.size() <= 100
        && request.resource.data.createdAt == request.time;
    }

    match /playLogs/{logId} {
      allow read: if isOwner(resource.data.userId);
      allow create: if isOwner(request.resource.data.userId)
        && request.resource.data.keys().hasAll(
             ['userId', 'gameType', 'questionCount', 'playedAt'])
        && request.resource.data.keys().hasOnly(
             ['userId', 'gameType', 'questionCount', 'playedAt'])
        && request.resource.data.gameType in ['same_picture', 'hidden_picture']
        && request.resource.data.questionCount is int
        && request.resource.data.questionCount >= 3
        && request.resource.data.questionCount <= 5
        && request.resource.data.playedAt == request.time;
    }
  }
}
```

- `SEC-01` 규칙에 적지 않은 작업과 경로는 자동으로 거부된다. `allow read, write: if true`나 기간 한정 테스트 규칙으로 배포하지 않는다.
- `SEC-02` `playLogs` 목록을 조회하는 코드는 반드시 `where('userId', '==', uid)`를 포함한다. 보안 규칙은 결과를 걸러 주지 않으므로, 이 조건이 없으면 조회 전체가 거부된다.
- `SEC-03` 사용자 이름은 `textContent`로 화면에 넣는다. `innerHTML`을 쓰지 않는다.

## 9. Firebase 설정과 배포

1. Firebase 프로젝트를 만들고 웹 앱을 등록한다.
2. Authentication에서 **Google** 제공업체만 켠다.
3. Firestore 데이터베이스를 **프로덕션 모드**로 만든다. 위치는 나중에 바꿀 수 없으므로 주 사용 지역과 가까운 곳을 고른다(한국: `asia-northeast3`).
4. 웹 앱 설정값을 `public/js/firebase-config.js`에 넣는다.
5. Authentication의 승인된 도메인에 배포 주소(`프로젝트ID.web.app`)가 있는지 확인한다. 로컬에서 로그인을 시험하려면 `localhost`도 있어야 한다.
6. 아래 `firebase.json`을 사용한다.

```json
{
  "firestore": { "rules": "firestore.rules" },
  "hosting": {
    "public": "public",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"]
  }
}
```

7. 로컬 확인과 배포 명령은 다음과 같다.

```bash
firebase serve --only hosting
firebase deploy --only firestore:rules,hosting
```

## 10. 예외 상황

| 상황 | 동작 |
|---|---|
| 앱을 연 뒤 인터넷이 끊김 | 게임은 계속된다. 놀이 기록은 저장되지 않을 수 있다 |
| Firebase SDK를 불러오지 못함 | 로그인 영역만 숨기고 게임은 정상 동작한다 |
| 게임 중 로그인이 만료되거나 로그아웃됨 | 게임은 계속된다. 완료 시점에 비로그인이면 저장하지 않는다 |
| 게임 중 새로고침 | 홈으로 돌아간다. 진행 중이던 판은 저장하지 않는다 |
| 게임 중 화면 회전 | 현재 문제와 진행 상태를 유지하고 배치만 바꾼다 |

## 11. 개발 순서

앞 단계의 완료 조건을 확인한 뒤 다음 단계로 간다.

| 단계 | 작업 | 완료 조건 |
|---|---|---|
| 1 | 화면 3개와 화면 전환 | 6.1의 모든 전환이 동작한다 |
| 2 | 문제 생성, `same_picture` | 5.1 규칙대로 한 판을 끝낼 수 있다 |
| 3 | `hidden_picture` | 가림막이 표시되고 한 판을 끝낼 수 있다 |
| 4 | 효과음, 애니메이션, 입력 잠금 | 5.5의 표와 `FB-01`~`FB-04`를 만족한다 |
| 5 | Google 로그인, `users` 생성 | 7.1의 상태가 모두 표시된다 |
| 6 | 보안 규칙 작성·배포 | 12.2의 테스트를 통과한다 |
| 7 | `playLogs` 저장 | 한 판에 문서 1개만 생긴다 |
| 8 | Hosting 배포, 실제 기기 확인 | 12장 전체를 통과한다 |

## 12. 완료 기준 (테스트 체크리스트)

### 12.1 게임과 화면

- [ ] 비로그인 상태로 접속해 게임 카드를 한 번 누르면 첫 문제가 나온다.
- [ ] 두 게임 모두 문제 수가 3~5개이고 선택 버튼이 2~3개다.
- [ ] 모든 문제에 정답이 정확히 1개 있고, 한 판에서 정답 그림이 반복되지 않는다.
- [ ] 오답을 누르면 소리 없이 흔들리고, 같은 문제를 다시 고를 수 있다.
- [ ] 정답 버튼을 빠르게 여러 번 눌러도 한 문제만 넘어간다.
- [ ] 게임 화면에서 터치나 Tab 키로 로그인·로그아웃 버튼에 닿을 수 없다.
- [ ] 정답 피드백 도중 나가도 홈 화면이 유지된다.
- [ ] `한 번 더`는 같은 게임을, `다른 게임 고르기`는 홈을 연다.
- [ ] 너비 320px 화면과 태블릿 가로 화면에서 버튼이 잘리지 않는다.
- [ ] iOS Safari와 Android Chrome 실제 기기에서 정답 효과음이 난다.
- [ ] Firebase SDK 주소를 차단해도 게임을 끝까지 할 수 있다.

### 12.2 로그인, 저장, 보안 규칙

보안 규칙은 Firebase 콘솔의 규칙 플레이그라운드나 Firebase Emulator Suite로 확인한다.

- [ ] 비로그인으로 한 판을 끝내면 Firestore 쓰기 요청이 없다.
- [ ] 로그인 후 한 판을 끝내면 `playLogs` 문서가 정확히 1개 생기고 필드가 8.2와 같다.
- [ ] 중간에 나간 판은 저장되지 않는다.
- [ ] 다시 로그인해도 `users` 문서의 `createdAt`이 바뀌지 않는다.
- [ ] 비로그인 상태의 조회와 생성이 거부된다.
- [ ] 다른 사용자의 `users`, `playLogs` 조회가 거부된다.
- [ ] `userId`에 다른 사람의 `uid`를 넣은 생성이 거부된다.
- [ ] `questionCount`가 2, 6, 3.5인 생성이 거부된다.
- [ ] `gameType`이 정해진 두 값이 아니거나 추가 필드가 있는 생성이 거부된다.
- [ ] 본인 문서라도 수정과 삭제가 거부된다.

## 13. 확인이 필요한 결정

답이 정해지기 전에는 "현재 기본값"대로 개발한다.

| 번호 | 질문 | 현재 기본값 | 바꿀 때 영향 |
|---|---|---|---|
| Q1 | 숨은 그림 찾기 놀이 방법이 5.3과 같아도 되는가? | 가림막 2~3개 중 정답이 숨은 곳 고르기 | 5.3, 게임 화면 |
| Q2 | 보호자가 놀이 기록을 볼 화면이 필요한가? | MVP에서 제외. 로그인해도 앱에서 기록을 볼 수 없다 | 화면 추가, 정렬 조회용 복합 색인 |
| Q3 | 문제 수를 무작위로 정해도 되는가? | 3~5 중 무작위 | `GAME-01` |
| Q4 | 게임 화면의 나가기 버튼을 길게 누르기로 해도 되는가? | 1초 길게 누르기 | `PLAY-04` |
| Q5 | 보호자의 데이터 삭제 요청을 어떻게 처리하는가? | 앱에서는 삭제 불가. 운영자가 Firebase 콘솔에서 직접 삭제 | 보안 규칙, 삭제 화면 |
| Q6 | 개인정보 처리 안내를 어디에 두는가? | 미정. 보호자 이름과 `uid`를 저장하므로 **공개 배포 전에 결정** | 홈 화면, 안내 문서 |
