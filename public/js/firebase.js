// 보호자 Google 로그인. 게임 코드와 분리되어 있어, 여기서 실패해도 게임은 계속된다.
(() => {
  const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';

  const button = document.getElementById('account-button');
  const message = document.getElementById('account-message');
  const nameLabel = document.getElementById('account-name');

  const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId);
  let sdk = null;         // 로딩이 끝난 Firebase 함수 모음
  let user = null;        // 로그인한 보호자
  let busy = false;       // 로그인·로그아웃 처리 중

  function render() {
    button.textContent = user ? '보호자 로그아웃' : '보호자 로그인';
    nameLabel.textContent = user ? user.displayName || '보호자' : '';
    button.disabled = busy;
    // 로그인 여부를 확인하는 동안과 Firebase를 불러오지 못했을 때는 버튼을 감춘다.
    button.style.visibility = configured && !sdk ? 'hidden' : 'visible';
  }

  let messageTimer = null;
  function say(text) {
    message.textContent = text;
    clearTimeout(messageTimer);
    if (text) messageTimer = setTimeout(() => say(''), 5000);
  }

  async function load() {
    const [app, auth, store] = await Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-auth.js`),
      import(`${SDK}/firebase-firestore.js`)
    ]);
    const firebaseApp = app.initializeApp(firebaseConfig);
    const ready = { ...auth, ...store, auth: auth.getAuth(firebaseApp), db: store.getFirestore(firebaseApp) };

    // 로그인·로그아웃·새로고침 후 로그인 유지가 모두 이 함수로 들어온다.
    ready.onAuthStateChanged(ready.auth, current => {
      sdk = ready;
      user = current;
      render();
      if (user) saveUser(user).catch(e => console.error('users 문서 저장 실패:', e));
    });
  }

  // users/{uid} 문서가 없을 때만 만든다. 다시 로그인해도 createdAt은 처음 값을 유지한다.
  async function saveUser({ uid, displayName }) {
    const ref = sdk.doc(sdk.db, 'users', uid);
    if ((await sdk.getDoc(ref)).exists()) return;
    await sdk.setDoc(ref, {
      displayName: (displayName || '보호자').slice(0, 100),
      createdAt: sdk.serverTimestamp()
    });
  }

  // 한 판을 끝냈을 때 app.js가 부른다. 저장했으면 true, 비로그인이면 아무것도 하지 않고 false.
  window.savePlayLog = async (gameType, questionCount) => {
    if (!sdk || !user) return false;
    await sdk.addDoc(sdk.collection(sdk.db, 'playLogs'), {
      userId: user.uid,
      gameType,
      questionCount,
      playedAt: sdk.serverTimestamp()
    });
    return true;
  };

  const ERRORS = {
    'auth/popup-closed-by-user': '', // 보호자가 창을 닫은 것은 오류가 아니다
    'auth/cancelled-popup-request': '',
    'auth/popup-blocked': '로그인 창이 막혔어요. 팝업을 허용해 주세요.',
    'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
    'auth/unauthorized-domain': '승인된 도메인에 이 주소를 추가해 주세요.',
    'auth/operation-not-allowed': 'Firebase 콘솔에서 Google 로그인을 켜 주세요.'
  };

  button.addEventListener('click', async () => {
    if (busy) return;
    if (!configured) return say('firebase-config.js에 설정 값을 먼저 넣어 주세요.');
    if (!sdk) return;
    if (!user && location.protocol === 'file:') {
      return say('로그인은 localhost나 배포 주소에서만 할 수 있어요.');
    }

    busy = true;
    say('');
    render();
    try {
      if (user) await sdk.signOut(sdk.auth);
      else await sdk.signInWithPopup(sdk.auth, new sdk.GoogleAuthProvider());
    } catch (e) {
      console.error('로그인 처리 실패:', e);
      const fallback = user ? '로그아웃하지 못했어요. 다시 시도해 주세요.' : '로그인하지 못했어요. 다시 시도해 주세요.';
      say(ERRORS[e.code] ?? fallback);
    } finally {
      busy = false;
      render();
    }
  });

  render();
  if (configured) {
    load().catch(e => {
      console.error('Firebase 로딩 실패:', e); // 로그인 버튼은 감춰진 채로 게임만 동작한다
    });
  }
})();
