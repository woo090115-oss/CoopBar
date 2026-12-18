/*
  데이터 저장 층
  - CONFIG.firebase 가 채워져 있으면 Firebase(Firestore)에 저장 → 모든 기기가 같은 예약·사진을 봄
  - 비어 있으면 '테스트 모드' → 이 기기 브라우저(localStorage)에만 저장
  저장하는 것:
    rounds/{번호}   : { override, slots[팀수], rejected[] }
    settings/main  : { bartenders[{id,nickname}], videos[{id,title,url}], notice{text,on}, shift{라운드:분}, ext{라운드:분}, made{메뉴:잔} }
    assets/{이름}   : { data(사진 dataURL) }
    qna/{id}       : { cat, q, a, name, pinned, order, at }
    reviews/{id}   : { img(사진 dataURL), text, name, pinned, order, at }
    votes/{예약id_0 또는 _1} : { bt(바텐더id), round, at, dev }  ← 팀코드 하나당 2표 (이름은 안 받음)
    photos/{id}     : { h(팀코드를 섞은 값), pub(공개 여부), at }   ← 사진첩 목록
    photoThumb/{id} : { d: 작은 사진 }   photoFull/{id} : { d: 원본 크기 사진 }  ← 필요할 때만 하나씩 받음
*/
const Backend = (() => {
  const C = CONFIG;
  const FB_VER = "10.12.2";
  const LKEY = "gatchi-bar-v2";
  const AKEY = (k) => "gatchi-bar-asset-" + k;
  const listeners = new Set();
  const data = { rounds: {}, settings: { bartenders: [], videos: [] }, assets: {}, qna: [], reviews: [], votes: [], photos: [] };
  const COLS = ["qna", "reviews", "votes", "photos"]; // photos: 사진첩 목록(작은 정보만, 사진 자체는 photoThumb·photoFull에 따로)
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  let mode = "local";
  let fb = null; // { db, fs }

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };

  function normRound(d) {
    d = d || {};
    const slots = Array.isArray(d.slots) ? d.slots.slice(0, C.teamsPerRound) : [];
    while (slots.length < C.teamsPerRound) slots.push(null);
    return {
      override: d.override || "auto",
      slots: slots.map((s) => s || null),
      rejected: Array.isArray(d.rejected) ? d.rejected : [],
    };
  }
  function normSettings(d) {
    d = d || {};
    return {
      bartenders: Array.isArray(d.bartenders) ? d.bartenders : [],
      videos: Array.isArray(d.videos) ? d.videos : [],
      votes: d.votes && typeof d.votes === "object" ? d.votes : {},
      // 당일 운영용
      notice: d.notice && typeof d.notice === "object" ? d.notice : { text: "", on: false },
      openAt: d.openAt && typeof d.openAt === "object" ? d.openAt : {}, // 라운드별 예약 오픈 시각 직접 지정 {라운드: "2026-12-22T20:00"}
      lineup: d.lineup && typeof d.lineup === "object" ? d.lineup : {}, // 타임별 바텐더 {"1타임": [바텐더id...]}
      notices: Array.isArray(d.notices) ? d.notices.filter((n) => n && n.text) : [], // 맨 위 공지 줄 여러 개 [{id, text, at}]
      shift: d.shift && typeof d.shift === "object" ? d.shift : {}, // 라운드별 지연(분): 시작·끝 모두 밀림
      ext: d.ext && typeof d.ext === "object" ? d.ext : {},       // 진행 중 라운드 끝만 늘림(분)
      made: d.made && typeof d.made === "object" ? d.made : {},   // 메뉴별 만든 잔 수
    };
  }
  const emit = () => listeners.forEach((f) => { try { f(data); } catch (e) { console.error(e); } });

  /* ---------- 테스트 모드 (기기 저장) ---------- */
  function localLoad() {
    let s = null;
    try { s = JSON.parse(ls.get(LKEY)); } catch (e) {}
    s = s || {};
    C.rounds.forEach((r) => (data.rounds[r.no] = normRound(s.rounds && s.rounds[r.no])));
    data.settings = normSettings(s.settings);
    COLS.forEach((c) => (data[c] = Array.isArray(s[c]) ? s[c] : []));
    data.assets = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("gatchi-bar-asset-")) data.assets[k.slice(17)] = localStorage.getItem(k);
      }
    } catch (e) {}
  }
  function localSave() {
    return ls.set(LKEY, JSON.stringify({ rounds: data.rounds, settings: data.settings, qna: data.qna, reviews: data.reviews, votes: data.votes, photos: data.photos }));
  }

  /* ---------- Firebase ---------- */
  async function fbInit() {
    const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
    const appMod = await import(base + "firebase-app.js");
    const fs = await import(base + "firebase-firestore.js");
    const app = appMod.initializeApp(C.firebase);
    const db = fs.getFirestore(app);
    fb = { db, fs };
    C.rounds.forEach((r) => (data.rounds[r.no] = normRound()));
    let first = 0;
    await new Promise((ready) => {
      const done = () => { if (++first === 3 + COLS.length) ready(); };
      let a = false, b = false, c = false;
      fs.onSnapshot(fs.collection(db, "rounds"), (snap) => {
        snap.forEach((d) => (data.rounds[d.id] = normRound(d.data())));
        if (!a) { a = true; done(); } else emit();
      }, (e) => { console.error(e); if (!a) { a = true; done(); } });
      fs.onSnapshot(fs.doc(db, "settings", "main"), (d) => {
        data.settings = normSettings(d.exists() ? d.data() : null);
        if (!b) { b = true; done(); } else emit();
      }, (e) => { console.error(e); if (!b) { b = true; done(); } });
      fs.onSnapshot(fs.collection(db, "assets"), (snap) => {
        data.assets = {};
        snap.forEach((d) => { if (d.data().data) data.assets[d.id] = d.data().data; });
        if (!c) { c = true; done(); } else emit();
      }, (e) => { console.error(e); if (!c) { c = true; done(); } });
      COLS.forEach((col) => {
        let f = false;
        fs.onSnapshot(fs.collection(db, col), (snap) => {
          const arr = [];
          snap.forEach((d) => arr.push(Object.assign({}, d.data(), { id: d.id })));
          data[col] = arr;
          if (!f) { f = true; done(); } else emit();
        }, (e) => { console.error(e); if (!f) { f = true; done(); } });
      });
    });
  }

  return {
    get mode() { return mode; },
    lastError: "",
    data,
    subscribe(f) { listeners.add(f); },

    async init() {
      const f = C.firebase || {};
      if (f.apiKey && f.projectId) {
        try {
          await fbInit();
          mode = "firebase";
          return mode;
        } catch (e) {
          console.error("Firebase 연결 실패 → 테스트 모드", e);
          this.lastError = String((e && (e.code || e.message)) || e);
        }
      }
      mode = "local";
      localLoad();
      // 같은 기기의 다른 탭과 맞추기 (테스트용)
      window.addEventListener("storage", (e) => {
        if (e.key === LKEY || (e.key && e.key.startsWith("gatchi-bar-asset-"))) { localLoad(); emit(); }
      });
      return mode;
    },

    /* 라운드 하나를 '한 번에' 고치기. fn(round) 가 round 를 고치고 결과를 돌려줌.
       fn 이 {ok:false} 를 돌려주면 저장하지 않음.
       Firebase 에서는 트랜잭션이라 동시에 눌러도 먼저 처리된 사람만 자리를 가져감 */
    async mutateRound(no, fn) {
      if (mode === "firebase") {
        const { db, fs } = fb;
        const ref = fs.doc(db, "rounds", String(no));
        return fs.runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          const r = normRound(snap.exists() ? snap.data() : null);
          const res = fn(r) || { ok: true };
          if (res.ok === false) return res;
          tx.set(ref, r);
          return res;
        });
      }
      localLoad();
      const r = normRound(data.rounds[no]);
      const res = fn(r) || { ok: true };
      if (res.ok === false) return res;
      data.rounds[no] = r;
      if (!localSave()) return { ok: false, msg: "저장 공간이 부족해요" };
      emit();
      return res;
    },

    async updateSettings(fn) {
      if (mode === "firebase") {
        const { db, fs } = fb;
        const ref = fs.doc(db, "settings", "main");
        return fs.runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          const s = normSettings(snap.exists() ? snap.data() : null);
          fn(s);
          tx.set(ref, s);
          return { ok: true };
        });
      }
      localLoad();
      fn(data.settings);
      if (!localSave()) return { ok: false, msg: "저장 공간이 부족해요" };
      emit();
      return { ok: true };
    },

    async setAsset(key, dataUrl) {
      if (mode === "firebase") {
        const { db, fs } = fb;
        const ref = fs.doc(db, "assets", key);
        if (dataUrl) await fs.setDoc(ref, { data: dataUrl });
        else await fs.deleteDoc(ref);
        return { ok: true };
      }
      if (dataUrl) {
        if (!ls.set(AKEY(key), dataUrl)) return { ok: false, msg: "저장 공간이 부족해요. 다른 사진을 지우고 다시 올려 주세요" };
        data.assets[key] = dataUrl;
      } else {
        ls.del(AKEY(key));
        delete data.assets[key];
      }
      emit();
      return { ok: true };
    },

    /* Q&A·리뷰 글 (col = "qna" | "reviews") */
    async addItem(col, obj) {
      const now = Date.now();
      const item = Object.assign({}, obj, { at: now, order: now, pinned: false });
      if (mode === "firebase") {
        const { db, fs } = fb;
        await fs.addDoc(fs.collection(db, col), item);
        return { ok: true };
      }
      localLoad();
      data[col].push(Object.assign(item, { id: rid() }));
      if (!localSave()) { localLoad(); return { ok: false, msg: "저장 공간이 부족해요" }; }
      emit();
      return { ok: true };
    },
    // 팀코드 표 쓰기: base_0, base_1 중 빈 칸 하나를 '한 번에' 차지 (동시에 눌러도 2표를 넘지 않음)
    async claimVote(base, obj) {
      const ids = [base + "_0", base + "_1"];
      const pick = (docs) => {
        if (docs.some((d) => d && d.dev && d.dev === obj.dev)) return { ok: false, msg: "이 기기로는 이 팀코드로 이미 투표했어요. 짝의 폰으로 투표해 주세요" };
        const i = docs.findIndex((d) => !d);
        if (i < 0) return { ok: false, msg: "이 팀코드의 투표 2표를 이미 다 썼어요" };
        return { ok: true, i, left: docs.filter((d) => !d).length - 1 };
      };
      if (mode === "firebase") {
        const { db, fs } = fb;
        const refs = ids.map((id) => fs.doc(db, "votes", id));
        return fs.runTransaction(db, async (tx) => {
          const snaps = [await tx.get(refs[0]), await tx.get(refs[1])];
          const res = pick(snaps.map((s) => (s.exists() ? s.data() : null)));
          if (res.ok) tx.set(refs[res.i], obj);
          return res;
        });
      }
      localLoad();
      const res = pick(ids.map((id) => data.votes.find((v) => v.id === id) || null));
      if (!res.ok) return res;
      data.votes.push(Object.assign({}, obj, { id: ids[res.i] }));
      if (!localSave()) { localLoad(); return { ok: false, msg: "저장 공간이 부족해요" }; }
      emit();
      return res;
    },
    // id 를 정해서 저장 (있으면 덮어씀)
    async setItem(col, id, obj) {
      if (mode === "firebase") {
        const { db, fs } = fb;
        await fs.setDoc(fs.doc(db, col, id), obj);
        return { ok: true };
      }
      localLoad();
      data[col] = data[col].filter((x) => x.id !== id);
      data[col].push(Object.assign({}, obj, { id }));
      if (!localSave()) { localLoad(); return { ok: false, msg: "저장 공간이 부족해요" }; }
      emit();
      return { ok: true };
    },
    async updateItem(col, id, patch) {
      if (mode === "firebase") {
        const { db, fs } = fb;
        await fs.updateDoc(fs.doc(db, col, id), patch);
        return { ok: true };
      }
      localLoad();
      const it = data[col].find((x) => x.id === id);
      if (it) Object.assign(it, patch);
      if (!localSave()) { localLoad(); return { ok: false, msg: "저장 공간이 부족해요" }; }
      emit();
      return { ok: true };
    },
    // 사진 파일처럼 큰 데이터: 목록으로 늘 받지 않고 필요할 때 하나씩 (col = "photoThumb" | "photoFull")
    async getBlob(col, id) {
      if (mode === "firebase") {
        const { db, fs } = fb;
        const d = await fs.getDoc(fs.doc(db, col, id));
        return d.exists() ? d.data().d || null : null;
      }
      try { return localStorage.getItem(`gatchi-bar-${col}-${id}`); } catch (e) { return null; }
    },
    async setBlob(col, id, d) {
      if (mode === "firebase") {
        const { db, fs } = fb;
        if (d) await fs.setDoc(fs.doc(db, col, id), { d });
        else await fs.deleteDoc(fs.doc(db, col, id));
        return { ok: true };
      }
      try {
        if (d) localStorage.setItem(`gatchi-bar-${col}-${id}`, d);
        else localStorage.removeItem(`gatchi-bar-${col}-${id}`);
        return { ok: true };
      } catch (e) { return { ok: false, msg: "저장 공간이 부족해요 (테스트 모드)" }; }
    },
    async deleteItem(col, id) {
      if (mode === "firebase") {
        const { db, fs } = fb;
        await fs.deleteDoc(fs.doc(db, col, id));
        return { ok: true };
      }
      localLoad();
      data[col] = data[col].filter((x) => x.id !== id);
      localSave();
      emit();
      return { ok: true };
    },

    async resetRounds() {
      for (const r of C.rounds) {
        await this.mutateRound(r.no, (x) => {
          x.slots = x.slots.map(() => null);
          x.rejected = [];
          x.override = "auto";
        });
      }
    },
  };
})();
