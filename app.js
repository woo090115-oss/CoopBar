/* 같이의 가치 in VoT — 화면 동작. 내용 수정은 config.js, 저장은 backend.js */
(async function () {
  const C = CONFIG;
  const B = Backend;
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const orTBD = (v) => (v ? esc(v) : '<span class="tbd">미정</span>');
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const pad = (n) => String(n).padStart(2, "0");
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  // 이 기기 표시 (예약 1팀 제한·내 예약 찾기용)
  let DEV = ls.get("gatchi-bar-device");
  if (!DEV) { DEV = rid(); ls.set("gatchi-bar-device", DEV); }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 3500);
  }
  // 두 번 눌러야 실행되는 버튼 (지우기·반려 등)
  const armed = new Map();
  function confirmTwice(btn, label, doIt) {
    const k = btn.dataset.armKey || (btn.dataset.armKey = rid());
    if (armed.get(k)) { armed.delete(k); doIt(); return; }
    armed.set(k, true);
    const old = btn.textContent;
    btn.textContent = label;
    btn.classList.add("armed");
    setTimeout(() => { if (armed.get(k)) { armed.delete(k); btn.textContent = old; btn.classList.remove("armed"); } }, 3000);
  }

  /* ---------- 고정 텍스트 ---------- */
  document.querySelectorAll("[data-cfg]").forEach((el) => {
    const v = C[el.dataset.cfg];
    if (v) el.textContent = v;
    else el.hidden = true;
  });
  document.title = C.name;
  $("#introEyebrow").textContent = [C.festival, C.date, C.room].filter(Boolean).join(" · ");
  $("#footInfo").textContent = [C.date, C.hours, C.room].filter(Boolean).join(" · ");

  /* ---------- 탭 ---------- */
  const TABS = ["intro", "tutorial", "recipe", "reserve", "board", "qna", "review", "photo"];
  const askCard = document.getElementById("askCard");
  if (askCard && C.askUrl) { askCard.href = C.askUrl; document.getElementById("faqClaude").hidden = false; }
  function showTab() {
    let id = (location.hash || "#intro").slice(1);
    if (id === "ask") { id = "qna"; setTimeout(() => setFaq(true), 0); } // 옛 '물어보기' 주소는 Q&A의 FAQ로
    const valid = TABS.includes(id) ? id : "intro";
    document.querySelectorAll(".page").forEach((p) => p.classList.toggle("on", p.id === valid));
    document.querySelectorAll("[data-tab]").forEach((a) => a.classList.toggle("on", a.dataset.tab === valid));
    // 폰에서 메뉴가 옆으로 넘칠 때 지금 탭이 보이게
    const nav = document.querySelector(".nav"), on = nav && nav.querySelector("a.on");
    if (nav && on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, on.offsetLeft - nav.offsetLeft - nav.clientWidth / 2 + on.offsetWidth / 2);
    requestAnimationFrame(() => window.scrollTo(0, 0));
    moveInd();
    replay(document.getElementById(valid));
    if (valid === "photo" && window.__phRender) window.__phRender();
  }

  /* ---------- 움직임: 스크롤하면 내용이 부드럽게 떠오르고, 탭을 바꾸면 다시 차르륵 ---------- */
  const CALM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; // '동작 줄이기' 켠 폰은 움직임 없음
  // 메뉴 밑줄이 지금 탭으로 미끄러지듯 이동
  const navEl = document.querySelector(".nav");
  const ind = document.createElement("i");
  ind.className = "nav-ind";
  navEl.appendChild(ind);
  function moveInd() {
    const on = navEl.querySelector("a.on");
    if (!on) { ind.style.opacity = "0"; return; }
    ind.style.opacity = "1";
    ind.style.width = on.offsetWidth + "px";
    ind.style.transform = `translateX(${on.offsetLeft}px)`;
  }
  window.addEventListener("resize", moveInd);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveInd);

  // 떠오를 덩어리들. 예약·리뷰·Q&A처럼 데이터가 들어오는 목록은 움직임에서 빼서 언제나 바로 보이게 함
  const RV_SEL = ".page .wrap > *, .page > .band, .page > .tri, .page > .videos";
  const RV_SKIP = "#bartenders, #mine, #ticketList, #rounds, #qnaList, #rvList, .reviews, .ops, .admin-bar";
  const MOTION = !CALM && !!window.requestAnimationFrame;
  if (MOTION) document.documentElement.classList.add("motion-on");
  // 화면에 들어왔는지는 스크롤할 때 직접 위치를 재서 판단 (브라우저마다 다르게 동작하는 기능에 기대지 않음)
  const waiting = new Set();
  function revealCheck() {
    if (!waiting.size) return;
    const vh = window.innerHeight || 800;
    const ready = [...waiting].filter((el) => el.getBoundingClientRect().top < vh * 0.94);
    ready.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).forEach((el, k) => {
      el.style.setProperty("--d", Math.min(k, 6) * 90 + "ms"); // 한꺼번에 보이면 위에서부터 차례로
      el.classList.add("in");
      waiting.delete(el);
    });
  }
  let rvRaf = 0;
  const revealSoon = () => { if (!rvRaf) rvRaf = requestAnimationFrame(() => { rvRaf = 0; revealCheck(); }); };
  if (MOTION) {
    window.addEventListener("scroll", revealSoon, { passive: true });
    window.addEventListener("resize", revealSoon);
    setInterval(revealCheck, 600); // 혹시 놓친 게 있어도 곧 보이게
  }
  function replay(page) {
    if (!MOTION || !page) return;
    waiting.clear();
    page.querySelectorAll(RV_SEL).forEach((el) => {
      if (el.closest(".page") !== page || el.matches(RV_SKIP)) return;
      el.classList.add("reveal");
      el.classList.remove("in");
      el.style.removeProperty("--d");
      waiting.add(el);
    });
    requestAnimationFrame(() => requestAnimationFrame(revealCheck));
  }
  window.addEventListener("hashchange", showTab);
  showTab();

  /* ---------- 시간 ---------- */
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const fmt = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const nowSec = () => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(); };
  const nowMin = () => Math.floor(nowSec() / 60);

  /* ---------- 진행 지연: 관리자가 미룬 시간만큼 라운드 시간표를 밀기 ---------- */
  const BASE = C.rounds.map((r) => ({ start: r.start, end: r.end }));
  const BASE_BREAK = { start: C.breakTime.start, end: C.breakTime.end };
  const BASE_CLOSE = C.closeTime;
  const num = (v) => Math.max(0, Number(v) || 0);
  function applyShift() {
    const S = B.data.settings, sh = S.shift || {}, ex = S.ext || {};
    C.rounds.forEach((r, i) => {
      const s = num(sh[r.no]), e = num(ex[r.no]);
      r.start = fmt(toMin(BASE[i].start) + s);
      r.end = fmt(toMin(BASE[i].end) + s + e);
    });
    const bi = BASE.findIndex((b) => b.end === BASE_BREAK.start), ai = BASE.findIndex((b) => b.start === BASE_BREAK.end);
    C.breakTime.start = bi >= 0 ? C.rounds[bi].end : BASE_BREAK.start;
    C.breakTime.end = ai >= 0 ? C.rounds[ai].start : BASE_BREAK.end;
    const L = C.rounds.length - 1;
    C.closeTime = fmt(toMin(C.rounds[L].end) + toMin(BASE_CLOSE) - toMin(BASE[L].end));
  }

  /* ---------- 사진 칸 ---------- */
  function photo(slot, label, size) {
    const src = B.data.assets[slot] || "";
    return `<figure class="ph${src ? "" : " empty"}" data-slot="${esc(slot)}">
      ${src ? `<img src="${esc(src)}" alt="">` : ""}
      <span class="ph-label">${esc(label || "")}</span>
      <label class="ph-edit"><span>${src ? "사진 바꾸기" : "사진 올리기"}</span><input type="file" accept="image/*" data-slot="${esc(slot)}" data-size="${size || 1200}"></label>
      ${src ? `<button type="button" class="ph-del" data-del="${esc(slot)}">사진 지우기</button>` : ""}
    </figure>`;
  }
  function shrink(file, max) {
    return new Promise((ok, fail) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement("canvas");
        cv.width = Math.round(img.width * s);
        cv.height = Math.round(img.height * s);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        ok(cv.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = () => fail();
      img.src = url;
    });
  }
  document.addEventListener("change", async (e) => {
    const inp = e.target;
    if (!inp.matches("input[type=file][data-slot]") || !inp.files[0]) return;
    try {
      const d = await shrink(inp.files[0], Number(inp.dataset.size) || 1200);
      const r = await B.setAsset(inp.dataset.slot, d);
      toast(r.ok ? "사진을 올렸어요" : r.msg);
    } catch (err) {
      console.error(err);
      toast("사진을 올리지 못했어요. JPG나 PNG로 다시 해 주세요");
    }
  });
  document.addEventListener("click", (e) => {
    const d = e.target.closest("[data-del]");
    if (!d) return;
    e.preventDefault();
    confirmTwice(d, "한 번 더 누르면 지워져요", async () => {
      await B.setAsset(d.dataset.del, null);
      toast("사진을 지웠어요");
    });
  });

  /* ---------- 소개: 바텐더 ---------- */
  const btSort = "pop"; // 항상 인기순 (표가 같으면 원래 번호 순서)
  const VOTE_KEY = "gatchi-bar-vote"; // 이 기기에서 마지막으로 투표한 바텐더 (하트 표시용)
  const tally = () => {
    const t = {};
    B.data.votes.forEach((v) => { if (v.bt) t[v.bt] = (t[v.bt] || 0) + 1; });
    return t;
  };
  function renderBartenders() {
    const all = B.data.settings.bartenders;
    const votes = tally();
    const myVote = ls.get(VOTE_KEY);
    const vc = (b) => Math.max(0, Number(votes[b.id]) || 0);
    let list = all.map((b, i) => ({ b, i }));
    if (!admin) list = list.slice().sort((x, y) => vc(y.b) - vc(x.b) || x.i - y.i); // 관리자는 순서 편집 때문에 원래 순서
    const rankOf = (b) => 1 + all.filter((x) => vc(x) > vc(b)).length;
    if (!list.length) {
      $("#bartenders").innerHTML = [1, 2, 3, 4]
        .map((i) => `<div class="bt"><figure class="ph empty"><span class="ph-label">바텐더 ${i}</span></figure><p class="bt-nick muted">준비 중</p></div>`)
        .join("");
      return;
    }
    $("#bartenders").innerHTML = list
      .map(
        ({ b, i }) => `<div class="bt" data-bt="${esc(b.id)}">
          ${photo("bt_" + b.id, "바텐더 사진", 800)}
          <div class="bt-row"><p class="bt-label">BARTENDER ${pad(i + 1)}${vc(b) > 0 ? ` · <b class="bt-rank">${rankOf(b)}위</b>` : ""}</p>
            <button type="button" class="bt-vote${myVote === b.id ? " on" : ""}" data-vote="${esc(b.id)}" aria-label="투표">${myVote === b.id ? "♥" : "♡"} <span>${vc(b)}</span></button></div>
          ${admin
            ? `<input class="bt-input" type="text" maxlength="20" placeholder="닉네임 입력" value="${esc(b.nickname)}" data-nick="${esc(b.id)}">
               <div class="bt-tools">
                 <button type="button" class="link" data-move="${esc(b.id)}" data-dir="-1" ${i === 0 ? "disabled" : ""}>← 앞으로</button>
                 <button type="button" class="link" data-move="${esc(b.id)}" data-dir="1" ${i === list.length - 1 ? "disabled" : ""}>뒤로 →</button>
                 <button type="button" class="link danger" data-rmbt="${esc(b.id)}">삭제</button>
               </div>
               <div class="bt-vtools">표 <b>${vc(b)}</b>
                 <button type="button" data-vdel="${esc(b.id)}" ${vc(b) ? "" : "disabled"} aria-label="표 하나 빼기">−1</button>
                 <button type="button" data-vadd="${esc(b.id)}" aria-label="표 하나 더하기">+1</button>
               </div>`
            : `<p class="bt-nick">${b.nickname ? esc(b.nickname) : '<span class="muted">닉네임 준비 중</span>'}</p>`}
        </div>`
      )
      .join("");
  }
  $("#btnAddBt").addEventListener("click", async () => {
    await B.updateSettings((s) => s.bartenders.push({ id: rid(), nickname: "" }));
    toast("바텐더 칸을 추가했어요. 사진과 닉네임을 넣어 주세요");
  });
  $("#bartenders").addEventListener("change", async (e) => {
    const id = e.target.dataset.nick;
    if (!id) return;
    const v = e.target.value.trim();
    await B.updateSettings((s) => { const b = s.bartenders.find((x) => x.id === id); if (b) b.nickname = v; });
    toast("닉네임을 저장했어요");
  });
  $("#bartenders").addEventListener("keydown", (e) => { if (e.target.dataset.nick && e.key === "Enter") e.target.blur(); });
  $("#bartenders").addEventListener("click", async (e) => {
    const mv = e.target.closest("[data-move]");
    if (mv) {
      const id = mv.dataset.move, dir = Number(mv.dataset.dir);
      await B.updateSettings((s) => {
        const i = s.bartenders.findIndex((x) => x.id === id), j = i + dir;
        if (i < 0 || j < 0 || j >= s.bartenders.length) return;
        [s.bartenders[i], s.bartenders[j]] = [s.bartenders[j], s.bartenders[i]];
      });
      return;
    }
    const vb = e.target.closest("[data-vote]");
    if (vb) {
      openVote(vb.dataset.vote);
      return;
    }
    const rm = e.target.closest("[data-rmbt]");
    if (rm) {
      confirmTwice(rm, "한 번 더 누르면 삭제", async () => {
        const id = rm.dataset.rmbt;
        await B.updateSettings((s) => (s.bartenders = s.bartenders.filter((x) => x.id !== id)));
        await B.setAsset("bt_" + id, null);
        toast("바텐더를 삭제했어요");
      });
    }
  });

  // 관리자: 표 직접 더하기/빼기 (테스트용)
  $("#bartenders").addEventListener("click", async (e) => {
    const add = e.target.closest("[data-vadd]"), del = e.target.closest("[data-vdel]");
    if (!add && !del) return;
    try {
      if (add) {
        await B.setItem("votes", "admin_" + rid(), { bt: add.dataset.vadd, round: 0, at: Date.now(), dev: "admin", admin: true });
        toast("표를 하나 더했어요");
      } else {
        const id = del.dataset.vdel;
        const mine = B.data.votes.filter((v) => v.bt === id);
        if (!mine.length) return;
        // 관리자가 더한 표부터, 그다음 가장 최근 표부터 뺌
        mine.sort((a, b) => (b.admin ? 1 : 0) - (a.admin ? 1 : 0) || (b.at || 0) - (a.at || 0));
        await B.deleteItem("votes", mine[0].id);
        toast(mine[0].admin ? "관리자가 더한 표를 하나 뺐어요" : "가장 최근 표를 하나 뺐어요");
      }
    } catch (err) { console.error(err); toast("저장하지 못했어요. 다시 해 주세요"); }
  });
  $("#btVoteReset").addEventListener("click", (e) => {
    confirmTwice(e.currentTarget, "한 번 더 누르면 초기화", async () => {
      try {
        for (const v of B.data.votes.slice()) await B.deleteItem("votes", v.id);
        toast("투표를 초기화했어요");
      } catch (err) { console.error(err); toast("초기화하지 못했어요. 다시 해 주세요"); }
    });
  });

  /* ---------- 인기투표: 팀코드 + 이름 = 1인 1표 ---------- */
  let voteBt = null;
  function findTeam(code) {
    for (const cr of C.rounds) for (const s of round(cr.no).slots) if (s && s.code === code) return { cr, s };
    return null;
  }
  function openVote(btId) {
    const bt = B.data.settings.bartenders.find((x) => x.id === btId);
    if (!bt) return;
    voteBt = btId;
    $("#voteTitle").textContent = `${bt.nickname || "이 바텐더"}에게 투표`;
    $("#voteErr").hidden = true;
    $("#vCode").value = ls.get("gatchi-bar-mycode") || "";
    $("#voteSubmit").disabled = false;
    $("#vote").hidden = false;
    $("#vCode").focus();
  }
  $("#voteCancel").addEventListener("click", () => ($("#vote").hidden = true));
  $("#voteForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = (m) => { $("#voteErr").textContent = m; $("#voteErr").hidden = false; };
    const code = $("#vCode").value.trim();
    if (!/^\d{4}$/.test(code)) return err("팀코드는 숫자 4자리예요");
    const t = findTeam(code);
    if (!t) return err("이 팀코드로 된 예약이 없어요. 다시 확인해 주세요");
    if (t.s.status === "노쇼") return err("부스에 참여한 팀만 투표할 수 있어요");
    $("#voteSubmit").disabled = true;
    try {
      const r = await B.claimVote(t.s.id, { bt: voteBt, round: t.cr.no, at: Date.now(), dev: DEV });
      if (!r.ok) { $("#voteSubmit").disabled = false; return err(r.msg); }
      ls.set(VOTE_KEY, voteBt);
      ls.set("gatchi-bar-mycode", code);
      $("#vote").hidden = true;
      toast(r.left > 0 ? "투표했어요! 이 팀코드로 1표 더 할 수 있어요 (짝의 폰으로)" : "투표했어요! 이 팀코드의 2표를 다 썼어요");
      renderBartenders();
    } catch (ex) { console.error(ex); $("#voteSubmit").disabled = false; err("투표하지 못했어요. 다시 눌러 주세요"); }
  });

  /* ---------- 소개: 나머지 ---------- */
  $("#steps").innerHTML = C.steps
    .map((s, i) => `<div class="step"><div class="n">${i + 1}</div><h3>${esc(s.title)}</h3><p>${esc(s.desc)}</p><span class="min">${s.min}분</span></div>`)
    .join("");
  $("#info").innerHTML = `
    <dt>날짜</dt><dd>${orTBD(C.date)}</dd>
    <dt>시간</dt><dd>${esc(C.hours)} <small>(쉬는시간 ${C.breakTime.start}–${C.breakTime.end})</small></dd>
    <dt>장소</dt><dd>${orTBD(C.room)}</dd>
    <dt>인원</dt><dd>2인 1팀 · 라운드당 ${C.teamsPerRound}팀 · 총 ${C.rounds.length}라운드</dd>
    <dt>예약</dt><dd>각 라운드 시작 ${C.ticketOpenBefore}분 전에 예약이 열리고, 먼저 예약한 순서대로 확정</dd>
    <dt>참가비</dt><dd>무료</dd>`;
  function renderMood() {
    $("#moodTri").innerHTML = ["mood1", "mood2", "mood3"].map((k, i) => photo(k, `분위기 사진 ${i + 1}`, 1200)).join("");
  }
  function renderFoot() {
    const bts = B.data.settings.bartenders.slice(0, 3);
    const tiles = [0, 1, 2]
      .map((i) => {
        const src = bts[i] && B.data.assets["bt_" + bts[i].id];
        return `<span class="tile">${src ? `<img src="${esc(src)}" alt="">` : ""}</span>`;
      })
      .join("");
    $("#footLogo").innerHTML = `<span class="w">${esc(C.nameMain)}</span>${tiles}<span class="w">${esc((C.nameSub || "").replace(/^in\s*/, ""))}</span>`;
  }

  /* ---------- 튜토리얼 ---------- */
  function ytId(u) {
    try {
      const x = new URL(u);
      if (x.hostname.includes("youtu.be")) return x.pathname.slice(1).split("/")[0] || null;
      if (x.searchParams.get("v")) return x.searchParams.get("v");
      const m = x.pathname.match(/\/(embed|shorts|live)\/([\w-]{6,})/);
      if (m) return m[2];
    } catch (e) {}
    return null;
  }
  function renderVideos() {
    const v = B.data.settings.videos;
    if (!v.length) {
      $("#videos").classList.remove("single");
      $("#videos").innerHTML = `<div class="video-empty"><b>영상 준비 중</b><span>진행 방법 영상을 찍어서 곧 올릴게요</span></div>`;
      return;
    }
    $("#videos").classList.toggle("single", v.length === 1);
    $("#videos").innerHTML = v
      .map((x) => {
        const id = ytId(x.url);
        return `<article class="video">
          <div class="video-frame">${id
            ? `<iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}" title="${esc(x.title || "튜토리얼 영상")}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`
            : `<span class="muted">링크를 읽지 못했어요</span>`}</div>
          <div class="video-meta"><b>${esc(x.title || "튜토리얼 영상")}</b>
            <a href="${esc(x.url)}" target="_blank" rel="noopener">유튜브에서 보기 ↗</a>
            <button type="button" class="link danger admin-only-inline" data-rmv="${esc(x.id)}">삭제</button></div>
        </article>`;
      })
      .join("");
  }
  $("#videoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = $("#vUrl").value.trim(), title = $("#vTitle").value.trim();
    if (!ytId(url)) { toast("유튜브 영상 링크를 넣어 주세요 (youtu.be/… 또는 youtube.com/watch?v=…)"); return; }
    await B.updateSettings((s) => s.videos.push({ id: rid(), title, url }));
    $("#vUrl").value = ""; $("#vTitle").value = "";
    toast("영상을 추가했어요");
  });
  $("#videos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rmv]");
    if (!b) return;
    confirmTwice(b, "한 번 더 누르면 삭제", async () => {
      await B.updateSettings((s) => (s.videos = s.videos.filter((x) => x.id !== b.dataset.rmv)));
      toast("영상을 삭제했어요");
    });
  });

  // 모식도 아이콘 (단계 순서대로)
  const ICONS = [
    '<path d="M14 6h20v36H14z"/><path d="M14 42h22"/><circle cx="29" cy="25" r="1.6" fill="currentColor"/><path d="M6 42h8"/>',
    '<circle cx="24" cy="24" r="16"/><path d="M19 19a5 5 0 1 1 7 4.6c-1.4.7-2 1.6-2 3.4"/><circle cx="24" cy="32" r="1.4" fill="currentColor"/>',
    '<path d="M13 14h22l-3 28H16z"/><path d="M15 22h18"/><path d="M30 6l-4 16"/>',
    '<path d="M8 10h12l-1.5 14a4.5 4.5 0 0 1-9 0z"/><path d="M14 28v12M10 40h8"/><path d="M28 10h12l-1.5 14a4.5 4.5 0 0 1-9 0z"/><path d="M34 28v12M30 40h8"/>',
    '<path d="M24 7l5 10.5 11.5 1.5-8.5 8 2 11.5L24 33l-10 5.5 2-11.5-8.5-8L19 17.5z"/>',
  ];
  const total = C.steps.reduce((a, s) => a + s.min, 0);
  $("#flow").innerHTML = `
    <div class="flow-row">${C.steps
      .map(
        (s, i) => `<div class="flow-node">
          <svg viewBox="0 0 48 48" class="flow-ic" aria-hidden="true">${ICONS[i] || ICONS[0]}</svg>
          <span class="flow-zone">${esc(s.zone || "")}</span>
          <b>${i + 1}. ${esc(s.title)}</b>
          <span class="flow-min">${s.min}분</span>
        </div>${i < C.steps.length - 1 ? '<span class="flow-arrow" aria-hidden="true"></span>' : ""}`
      )
      .join("")}</div>
    <div class="flow-bar" aria-label="단계별 시간 비율">${C.steps
      .map((s, i) => `<span style="width:${(s.min / total) * 100}%" class="seg s${i % 2}"><i>${s.min}분</i></span>`)
      .join("")}</div>
    <p class="muted small">막대 길이 = 단계별 시간 (합계 ${total}분)</p>`;
  $("#detail").innerHTML = C.steps
    .map(
      (s, i) => `<article class="dt">
        <div class="dt-n">${pad(i + 1)}</div>
        <div class="dt-body">
          <h3>${esc(s.title)} <span class="blue">${s.min}분</span></h3>
          <p class="dt-zone">${esc(s.zone || "")}</p>
          <ul>${(s.detail || [s.desc]).map((d) => `<li>${esc(d)}</li>`).join("")}</ul>
          ${s.quote ? `<blockquote>“${esc(s.quote)}”</blockquote>` : ""}
        </div>
      </article>`
    )
    .join("");
  $("#howto").innerHTML = [
    `예약은 <b>${esc(C.date)}</b> 당일, 라운드마다 <b>시작 ${C.ticketOpenBefore}분 전</b>에 열려요.`,
    "예약 탭에서 원하는 라운드의 '예약하기'를 누르고 내 이름과 짝 이름을 적어요.",
    `먼저 예약한 순서대로 라운드당 <b>${C.teamsPerRound}팀</b>까지 확정돼요. 자리가 차면 마감이에요.`,
    "한 폰에서는 한 팀만 예약할 수 있어요. 이름을 장난으로 적으면 관리자가 반려할 수 있어요.",
  ]
    .map((t) => `<li>${t}</li>`)
    .join("");

  /* ---------- 레시피 ---------- */
  function renderRecipes() {
    $("#recipes").innerHTML = C.recipes
      .map(
        (r) => `<article class="card">
          ${photo(r.image, r.name + " 사진", 1000)}
          <h3>${esc(r.name)}</h3>
          <span class="temp">${esc(r.temp)}</span>
          <table>${r.items.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
          <ol>${r.how.map((h) => `<li>${esc(h)}</li>`).join("")}</ol>
          ${r.memo ? `<p class="memo">${esc(r.memo)}</p>` : ""}
        </article>`
      )
      .join("");
  }
  $("#syrups").innerHTML = C.syrups.map((x) => `<span class="chip">${esc(x)}</span>`).join("");
  $("#toppings").innerHTML = C.toppings.map((x) => `<span class="chip">${esc(x)}</span>`).join("");
  $("#cautions").innerHTML = C.cautions.map((x) => `<li>${esc(x)}</li>`).join("");

  /* ---------- 예약 상태 계산 ---------- */
  const round = (no) => B.data.rounds[no] || { override: "auto", slots: Array(C.teamsPerRound).fill(null), rejected: [] };
  const seatsLeft = (r) => r.slots.filter((s) => !s).length;
  /* 예약 여는 시각: 관리자가 정한 시각(settings.openAt)이 있으면 그것, 없으면 행사 당일 라운드 시작 n분 전 */
  const dayMs = (dateStr, min) => { const [y, mo, d] = dateStr.split("-").map(Number); return new Date(y, mo - 1, d, Math.floor(min / 60), min % 60).getTime(); };
  function parseLocal(v) { // "2026-12-22T20:00"
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || "");
    return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime() : null;
  }
  const customOpen = (no) => parseLocal((B.data.settings.openAt || {})[no]);
  const autoOpenMs = (cr) => dayMs(C.eventDate, toMin(cr.start) - C.ticketOpenBefore);
  const openMsOf = (cr) => customOpen(cr.no) || autoOpenMs(cr);
  const WD = ["일", "월", "화", "수", "목", "금", "토"];
  function whenText(ms, withDay) {
    const d = new Date(ms), hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const sameDay = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` === today();
    return withDay || !sameDay ? `${d.getMonth() + 1}월 ${d.getDate()}일(${WD[d.getDay()]}) ${hm}` : hm;
  }
  function ticketState(cfgRound, r) {
    const start = toMin(cfgRound.start);
    const openMs = openMsOf(cfgRound), closeMs = dayMs(C.eventDate, start + C.ticketCloseAfter), endMs = dayMs(C.eventDate, toMin(cfgRound.end));
    const now = Date.now();
    let st;
    if (r.override === "open") st = "open";
    else if (r.override === "closed") st = now >= endMs ? "ended" : "closed";
    else if (now < openMs) st = new Date(openMs).toDateString() === new Date(now).toDateString() ? "before" : "notday";
    else if (now < closeMs) st = "open";
    else st = now >= endMs ? "ended" : "closed";
    if (st === "open" && seatsLeft(r) === 0) st = "full";
    return { st, openMs, closeMs };
  }
  const myActive = () => {
    const out = [];
    C.rounds.forEach((cr) => round(cr.no).slots.forEach((s, i) => { if (s && s.by === DEV) out.push({ cr, s, i }); }));
    return out;
  };
  const myRejected = () => {
    const out = [];
    C.rounds.forEach((cr) => round(cr.no).rejected.forEach((s) => { if (s.by === DEV) out.push({ cr, s }); }));
    return out.sort((a, b) => (b.s.rejectedAt || 0) - (a.s.rejectedAt || 0));
  };
  const namesText = (s) => (s.names || []).filter(Boolean).join(" · ");
  function mask(n) {
    n = String(n || "").trim();
    if (n.length <= 1) return n;
    if (n.length === 2) return n[0] + "*";
    return n[0] + "*".repeat(n.length - 2) + n[n.length - 1];
  }
  const STATUS = ["확정", "도착", "완료", "노쇼"];

  /* ---------- 예약 탭 ---------- */
  // 예약 여는 시각 안내 (관리자가 시각을 바꾸면 문구도 따라 바뀜)
  function openRuleText() {
    const custom = C.rounds.filter((cr) => customOpen(cr.no));
    const close = C.ticketCloseAfter ? `시작 ${C.ticketCloseAfter}분 뒤에` : "라운드가 시작하면";
    if (!custom.length) return {
      lead: `${esc(C.date)} 당일, 라운드마다 시작 ${C.ticketOpenBefore}분 전에 예약이 열려요.`,
      step: `<b>${esc(C.date)} 당일</b>에만 예약할 수 있어요. 라운드마다 <b>시작 ${C.ticketOpenBefore}분 전</b>에 예약 버튼이 열리고, ${close} 닫혀요.`,
      plain: `${C.date} 당일, 라운드마다 시작 ${C.ticketOpenBefore}분 전에 예약이 열려요.`,
    };
    const same = new Set(C.rounds.map((cr) => openMsOf(cr))).size === 1;
    const all = whenText(openMsOf(C.rounds[0]), true);
    const list = C.rounds.map((cr) => `${cr.no}라운드 ${whenText(openMsOf(cr), true)}`).join(" / ");
    return {
      lead: same ? `모든 라운드 예약이 ${all}에 열려요.` : "라운드마다 예약 여는 시각이 달라요. 아래 각 라운드에 적힌 시각을 확인해 주세요.",
      step: same ? `모든 라운드 예약이 <b>${all}</b>에 열리고, 각 라운드 예약은 ${close} 닫혀요.` : `라운드마다 <b>예약 여는 시각이 달라요</b>. 아래 라운드 목록에 시각이 적혀 있어요. 각 라운드 예약은 ${close} 닫혀요.`,
      plain: `예약 여는 시각: ${same ? `모든 라운드 ${all}` : list}.`,
    };
  }
  // 예약 탭 라운드 카드에 보이는 '이 라운드 바텐더'
  function lineupIds(no) {
    const ids = (B.data.settings.lineup || {})[no] || [];
    const have = new Set(B.data.settings.bartenders.map((b) => b.id));
    return ids.filter((id) => have.has(id));
  }
  function lineupHtml(no) {
    const ids = lineupIds(no);
    if (!ids.length) return "";
    const bts = ids.map((id) => B.data.settings.bartenders.find((b) => b.id === id));
    return `<span class="tk-bt"><span class="tk-bt-ph">${bts.map((b) => { const img = B.data.assets["bt_" + b.id]; return `<i>${img ? `<img src="${esc(img)}" alt="">` : ""}</i>`; }).join("")}</span><span>바텐더 ${bts.map((b) => esc(b.nickname || "바텐더")).join(" · ")}</span></span>`;
  }
  function renderReserveText() {
    const t = openRuleText();
    $("#reserveLead").innerHTML = `${t.lead} 먼저 누른 순서대로 라운드당 ${C.teamsPerRound}팀까지 확정돼요.`;
    const first = $("#guideSteps").querySelector("li");
    if (first) first.innerHTML = t.step;
  }
  $("#guideSteps").innerHTML = [
    "",
    `원하는 라운드의 <b>예약하기</b>를 누르고 <b>내 이름, 짝 이름, 팀코드(숫자 4자리)</b>를 적어요. 팀코드는 직접 정하고, 다른 팀이 쓰는 숫자는 쓸 수 없어요. 팀코드는 <b>오늘의 바텐더 투표</b>와 <b>사진첩</b>(우리 팀 사진 보기·저장)에서 쓰니 두 사람 모두 기억해 두세요.`,
    `<b>먼저 누른 순서대로</b> 라운드당 ${C.teamsPerRound}팀까지 확정돼요. 2인 1팀이고, 한 폰으로는 한 팀만 예약할 수 있어요.`,
    `예약이 되면 이 탭 위쪽 <b>내 예약</b> 카드에 라운드, 팀 번호, 팀코드가 나와요. 못 가게 되면 라운드 시작 전까지 <b>예약 취소하기</b>를 눌러 주세요.`,
    `라운드 시작 시간에 맞춰 <b>${esc(C.room)}</b>으로 와 주세요. 참가비는 없어요.`,
  ].map((x) => `<li>${x}</li>`).join("");
  function setGuide(open) {
    $("#guideBody").hidden = !open;
    $("#guideToggle").setAttribute("aria-expanded", String(open));
    $("#guide").classList.toggle("open", open);
    $("#guideToggle").querySelector("b").textContent = open ? "예약 방법 접기" : "예약 방법 보기";
    if (!open) { $("#guideRead").checked = false; $("#guideClose").disabled = true; }
  }
  $("#guideToggle").addEventListener("click", () => {
    if ($("#guideBody").hidden) return setGuide(true);
    if (!$("#guideRead").checked) {
      toast("아래 '다 읽었어요'에 체크해야 접을 수 있어요");
      $("#guideRead").closest("label").classList.add("shake");
      setTimeout(() => $("#guideRead").closest("label").classList.remove("shake"), 600);
      $("#guideRead").scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    setGuide(false);
  });
  const GUIDE_KEY = "gatchi-bar-guide-read";
  const guideDone = () => ls.get(GUIDE_KEY) === "1";
  $("#guideRead").addEventListener("change", () => {
    $("#guideClose").disabled = !$("#guideRead").checked;
    if ($("#guideRead").checked) { ls.set(GUIDE_KEY, "1"); renderTickets(); }
  });
  $("#guideClose").addEventListener("click", () => {
    setGuide(false);
    $("#guide").scrollIntoView({ block: "start", behavior: "smooth" });
  });
  function countdown(sec) {
    if (sec <= 0) return "";
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}시간 ${m}분 남음` : `${pad(m)}:${pad(s)} 남음`;
  }
  // 내 예약 취소: 라운드 시작 전, 상태가 '확정'일 때만
  const canCancel = (a) => (a.s.status || "확정") === "확정" && (today() !== C.eventDate || nowMin() < toMin(a.cr.start));
  $("#mine").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mycancel]");
    if (!b) return;
    confirmTwice(b, "한 번 더 누르면 취소돼요", async () => {
      const no = Number(b.dataset.mycancel), sid = b.dataset.sid;
      try {
        const res = await B.mutateRound(no, (r) => {
          const i = r.slots.findIndex((s) => s && s.id === sid && s.by === DEV);
          if (i < 0) return { ok: false, msg: "예약을 찾지 못했어요" };
          r.slots[i] = null;
          return { ok: true };
        });
        toast(res.ok ? "예약을 취소했어요" : res.msg);
      } catch (err) { console.error(err); toast("취소하지 못했어요. 다시 눌러 주세요"); }
    });
  });
  function renderMine() {
    const act = myActive(), rej = myRejected();
    let html = "";
    if (act.length) {
      const a = act[0];
      html += `<div class="mine-card ok">
        <span class="tag">내 예약 · ${esc(a.s.status || "확정")}</span>
        <b>${a.cr.no}라운드 ${a.i + 1}번 팀</b>
        <span>${esc(namesText(a.s))}</span>
        ${a.s.code ? `<span>팀코드 <b class="code-inline">${esc(a.s.code)}</b> <small class="muted">· 투표·사진첩에서 써요</small></span>` : ""}
        <span class="muted">${a.cr.start} 시작 · ${esc(C.room)}</span>
        ${canCancel(a) ? `<button type="button" class="mine-cancel" data-mycancel="${a.cr.no}" data-sid="${esc(a.s.id)}">예약 취소하기</button>` : ""}
      </div>`;
    }
    if (rej.length && (!act.length || (rej[0].s.rejectedAt || 0) > (act[0].s.at || 0))) {
      const r = rej[0];
      html += r.s.noshow
        ? `<div class="mine-card no">
        <span class="tag">노쇼 처리</span>
        <b>${r.cr.no}라운드에 도착 확인이 안 됐어요</b>
        <span class="muted">시작 시간이 지나 자리를 현장에서 기다리던 팀에게 넘겼어요. ${act.length ? "" : "남은 라운드는 다시 예약할 수 있어요."}</span>
      </div>`
        : `<div class="mine-card no">
        <span class="tag">반려됨</span>
        <b>${r.cr.no}라운드 예약이 반려됐어요</b>
        <span class="muted">이름이 바르지 않으면 반려될 수 있어요. ${act.length ? "" : "다시 예약할 수 있어요."}</span>
      </div>`;
    }
    $("#mine").innerHTML = html;
  }
  function renderTickets() {
    const hasMine = myActive().length > 0;
    $("#guideNeed").hidden = guideDone() || hasMine;
    $("#ticketList").innerHTML = C.rounds
      .map((cr) => {
        const r = round(cr.no);
        const { st, openMs } = ticketState(cr, r);
        const left = seatsLeft(r);
        let label = "", btn = "";
        switch (st) {
          case "notday": label = `${whenText(openMs, true)} 오픈`; break;
          case "before": label = `${whenText(openMs)} 오픈 · <b class="blue">${countdown(Math.ceil((openMs - Date.now()) / 1000))}</b>`; break;
          case "open": label = `<b class="blue">예약 중</b> · ${left}자리 남음`; break;
          case "full": label = '<b class="red">마감</b>'; break;
          case "closed": label = "예약 닫힘"; break;
          default: label = "끝난 라운드";
        }
        const can = st === "open" && !hasMine;
        btn = `<button class="btn-blue" data-book="${cr.no}" ${can ? "" : "disabled"}>${
          st === "open" && hasMine ? "이미 예약했어요" : st === "full" ? "마감" : "예약하기"}</button>`;
        const taken = r.slots.filter(Boolean).length;
        const dots = r.slots.map((s) => `<i class="${s ? "on" : ""}"></i>`).join("") + `<em>${taken}/${r.slots.length}팀</em>`;
        return `<div class="tk ${st}">
          <div class="tk-l"><b>${cr.no}라운드</b><span class="muted">${cr.start}–${cr.end}</span>${lineupHtml(cr.no)}</div>
          <div class="tk-m"><span class="tk-st">${label}</span><span class="seats" title="예약된 팀 수">${dots}</span></div>
          <div class="tk-r">${btn}</div>
        </div>${cr.end === C.breakTime.start ? `<div class="break-row">${C.breakTime.start}–${C.breakTime.end} ${esc(C.breakTime.label)}</div>` : ""}`;
      })
      .join("");
  }
  let bookingNo = null;
  $("#ticketList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-book]");
    if (!b || b.disabled) return;
    if (!guideDone()) {
      setGuide(true);
      toast("예약 방법을 먼저 읽고 '다 읽었어요'에 체크해 주세요");
      $("#guide").scrollIntoView({ block: "start", behavior: "smooth" });
      return;
    }
    bookingNo = Number(b.dataset.book);
    const cr = C.rounds.find((x) => x.no === bookingNo);
    $("#ticketTitle").textContent = `${cr.no}라운드 예약`;
    $("#ticketSub").textContent = `${cr.start}–${cr.end} · ${C.room} · 실명으로 적어 주세요`;
    $("#ticketFields").hidden = false;
    $("#ticketResult").hidden = true;
    $("#ticketErr").hidden = true;
    $("#ticketSubmit").hidden = false;
    $("#ticketSubmit").disabled = false;
    $("#ticketCancel").textContent = "취소";
    $("#tName1").value = ls.get("gatchi-bar-myname") || "";
    $("#tName2").value = "";
    $("#tCode").value = "";
    $("#ticket").hidden = false;
    ($("#tName1").value ? $("#tName2") : $("#tName1")).focus();
  });
  $("#ticketCancel").addEventListener("click", () => ($("#ticket").hidden = true));
  const NAME_OK = /^[가-힣a-zA-Z ]{2,10}$/;
  $("#ticketForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = (m) => { $("#ticketErr").textContent = m; $("#ticketErr").hidden = false; };
    const a = $("#tName1").value.trim().replace(/\s+/g, " "), b = $("#tName2").value.trim().replace(/\s+/g, " ");
    if (!NAME_OK.test(a) || !NAME_OK.test(b)) return err("이름은 한글이나 영어로 2~10글자로 적어 주세요");
    if (a === b) return err("두 사람 이름이 같아요");
    const code = $("#tCode").value.trim();
    if (!/^\d{4}$/.test(code)) return err("팀코드는 숫자 4자리로 정해 주세요");
    if (findTeam(code)) return err("이미 다른 팀이 쓰는 팀코드예요. 다른 숫자로 정해 주세요");
    if (myActive().length) return err("이 폰으로는 이미 예약했어요");
    const cr = C.rounds.find((x) => x.no === bookingNo);
    $("#ticketSubmit").disabled = true;
    $("#ticketSubmit").textContent = "예약 중…";
    let res;
    try {
      res = await B.mutateRound(cr.no, (r) => {
        const { st } = ticketState(cr, r);
        if (st === "full") return { ok: false, msg: "아쉽게도 방금 마감됐어요" };
        if (st !== "open") return { ok: false, msg: "지금은 예약 시간이 아니에요" };
        if (r.slots.some((s) => s && s.by === DEV)) return { ok: false, msg: "이 폰으로는 이미 예약했어요" };
        if (r.slots.some((s) => s && s.code === code)) return { ok: false, msg: "이미 다른 팀이 쓰는 팀코드예요. 다른 숫자로 정해 주세요" };
        const idx = r.slots.findIndex((s) => !s);
        if (idx < 0) return { ok: false, msg: "아쉽게도 방금 마감됐어요" };
        r.slots[idx] = { id: rid(), names: [a, b], code, status: "확정", at: Date.now(), by: DEV };
        return { ok: true, idx };
      });
    } catch (x) {
      console.error(x);
      res = { ok: false, msg: "연결이 불안정해요. 다시 눌러 주세요" };
    }
    $("#ticketSubmit").textContent = "예약하기";
    if (!res.ok) { $("#ticketSubmit").disabled = false; return err(res.msg); }
    ls.set("gatchi-bar-myname", a);
    ls.set("gatchi-bar-mycode", code);
    $("#ticketFields").hidden = true;
    $("#ticketErr").hidden = true;
    $("#ticketSubmit").hidden = true;
    $("#ticketCancel").textContent = "닫기";
    $("#ticketResult").hidden = false;
    $("#ticketResult").innerHTML = `<b>예약 확정!</b><span>${cr.no}라운드 ${res.idx + 1}번 팀</span><span>${esc(a)} · ${esc(b)}</span><span class="code-big">팀코드 <b>${esc(code)}</b></span><span class="muted">${cr.start}에 시작해요 · ${esc(C.room)} · 팀코드는 오늘의 바텐더 투표와 사진첩에서 써요</span>`;
  });

  /* ---------- 접수 현황 ---------- */
  let admin = false;
  function nowInfo() {
    const m = nowMin(), R = C.rounds;
    if (m < toMin(R[0].start)) return { kind: "before", next: R[0] };
    if (m >= toMin(C.closeTime)) return { kind: "closed" };
    for (let i = 0; i < R.length; i++) if (m >= toMin(R[i].start) && m < toMin(R[i].end)) return { kind: "round", cur: R[i], next: R[i + 1] };
    if (m >= toMin(C.breakTime.start) && m < toMin(C.breakTime.end)) return { kind: "break", next: R.find((r) => toMin(r.start) >= toMin(C.breakTime.end)) };
    const next = R.find((r) => toMin(r.start) > m);
    return next ? { kind: "change", next } : { kind: "wrap" };
  }
  function nowText(n) {
    switch (n.kind) {
      case "before": return { big: "운영 전", sub: `${n.next.no}라운드 ${n.next.start} 시작` };
      case "closed": return { big: "운영 종료", sub: "와 주셔서 감사합니다" };
      case "round": return { big: `${n.cur.no}라운드 진행 중`, sub: n.next ? `다음 ${n.next.no}라운드 ${n.next.start}` : "마지막 라운드" };
      case "break": return { big: C.breakTime.label, sub: n.next ? `다음 ${n.next.no}라운드 ${n.next.start}` : "" };
      case "change": return { big: "다음 팀 준비 중", sub: `${n.next.no}라운드 ${n.next.start} 시작` };
      default: return { big: "마무리 중", sub: "" };
    }
  }
  const isToday = () => today() === C.eventDate;
  function roundPhase(cr) {
    if (!isToday()) return today() > C.eventDate ? "past" : "future";
    const n = nowInfo();
    if (n.kind === "round" && n.cur.no === cr.no) return "cur";
    return nowMin() >= toMin(cr.end) ? "past" : "future";
  }
  function renderNow() {
    if (!isToday()) {
      $("#now").innerHTML = `<b>${today() < C.eventDate ? "운영 전" : "운영 종료"}</b><span>${esc(C.date)} ${esc(C.hours)}</span>`;
      return;
    }
    const t = nowText(nowInfo());
    $("#now").innerHTML = `<b>${esc(t.big)}</b><span>${esc(t.sub)}</span>`;
  }
  const ST_LABEL = { notday: "예약 전", before: "예약 전", open: "예약 중", full: "마감", closed: "예약 닫힘", ended: "끝남" };
  function renderRounds() {
    $("#boardNote").textContent = B.mode === "firebase" ? "예약이 들어오면 자동으로 바뀌어요." : "";
    $("#rounds").innerHTML = C.rounds
      .map((cr) => {
        const r = round(cr.no);
        const { st } = ticketState(cr, r);
        const left = seatsLeft(r);
        const slots = r.slots
          .map((s, i) => {
            if (admin) {
              if (!s)
                return `<div class="slot"><span class="no">${i + 1}</span>
                  <input type="text" placeholder="빈 자리 · 현장 접수 이름" data-walkin="${cr.no}" data-i="${i}">
                  <button class="st-add" data-addw="${cr.no}" data-i="${i}">추가</button></div>`;
              return `<div class="slot"><span class="no">${i + 1}</span>
                <input type="text" value="${esc(namesText(s))}" data-edit="${cr.no}" data-i="${i}" title="이름 고치기 (· 로 구분)">
                ${s.by === "admin" ? '<span class="src">현장</span>' : '<span class="src">예약</span>'}${s.code ? `<span class="src code">코드 ${esc(s.code)}</span>` : ""}
                <button class="st st${STATUS.indexOf(s.status) < 0 ? 0 : STATUS.indexOf(s.status)}" data-cycle="${cr.no}" data-i="${i}">${esc(s.status || "확정")}</button>
                <button class="st-rej" data-rej="${cr.no}" data-i="${i}">반려</button></div>`;
            }
            if (!s) return `<div class="slot empty"><span class="no">${i + 1}</span><span class="name">빈 자리</span></div>`;
            return `<div class="slot"><span class="no">${i + 1}</span><span class="name">${(s.names || []).map((n) => esc(mask(n))).join(" · ")}</span>
              <span class="st st${Math.max(0, STATUS.indexOf(s.status))}">${esc(s.status || "확정")}</span></div>`;
          })
          .join("");
        const rjList = r.rejected.filter((x) => !x.noshow), nsList = r.rejected.filter((x) => x.noshow);
        const rej = !admin ? "" :
          (rjList.length ? `<div class="rejected">반려 ${rjList.length}건: ${rjList.map((x) => esc(namesText(x))).join(" / ")}</div>` : "") +
          (nsList.length ? `<div class="rejected">노쇼로 자리 비움 ${nsList.length}팀: ${nsList.map((x) => esc(namesText(x))).join(" / ")}</div>` : "");
        let arr = "";
        if (admin) {
          const teams = r.slots.filter(Boolean);
          const notIn = teams.filter((x) => (x.status || "확정") === "확정" || x.status === "노쇼").length;
          const late = isToday() && nowMin() >= toMin(cr.start) && roundPhase(cr) !== "past";
          arr = teams.length ? `<span class="arr">도착 ${teams.length - notIn}/${teams.length}</span>` : "";
          if (late && notIn) {
            const warn = nowMin() >= toMin(cr.start) + (C.noshowAfter || 0);
            arr += `<button class="ns-btn ${warn ? "warn" : ""}" data-noshow="${cr.no}">미도착 ${notIn}팀 자리 비우기</button>`;
          }
        }
        const ctrl = admin
          ? `<label class="ovr">예약
              <select data-ovr="${cr.no}">
                <option value="auto" ${r.override === "auto" ? "selected" : ""}>자동 (${whenText(openMsOf(cr), true)} 오픈)</option>
                <option value="open" ${r.override === "open" ? "selected" : ""}>지금 열기</option>
                <option value="closed" ${r.override === "closed" ? "selected" : ""}>닫기</option>
              </select></label>`
          : "";
        const leftTxt = roundPhase(cr) === "past" ? '<span class="left over">끝남</span>' : left === 0 ? '<span class="left full">마감</span>' : `<span class="left">${left}자리 남음</span>`;
        return `<div class="round ${roundPhase(cr)}">
          <div class="round-head"><b>${cr.no}라운드</b><span class="t">${cr.start}–${cr.end}</span><span class="pill p-${st}">${ST_LABEL[st]}</span>${ctrl}${leftTxt}${arr}</div>
          ${slots}${rej}</div>${cr.end === C.breakTime.start ? `<div class="break-row">${C.breakTime.start}–${C.breakTime.end} ${esc(C.breakTime.label)}</div>` : ""}`;
      })
      .join("");
  }
  function renderAdminBar() {
    if (!admin) return;
    let total = 0, arrived = 0, done = 0, noshow = 0, rej = 0;
    C.rounds.forEach((cr) => {
      const r = round(cr.no);
      r.rejected.forEach((x) => (x.noshow ? noshow++ : rej++));
      r.slots.forEach((s) => {
        if (!s) return;
        total++;
        if (s.status === "도착") arrived++;
        if (s.status === "완료") done++;
        if (s.status === "노쇼") noshow++;
      });
    });
    const modeTxt =
      B.mode === "firebase"
        ? '<span class="ok">Firebase 연결됨 · 모든 폰이 같은 예약을 봐요</span>'
        : '<span class="warn">테스트 모드 · 이 기기에만 저장돼요. 실제 예약을 받으려면 config.js에 Firebase 설정 필요' + (B.lastError ? '<br>연결 실패 원인: ' + B.lastError.replace(/</g, "&lt;") : "") + '</span>';
    $("#adminBar").innerHTML = `${modeTxt}
      <span>예약 ${total} / ${C.rounds.length * C.teamsPerRound}팀</span><span>도착 ${arrived}</span><span>완료 ${done}</span><span>노쇼 ${noshow}</span><span>반려 ${rej}</span>
      <small>상태 버튼: 확정 → 도착 → 완료 → 노쇼 · 반려를 두 번 누르면 자리가 비고 다시 예약 가능해져요 · 라운드가 시작되면 '미도착 팀 자리 비우기'로 안 온 팀을 빼고 현장 팀을 넣을 수 있어요</small>`;
  }
  const findCr = (no) => C.rounds.find((x) => x.no === Number(no));
  $("#rounds").addEventListener("change", async (e) => {
    const t = e.target;
    if (t.dataset.ovr) {
      const v = t.value;
      await B.mutateRound(Number(t.dataset.ovr), (r) => { r.override = v; });
      toast(`${t.dataset.ovr}라운드 예약: ${v === "auto" ? "자동" : v === "open" ? "열림" : "닫힘"}`);
    } else if (t.dataset.edit) {
      const names = t.value.split(/[·,\/]/).map((x) => x.trim()).filter(Boolean);
      const i = Number(t.dataset.i);
      await B.mutateRound(Number(t.dataset.edit), (r) => { if (r.slots[i]) r.slots[i].names = names; });
      toast("이름을 고쳤어요");
    }
  });
  $("#rounds").addEventListener("click", async (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    const i = Number(t.dataset.i);
    if (t.dataset.noshow) {
      confirmTwice(t, "한 번 더 누르면 미도착 팀이 빠져요", async () => {
        const no = Number(t.dataset.noshow);
        let n = 0;
        await B.mutateRound(no, (r) => {
          r.slots = r.slots.map((s) => {
            if (s && ((s.status || "확정") === "확정" || s.status === "노쇼")) {
              r.rejected.push({ ...s, noshow: true, rejectedAt: Date.now() });
              n++;
              return null;
            }
            return s;
          });
          if (!n) return { ok: false };
        });
        toast(n ? `${no}라운드 미도착 ${n}팀을 뺐어요. 빈 자리에 현장 팀을 넣어 주세요` : "뺄 팀이 없어요");
      });
      return;
    }
    if (t.dataset.cycle) {
      await B.mutateRound(Number(t.dataset.cycle), (r) => {
        const s = r.slots[i];
        if (s) s.status = STATUS[(Math.max(0, STATUS.indexOf(s.status)) + 1) % STATUS.length];
      });
    } else if (t.dataset.rej) {
      confirmTwice(t, "한 번 더", async () => {
        await B.mutateRound(Number(t.dataset.rej), (r) => {
          const s = r.slots[i];
          if (!s) return { ok: false };
          r.rejected.push({ ...s, rejectedAt: Date.now() });
          r.slots[i] = null;
        });
        toast("반려했어요. 그 자리는 다시 예약할 수 있어요");
      });
    } else if (t.dataset.addw) {
      const inp = $(`input[data-walkin="${t.dataset.addw}"][data-i="${i}"]`);
      const names = (inp ? inp.value : "").split(/[·,\/]/).map((x) => x.trim()).filter(Boolean);
      if (!names.length) { toast("이름을 먼저 적어 주세요 (두 명은 · 나 , 로 구분)"); return; }
      let wcode;
      do { wcode = String(Math.floor(Math.random() * 10000)).padStart(4, "0"); } while (findTeam(wcode));
      const res = await B.mutateRound(Number(t.dataset.addw), (r) => {
        if (r.slots[i]) return { ok: false, msg: "그 사이에 다른 예약이 들어왔어요" };
        r.slots[i] = { id: rid(), names, code: wcode, status: "도착", at: Date.now(), by: "admin" }; // 현장 팀은 이미 와 있으니 바로 도착
      });
      toast(res.ok === false ? res.msg : `현장 접수를 추가했어요 · 팀코드 ${wcode}를 알려 주세요 (투표·사진첩에서 써요)`);
    }
  });
  $("#rounds").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    if (e.target.dataset.walkin) $(`button[data-addw="${e.target.dataset.walkin}"][data-i="${e.target.dataset.i}"]`).click();
    else if (e.target.dataset.edit) e.target.blur();
  });
  $("#btnReset").addEventListener("click", (e) =>
    confirmTwice(e.currentTarget, "한 번 더 누르면 모든 예약·반려 기록이 지워져요", async () => {
      await B.resetRounds();
      toast("예약 기록을 지웠어요");
    })
  );

  /* ---------- 물어보기: 자주 묻는 질문 검색 ---------- */
  const FAQ = C.faq || [];
  const FCATS = ["전체", ...new Set(FAQ.map((f) => f.cat))];
  let fCat = "전체";
  const norm = (t) => String(t || "").toLowerCase().replace(/[?!.,~·'"()]/g, " ").replace(/\s+/g, " ").trim();
  // 조사가 붙어도 찾히게: '예약은' → '예약'
  const stem = (w) => w.replace(/(은|는|이|가|을|를|에|에서|으로|로|도|요|해요|하나요|나요|까요|돼요|되나요|인가요|이에요|예요)$/, "");
  function timetable() {
    return C.rounds.map((r) => `${r.no}라운드 ${r.start}–${r.end}` + (r.end === C.breakTime.start ? `\n${C.breakTime.label} ${C.breakTime.start}–${C.breakTime.end}` : "")).join("\n");
  }
  function faqScore(f, words) {
    const hay = norm(f.q + " " + f.k + " " + f.a);
    const keys = norm(f.k).split(" ");
    let sc = 0;
    words.forEach((w) => {
      const s = stem(w);
      if (!s) return;
      if (norm(f.q).includes(s)) sc += 3;
      else if (keys.some((k) => k && (k.includes(s) || s.includes(k)))) sc += 2;
      else if (hay.includes(s)) sc += 1;
    });
    return sc;
  }
  function renderFaq() {
    const STOP = ["뭐", "뭐예요", "뭔가요", "있어", "있어요", "있나요", "어떻게", "하는", "해", "좀", "제가", "저", "혹시", "궁금", "궁금해요", "알려", "주세요", "알려주세요"];
    const words = norm($("#faqQ").value).split(" ").filter(Boolean);
    const strong = words.filter((w) => !STOP.includes(w) && !STOP.includes(stem(w)));
    let list = FAQ.map((f, i) => ({ f, i, sc: words.length ? faqScore(f, words) : 1 }));
    if (fCat !== "전체") list = list.filter((x) => x.f.cat === fCat);
    if (words.length) {
      // 의미 있는 단어가 하나도 안 맞으면 결과 없음, 맞으면 가장 잘 맞는 것과 비슷한 것만
      list = list.map((x) => ({ ...x, strong: strong.length ? faqScore(x.f, strong) : 0 })).filter((x) => x.strong > 0);
      const top = Math.max(0, ...list.map((x) => x.sc));
      list = list.filter((x) => x.sc >= top * 0.6).sort((a, b) => b.sc - a.sc || a.i - b.i);
    }
    $("#faqCats").innerHTML = FCATS.map((c) => `<button type="button" class="qcat${c === fCat ? " on" : ""}" data-fcat="${esc(c)}">${esc(c)}</button>`).join("");
    $("#faqList").innerHTML = list.map((x, k) => `<details class="faq"${words.length && k === 0 ? " open" : ""}>
        <summary><span class="faq-cat">${esc(x.f.cat)}</span>${esc(x.f.q)}</summary>
        <div class="faq-a">${esc(x.f.a.replace("{시간표}", timetable()).replace("{예약오픈}", openRuleText().plain))}</div>
      </details>`).join("");
    $("#faqNone").querySelector("p").textContent = list.length ? "원하는 답이 없나요? 운영진에게 직접 물어봐 주세요." : "찾는 답이 없어요. 운영진에게 직접 물어봐 주세요.";
    $("#faqNone").hidden = false;
  }
  $("#faqQ").addEventListener("input", renderFaq);
  $("#faqQ").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
  $("#faqCats").addEventListener("click", (e) => { const b = e.target.closest("[data-fcat]"); if (!b) return; fCat = b.dataset.fcat; renderFaq(); });
  $("#faqToQna").addEventListener("click", () => {
    const t = $("#faqQ").value.trim();
    if (t) $("#qText").value = t;
    $("#qnaForm").scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => $("#qText").focus(), 400);
  });
  // Q&A 안의 'FAQ 보기' 접기/펼치기
  function setFaq(open) {
    $("#faqPanel").hidden = !open;
    $("#faqToggle").setAttribute("aria-expanded", open ? "true" : "false");
    $("#faqToggle").classList.toggle("on", open);
    if (open) renderFaq();
  }
  $("#faqToggle").addEventListener("click", () => setFaq($("#faqPanel").hidden));
  renderFaq();

  /* ---------- 사진첩 ----------
     목록(photos)에는 팀코드를 섞은 값(h)과 공개 여부만 있고, 사진은 photoThumb(작은 것)·photoFull(원본 크기)에 따로 있어
     공개 사진은 작은 사진만 누구나 보고, 저장(원본)은 팀코드가 맞아야 함. '우리만 보기'는 팀코드가 맞아야 보임.
     ※ 화면 안에서 막는 방식이라 기술을 아는 사람이 데이터베이스를 직접 뒤지는 것까지 막지는 못함 */
  // 팀코드를 그대로 저장하지 않으려고 섞은 값 (http에서도 되는 간단한 방식)
  function codeHash(code) {
    const str = "VoT-photo:" + code;
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }
  const thumbs = {}; // id → 작은 사진 (한 번 받은 건 다시 안 받음)
  const loading = new Set();
  async function loadThumb(id) {
    if (thumbs[id] || loading.has(id)) return;
    loading.add(id);
    try { thumbs[id] = (await B.getBlob("photoThumb", id)) || ""; } catch (e) { thumbs[id] = ""; }
    loading.delete(id);
    renderPhotos();
  }
  // 틀린 팀코드를 계속 넣는 걸 막기: 5번 틀리면 30초 쉬기
  let phMiss = 0, phLockUntil = 0;
  function checkCode(code, h) {
    if (Date.now() < phLockUntil) return { ok: false, msg: `너무 많이 틀렸어요. ${Math.ceil((phLockUntil - Date.now()) / 1000)}초 뒤에 다시 해 주세요` };
    if (!/^\d{4}$/.test(code)) return { ok: false, msg: "팀코드 숫자 4자리를 넣어 주세요" };
    if (codeHash(code) !== h) {
      if (++phMiss >= 5) { phMiss = 0; phLockUntil = Date.now() + 30000; }
      return { ok: false, msg: "팀코드가 맞지 않아요" };
    }
    phMiss = 0;
    return { ok: true };
  }
  let myPhotoCode = ""; // '우리 팀 사진 보기'에 맞게 넣은 팀코드 (새로고침하면 다시 넣기)
  const photos = () => B.data.photos.slice().sort((a, b) => (a.at || 0) - (b.at || 0));
  // 관리자 화면에서 팀코드를 보여 주기: 예약 명단의 팀코드와 맞춰 봄
  function teamOf(h) {
    for (const cr of C.rounds) for (const x of round(cr.no).slots.concat(round(cr.no).rejected)) if (x && x.code && codeHash(x.code) === h) return `${x.code} · ${cr.no}라운드 ${namesText(x)}`;
    return "예약 명단에 없는 팀코드";
  }
  function phImg(p, opts) {
    const t = thumbs[p.id];
    if (t === undefined && (location.hash === "#photo" || opts.mine)) loadThumb(p.id); // 사진첩을 열었을 때만 받기
    return t ? `<img src="${esc(t)}" alt="${esc(p.cap || "부스 사진")}" loading="lazy">` : `<span class="ph-wait">${t === "" ? "사진 없음" : "불러오는 중"}</span>`;
  }
  // 앨범 카드 (번호 + 메모)
  function polCard(p, k, big) {
    return `<figure class="pol${big ? " pol-cover" : ""}">
      <button type="button" class="pol-img" data-phopen="${esc(p.id)}" aria-label="사진 크게 보기">${phImg(p, {})}</button>
      <figcaption><i>${big ? "COVER" : String(k + 1).padStart(2, "0")}</i><span>${esc(p.cap || "")}</span></figcaption>
    </figure>`;
  }
  // 우리 팀 사진 / 관리자 목록용 카드
  function phCard(p, opts) {
    let tools = "";
    if (opts.admin) {
      tools = `<div class="ph-tools">
        <span class="ph-who">${esc(teamOf(p.h))}</span>
        <input class="ph-cap" type="text" maxlength="30" placeholder="앨범 메모 (예: 3라운드 딸기청 라떼 팀)" value="${esc(p.cap || "")}" data-phcap="${esc(p.id)}">
        <div class="ph-acts">
          ${p.pub ? `<button type="button" data-phcover="${esc(p.id)}">${p.cover ? "표지 해제" : "표지로"}</button>` : ""}
          <button type="button" data-phpub="${esc(p.id)}">${p.pub ? "공개 → 우리만 보기" : "우리만 보기 → 공개"}</button>
          <button type="button" data-phcode="${esc(p.id)}">팀코드 바꾸기</button>
          <button type="button" class="danger" data-phdel="${esc(p.id)}">삭제</button>
        </div></div>`;
    } else if (opts.mine) {
      tools = `<div class="ph-tools"><span class="ph-badge">${p.pub ? "공개" : "우리만 보기"}</span><button type="button" class="ph-save" data-phsave="${esc(p.id)}">저장</button></div>`;
    }
    const badge = !p.pub && opts.admin ? '<span class="ph-lock">우리만 보기</span>' : p.cover && opts.admin ? '<span class="ph-lock">표지</span>' : "";
    return `<figure class="ph-item"><button type="button" class="ph-open" data-phopen="${esc(p.id)}" data-mine="${opts.mine ? 1 : ""}" aria-label="사진 크게 보기">${phImg(p, opts)}${badge}</button>${tools}</figure>`;
  }
  function renderPhotos() {
    const all = photos();
    const pub = all.filter((p) => p.pub);
    const cover = pub.find((p) => p.cover) || null;
    const rest = pub.filter((p) => p !== cover);
    $("#phCount").textContent = pub.length ? `· 사진 ${pub.length}장` : "";
    $("#phCover").innerHTML = cover ? polCard(cover, 0, true) : "";
    $("#phAll").innerHTML = rest.length ? rest.map((p, k) => polCard(p, k)).join("")
      : cover ? "" : '<p class="album-empty">아직 앨범에 사진이 없어요.<br>운영진이 사진을 올리면 하나씩 채워져요.</p>';
    if (admin) {
      $("#phMngCount").textContent = `전체 ${all.length}장 · 공개 ${pub.length}장`;
      $("#phManage").innerHTML = all.length ? all.slice().reverse().map((p) => phCard(p, { admin: true })).join("") : '<p class="muted">아직 올린 사진이 없어요.</p>';
    }
    if (myPhotoCode) {
      const h = codeHash(myPhotoCode);
      const mine = all.filter((p) => p.h === h);
      $("#phMine").innerHTML = mine.length ? mine.map((p) => phCard(p, { mine: true })).join("") : '<p class="muted">아직 이 팀코드로 올라온 사진이 없어요. 운영진이 사진을 정리해서 올리면 여기에 보여요.</p>';
    } else $("#phMine").innerHTML = "";
  }
  $("#phMineForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const code = $("#phMineCode").value.trim();
    $("#phMineErr").hidden = true;
    if (Date.now() < phLockUntil) { $("#phMineErr").textContent = `너무 많이 틀렸어요. 잠시 뒤에 다시 해 주세요`; $("#phMineErr").hidden = false; return; }
    if (!/^\d{4}$/.test(code)) { $("#phMineErr").textContent = "팀코드 숫자 4자리를 넣어 주세요"; $("#phMineErr").hidden = false; return; }
    myPhotoCode = code;
    renderPhotos();
  });
  if (ls.get("gatchi-bar-mycode")) $("#phMineCode").value = ls.get("gatchi-bar-mycode");

  // 원본 저장
  function dataUrlToBlob(d) {
    const [head, b64] = d.split(",");
    const mime = (head.match(/:(.*?);/) || [])[1] || "image/jpeg";
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: mime });
  }
  async function saveFull(p) {
    const full = await B.getBlob("photoFull", p.id);
    if (!full) { toast("원본 사진을 찾지 못했어요"); return null; }
    const url = URL.createObjectURL(dataUrlToBlob(full));
    const a = document.createElement("a");
    const n = photos().findIndex((x) => x.id === p.id) + 1;
    a.href = url;
    a.download = `같이의가치_사진_${n}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast("사진을 저장했어요");
    return full;
  }
  // 크게 보기
  let phCur = null;
  async function openPhoto(id, verified) {
    const p = B.data.photos.find((x) => x.id === id);
    if (!p) return;
    phCur = { p, ok: !!verified || admin };
    $("#phViewImg").src = thumbs[id] || "";
    $("#phViewTag").textContent = [p.cap, admin ? teamOf(p.h) + (p.pub ? " · 공개" : " · 우리만 보기") : p.pub ? "" : "우리만 보기 사진"].filter(Boolean).join(" · ");
    $("#phDlForm").hidden = phCur.ok;
    $("#phDlErr").hidden = true;
    $("#phDlCode").value = "";
    $("#phSaveHint").hidden = true;
    $("#phView").hidden = false;
    if (phCur.ok) { // 확인된 사람은 원본으로 크게
      const full = await B.getBlob("photoFull", id);
      if (full && phCur && phCur.p.id === id) $("#phViewImg").src = full;
    }
  }
  $("#phView").addEventListener("click", (e) => { if (e.target === $("#phView")) $("#phView").hidden = true; });
  $("#phViewClose").addEventListener("click", () => ($("#phView").hidden = true));
  $("#phDlForm").addEventListener("submit", (e) => { e.preventDefault(); $("#phDlBtn").click(); });
  $("#phDlBtn").addEventListener("click", async () => {
    if (!phCur) return;
    if (!phCur.ok) {
      const r = checkCode($("#phDlCode").value.trim(), phCur.p.h);
      if (!r.ok) { $("#phDlErr").textContent = r.msg; $("#phDlErr").hidden = false; return; }
      phCur.ok = true;
      $("#phDlForm").hidden = true;
    }
    $("#phDlBtn").disabled = true;
    try {
      const full = await saveFull(phCur.p);
      if (full) { $("#phViewImg").src = full; $("#phSaveHint").hidden = false; }
    } catch (err) { console.error(err); toast("저장하지 못했어요. 다시 해 주세요"); }
    $("#phDlBtn").disabled = false;
  });
  document.addEventListener("click", async (e) => {
    const o = e.target.closest("[data-phopen]");
    if (o) {
      const inMine = !!o.dataset.mine;
      openPhoto(o.dataset.phopen, inMine); // '우리 팀 사진'에서 연 건 팀코드 확인이 끝난 것
      return;
    }
    const sv = e.target.closest("[data-phsave]");
    if (sv) {
      const p = B.data.photos.find((x) => x.id === sv.dataset.phsave);
      if (p) { sv.disabled = true; try { await saveFull(p); } catch (err) { toast("저장하지 못했어요"); } sv.disabled = false; }
      return;
    }
    if (!admin) return;
    const cv = e.target.closest("[data-phcover]");
    if (cv) {
      const id = cv.dataset.phcover, on = !(B.data.photos.find((x) => x.id === id) || {}).cover;
      for (const x of B.data.photos.filter((x) => x.cover && x.id !== id)) await B.updateItem("photos", x.id, { cover: false });
      await B.updateItem("photos", id, { cover: on });
      toast(on ? "앨범 표지로 걸었어요" : "표지에서 내렸어요");
      return;
    }
    const pb = e.target.closest("[data-phpub]");
    if (pb) {
      const p = B.data.photos.find((x) => x.id === pb.dataset.phpub);
      if (p) { await B.updateItem("photos", p.id, { pub: !p.pub, cover: false }); toast(p.pub ? "'우리만 보기'로 바꿨어요" : "모두에게 공개로 바꿨어요"); }
      return;
    }
    const pc = e.target.closest("[data-phcode]");
    if (pc) {
      const fig = pc.closest(".ph-item");
      if (fig.querySelector(".ph-recode")) return;
      const f = document.createElement("form");
      f.className = "ph-recode op-row";
      f.innerHTML = `<input type="text" maxlength="4" inputmode="numeric" pattern="[0-9]*" placeholder="새 팀코드" autocomplete="off"><button type="submit" class="btn-blue">바꾸기</button>`;
      f.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const c = f.querySelector("input").value.trim();
        if (!/^\d{4}$/.test(c)) { toast("팀코드 숫자 4자리를 넣어 주세요"); return; }
        await B.updateItem("photos", pc.dataset.phcode, { h: codeHash(c) });
        toast(`팀코드를 ${c}(으)로 바꿨어요`);
      });
      fig.appendChild(f);
      f.querySelector("input").focus();
      return;
    }
    const pd = e.target.closest("[data-phdel]");
    if (pd) {
      confirmTwice(pd, "한 번 더 누르면 삭제", async () => {
        const id = pd.dataset.phdel;
        await B.deleteItem("photos", id);
        await B.setBlob("photoThumb", id, null);
        await B.setBlob("photoFull", id, null);
        delete thumbs[id];
        toast("사진을 삭제했어요");
      });
    }
  });

  // 관리자: 앨범 메모 저장 (입력칸에서 나오거나 엔터를 치면)
  document.addEventListener("change", async (e) => {
    const c = e.target.closest && e.target.closest("[data-phcap]");
    if (!c || !admin) return;
    await B.updateItem("photos", c.dataset.phcap, { cap: c.value.trim().slice(0, 30) });
    toast("메모를 저장했어요");
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset && e.target.dataset.phcap) e.target.blur(); });

  // 관리자: 올리기
  let upPub = true;
  $("#phUpPub").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pub]");
    if (!b) return;
    upPub = b.dataset.pub === "1";
    $("#phUpPub").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
  });
  // 원본은 1MB 칸에 들어가게 크기·화질을 줄여 가며 맞춤
  async function fitFull(file) {
    for (const [max, q] of [[2000, 0.85], [1800, 0.8], [1600, 0.78], [1400, 0.75], [1200, 0.72]]) {
      const d = await shrinkQ(file, max, q);
      if (d.length < 950000) return d;
    }
    return shrinkQ(file, 1000, 0.7);
  }
  function shrinkQ(file, max, q) {
    return new Promise((ok, fail) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement("canvas");
        cv.width = Math.round(img.width * s);
        cv.height = Math.round(img.height * s);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        ok(cv.toDataURL("image/jpeg", q));
      };
      img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("이미지를 열 수 없어요")); };
      img.src = url;
    });
  }
  $("#phUpFile").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    const code = $("#phUpCode").value.trim();
    if (!files.length) return;
    if (!/^\d{4}$/.test(code)) { toast("먼저 팀코드 4자리를 넣어 주세요"); $("#phUpCode").focus(); return; }
    const h = codeHash(code);
    let done = 0, fail = 0;
    for (const f of files) {
      $("#phUpMsg").textContent = `${files.length}장 중 ${done + fail + 1}번째 올리는 중…`;
      try {
        const id = rid();
        const full = await fitFull(f);
        const thumb = await shrinkQ(f, 700, 0.72);
        const a = await B.setBlob("photoFull", id, full);
        const b2 = a.ok ? await B.setBlob("photoThumb", id, thumb) : a;
        if (!b2.ok) throw new Error(b2.msg);
        await B.setItem("photos", id, { h, pub: upPub, at: Date.now() });
        thumbs[id] = thumb;
        done++;
      } catch (err) { console.error(err); fail++; }
    }
    $("#phUpMsg").textContent = `팀코드 ${code} · ${upPub ? "공개" : "우리만 보기"}로 ${done}장 올렸어요${fail ? ` · ${fail}장 실패` : ""}`;
    toast(fail ? `${fail}장은 올리지 못했어요` : "사진을 올렸어요");
    renderPhotos();
  });
  renderPhotos();
  window.__phRender = renderPhotos;

  /* ---------- 운영 도구 (관리자) ---------- */
  // 도착 확인
  async function checkIn() {
    const code = $("#ciCode").value.trim();
    if (!/^\d{4}$/.test(code)) { toast("팀코드 숫자 4자리를 넣어 주세요"); return; }
    const t = findTeam(code);
    if (!t) { toast(`팀코드 ${code}인 팀이 없어요`); return; }
    if (t.s.status === "도착" || t.s.status === "완료") { toast(`${t.cr.no}라운드 ${namesText(t.s)} · 이미 ${t.s.status}이에요`); $("#ciCode").value = ""; return; }
    const res = await B.mutateRound(t.cr.no, (r) => {
      const x = r.slots.find((s) => s && s.id === t.s.id);
      if (!x) return { ok: false, msg: "그 사이에 예약이 바뀌었어요" };
      x.status = "도착";
      x.inAt = Date.now();
    });
    if (res && res.ok === false) { toast(res.msg); return; }
    toast(`${t.cr.no}라운드 ${t.cr.start} · ${namesText(t.s)} 도착`);
    $("#ciCode").value = "";
    $("#ciCode").focus();
  }
  $("#ciBtn").addEventListener("click", checkIn);
  $("#ciCode").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); checkIn(); } });

  // 지금 몇 분 늦어졌는지
  function delayNow() {
    const S = B.data.settings, sh = S.shift || {}, ex = S.ext || {};
    if (!isToday()) return Math.max(0, ...C.rounds.map((r) => num(sh[r.no])));
    const n = nowInfo();
    if (n.kind === "round") return num(sh[n.cur.no]) + num(ex[n.cur.no]);
    return n.next ? num(sh[n.next.no]) : 0;
  }
  async function moveTime(d) {
    const res = await B.updateSettings((S) => {
      const sh = Object.assign({}, S.shift), ex = Object.assign({}, S.ext);
      const n = isToday() ? nowInfo() : null;
      const curNo = n && n.kind === "round" ? n.cur.no : null;
      C.rounds.forEach((r) => {
        if (r.no === curNo) ex[r.no] = num(num(ex[r.no]) + d);
        else if (!isToday() || toMin(r.start) > nowMin()) sh[r.no] = num(num(sh[r.no]) + d);
      });
      S.shift = sh;
      S.ext = ex;
    });
    if (res && res.ok === false) { toast(res.msg); return; }
    applyShift();
    toast(d > 0 ? `남은 진행을 ${d}분 미뤘어요` : `${-d}분 당겼어요`);
  }
  document.querySelectorAll("[data-delay]").forEach((b) => b.addEventListener("click", () => moveTime(Number(b.dataset.delay))));
  $("#delayReset").addEventListener("click", (e) =>
    confirmTwice(e.currentTarget, "한 번 더 누르면 원래 시간표로", async () => {
      await B.updateSettings((S) => { S.shift = {}; S.ext = {}; });
      toast("원래 시간표로 돌렸어요");
    })
  );

  // 공지
  // 지금 걸린 공지 목록 (예전 방식으로 띄운 공지 1개도 같이 보여 줌)
  function noticeList() {
    const S = B.data.settings, list = (S.notices || []).slice();
    if (S.notice && S.notice.on && S.notice.text && !list.length) list.push({ id: "old", text: S.notice.text });
    return list;
  }
  $("#ntOn").addEventListener("click", async () => {
    const text = $("#ntText").value.trim();
    if (!text) { toast("공지 내용을 적어 주세요"); return; }
    if (noticeList().length >= 5) { toast("공지는 5개까지예요. 하나를 내리고 추가해 주세요"); return; }
    await B.updateSettings((S) => {
      const list = noticeList();
      list.push({ id: rid(), text, at: Date.now() });
      S.notices = list;
      S.notice = Object.assign({}, S.notice, { on: false });
    });
    $("#ntText").value = "";
    toast("공지를 걸었어요. 모든 화면 맨 위에 보여요");
  });
  $("#ntText").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#ntOn").click(); } });
  $("#ntList").addEventListener("click", async (e) => {
    const up = e.target.closest("[data-ntup]"), del = e.target.closest("[data-ntdel]");
    if (!up && !del) return;
    const id = (up || del).dataset.ntup || (up || del).dataset.ntdel;
    await B.updateSettings((S) => {
      const list = noticeList();
      const i = list.findIndex((n) => n.id === id);
      if (i < 0) return;
      if (del) list.splice(i, 1);
      else if (i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
      S.notices = list;
      S.notice = Object.assign({}, S.notice, { on: false });
    });
    toast(del ? "공지를 내렸어요" : "위로 올렸어요");
  });

  // 만든 음료 수
  const MENUS = C.recipes.map((r) => r.name);
  $("#madeGrid").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-made]");
    if (!b) return;
    const name = b.dataset.made, d = Number(b.dataset.d);
    await B.updateSettings((S) => { const m = Object.assign({}, S.made); m[name] = num(num(m[name]) + d); S.made = m; });
  });
  $("#madeReset").addEventListener("click", (e) =>
    confirmTwice(e.currentTarget, "한 번 더 누르면 0으로", async () => {
      await B.updateSettings((S) => { S.made = {}; });
      toast("개수를 0으로 돌렸어요");
    })
  );

  // 예약 오픈 시각 (관리자)
  const toLocalInput = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  async function setOpen(map) {
    await B.updateSettings((S) => { const o = Object.assign({}, S.openAt); Object.keys(map).forEach((k) => { if (map[k]) o[k] = map[k]; else delete o[k]; }); S.openAt = o; });
  }
  $("#openAllBtn").addEventListener("click", async () => {
    const v = $("#openAll").value;
    if (!parseLocal(v)) { toast("날짜와 시각을 골라 주세요"); return; }
    const m = {}; C.rounds.forEach((cr) => (m[cr.no] = v));
    await setOpen(m);
    toast(`모든 라운드 예약을 ${whenText(parseLocal(v), true)}에 열어요`);
  });
  $("#openAllReset").addEventListener("click", (e) =>
    confirmTwice(e.currentTarget, "한 번 더 누르면 모두 자동으로", async () => {
      await B.updateSettings((S) => { S.openAt = {}; });
      toast("모든 라운드를 자동(당일 시작 5분 전)으로 돌렸어요");
    })
  );
  $("#openList").addEventListener("change", async (e) => {
    const inp = e.target.closest("[data-open]");
    if (!inp) return;
    const v = inp.value;
    if (v && !parseLocal(v)) return;
    await setOpen({ [inp.dataset.open]: v || null });
    toast(v ? `${inp.dataset.open}라운드 예약을 ${whenText(parseLocal(v), true)}에 열어요` : `${inp.dataset.open}라운드를 자동으로 돌렸어요`);
    inp.blur();
  });
  $("#openList").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-openreset]");
    if (!b) return;
    await setOpen({ [b.dataset.openreset]: null });
    toast(`${b.dataset.openreset}라운드를 자동으로 돌렸어요`);
  });
  // 라운드별 바텐더 (관리자)
  $("#luList").addEventListener("click", async (e) => {
    const t = e.target.closest("[data-lu]"), cp = e.target.closest("[data-lucopy]");
    if (t) {
      const no = t.dataset.lu, id = t.dataset.bt;
      await B.updateSettings((S) => {
        const L = Object.assign({}, S.lineup), cur = (L[no] || []).slice();
        const i = cur.indexOf(id);
        if (i >= 0) cur.splice(i, 1); else cur.push(id);
        // 바텐더 목록 순서대로 정렬
        const order = S.bartenders.map((b) => b.id);
        L[no] = cur.sort((a, b) => order.indexOf(a) - order.indexOf(b));
        S.lineup = L;
      });
      return;
    }
    if (cp) {
      const no = Number(cp.dataset.lucopy);
      const tm = (C.times || []).find((x) => x.rounds.includes(no));
      if (!tm) return;
      await B.updateSettings((S) => {
        const L = Object.assign({}, S.lineup), src = (L[no] || []).slice();
        tm.rounds.forEach((r) => (L[r] = src.slice()));
        S.lineup = L;
      });
      toast(`${tm.name}(${tm.rounds.join("·")}라운드)에 같은 바텐더를 넣었어요`);
    }
  });

  function renderOps() {
    if (!admin) return;
    // 예약 오픈 시각 목록 (입력 중이면 건드리지 않음)
    if (!$("#openList").contains(document.activeElement)) {
      $("#openList").innerHTML = C.rounds.map((cr) => {
        const c = (B.data.settings.openAt || {})[cr.no];
        return `<div class="open-row"><b>${cr.no}라운드</b><span class="muted small">${cr.start} 시작</span>
          <input type="datetime-local" data-open="${cr.no}" value="${esc(c || "")}" aria-label="${cr.no}라운드 오픈 시각">
          <span class="small">${c ? `<b class="blue">${whenText(openMsOf(cr), true)} 오픈</b>` : `자동 · ${whenText(autoOpenMs(cr), true)}`}</span>
          ${c ? `<button type="button" class="link" data-openreset="${cr.no}">자동으로</button>` : ""}</div>`;
      }).join("");
      if (!$("#openAll").value) $("#openAll").value = toLocalInput(autoOpenMs(C.rounds[0]));
    }
    // 라운드별 바텐더
    const bts = B.data.settings.bartenders;
    $("#luList").innerHTML = !bts.length ? '<p class="muted small">소개 탭에서 바텐더를 먼저 추가해 주세요.</p>' : C.rounds.map((cr) => {
      const on = new Set(lineupIds(cr.no));
      const tm = (C.times || []).find((x) => x.rounds.includes(cr.no));
      return `<div class="lu-row"><b>${cr.no}라운드</b><div class="lu-chips">${bts.map((b) => `<button type="button" class="lu-chip ${on.has(b.id) ? "on" : ""}" data-lu="${cr.no}" data-bt="${esc(b.id)}">${esc(b.nickname || "바텐더")}</button>`).join("")}</div>
        ${tm && tm.rounds.length > 1 ? `<button type="button" class="link small" data-lucopy="${cr.no}">${esc(tm.name)} 전체에 복사</button>` : ""}</div>`;
    }).join("");
    const S = B.data.settings;
    const d = delayNow();
    $("#delayNow").innerHTML = d ? `지금 <b class="red">${d}분 늦게</b> 진행 중으로 표시돼요` : "시간표대로 진행 중으로 표시돼요";
    const nt = S.notice || {};
    const nl = noticeList();
    $("#ntList").innerHTML = nl.length ? nl.map((n, i) => `<li><span class="live-tag">공지</span><span class="nt-text">${esc(n.text)}</span>
        <button type="button" data-ntup="${esc(n.id)}" ${i ? "" : "disabled"} aria-label="위로">↑</button>
        <button type="button" class="danger" data-ntdel="${esc(n.id)}">내리기</button></li>`).join("") : '<li class="muted small">걸린 공지 없음</li>';
    const m = S.made || {};
    let tot = 0;
    $("#madeGrid").innerHTML = MENUS.map((name) => {
      const n = num(m[name]);
      tot += n;
      return `<div class="made-row"><span>${esc(name)}</span><button data-made="${esc(name)}" data-d="-1" aria-label="${esc(name)} 한 잔 빼기">−</button><b>${n}</b><button data-made="${esc(name)}" data-d="1" aria-label="${esc(name)} 한 잔 더하기">+</button></div>`;
    }).join("");
    $("#madeTotal").textContent = `총 ${tot}잔`;
  }

  /* ---------- 모든 화면 위쪽: 공지 + 진행 상황 ---------- */
  function renderLive() {
    const nl = noticeList();
    let html = "";
    if (nl.length) html += `<div class="live-notices">${nl.map((n) => `<p><span class="live-tag">공지</span><span>${esc(n.text)}</span></p>`).join("")}${admin ? '<a class="live-edit" href="#board">공지 편집</a>' : ""}</div>`;
    if (isToday()) {
      const n = nowInfo();
      if (n.kind !== "closed") {
        const t = nowText(n), d = delayNow();
        html += `<div class="live-now"><b>${esc(t.big)}</b>${t.sub ? `<span>${esc(t.sub)}</span>` : ""}${d ? `<em>${d}분 늦게 진행 중</em>` : ""}</div>`;
      }
    }
    $("#live").innerHTML = html;
    $("#live").hidden = !html;
  }

  /* ---------- 투표 결과 발표 ---------- */
  let awShown = 0;
  function awRank() {
    const v = tally();
    const vc = (b) => Math.max(0, Number(v[b.id]) || 0);
    const list = B.data.settings.bartenders.map((b, i) => ({ b, i, n: vc(b) })).sort((x, y) => y.n - x.n || x.i - y.i);
    list.forEach((x) => (x.rank = 1 + list.filter((y) => y.n > x.n).length));
    return list;
  }
  function renderAward() {
    const list = awRank();
    if (!list.length) { $("#awList").innerHTML = '<p class="big-sub">등록된 바텐더가 없어요</p>'; return; }
    const max = Math.max(1, ...list.map((x) => x.n));
    awShown = Math.min(awShown, list.length);
    $("#awList").innerHTML = list.map((x, k) => {
      const open = k >= list.length - awShown;
      const img = B.data.assets["bt_" + x.b.id];
      return `<div class="aw ${open ? "open" : ""} ${x.rank === 1 && open ? "first" : ""}">
        <span class="aw-rank">${x.rank}위</span>
        ${open ? `<span class="aw-ph">${img ? `<img src="${esc(img)}" alt="">` : ""}</span><span class="aw-name">${esc(x.b.nickname || "바텐더")}</span>
          <span class="aw-bar"><i style="width:${Math.round((x.n / max) * 100)}%"></i></span><span class="aw-n">${x.n}표</span>`
          : `<span class="aw-name aw-q">?</span>`}
      </div>`;
    }).join("");
    $("#awNext").disabled = awShown >= list.length;
  }
  $("#btnAward").addEventListener("click", () => { awShown = 0; renderAward(); $("#award").hidden = false; });
  $("#awNext").addEventListener("click", () => { awShown++; renderAward(); });
  $("#awAll").addEventListener("click", () => { awShown = 999; renderAward(); });
  $("#awReset").addEventListener("click", () => { awShown = 0; renderAward(); });
  $("#awardClose").addEventListener("click", () => ($("#award").hidden = true));

  /* ---------- 크게 보기 ---------- */
  function renderBig() {
    const t = isToday() ? nowText(nowInfo()) : { big: today() < C.eventDate ? "운영 전" : "운영 종료", sub: `${C.date} ${C.hours}` };
    const show = C.rounds.filter((cr) => roundPhase(cr) !== "past").slice(0, 3);
    $("#bigInner").innerHTML = `
      <div class="big-small">${esc(C.name)}</div>
      <div class="big-title">${esc(t.big)}</div>
      <div class="big-sub">${esc(t.sub)}</div>
      <div class="big-cards">${show
        .map((cr) => {
          const r = round(cr.no), l = seatsLeft(r), { st, openMs } = ticketState(cr, r);
          const sub = st === "open" ? "예약 중" : st === "before" || st === "notday" ? `${whenText(openMs)} 예약 오픈` : ST_LABEL[st];
          return `<div class="big-card ${roundPhase(cr) === "cur" ? "cur" : ""}">
            <div class="bc-round">${cr.no}라운드</div><div class="bc-time">${cr.start}–${cr.end}</div>
            <div class="bc-left ${l <= 0 ? "full" : ""}">${l <= 0 ? "마감" : l + "자리"}</div>
            <div class="bc-time">${esc(sub)}</div></div>`;
        })
        .join("")}</div>
      <div class="big-foot">2인 1팀 · 무료 · 사이트 '예약' 탭에서 예약</div>`;
  }
  $("#btnBig").addEventListener("click", () => { renderBig(); $("#big").hidden = false; });
  $("#bigClose").addEventListener("click", () => ($("#big").hidden = true));

  /* ---------- Q&A · 리뷰 공통 ---------- */
  const sortPosts = (arr) =>
    arr.slice().sort((x, y) => (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0) || (y.order || 0) - (x.order || 0));
  const dateTxt = (t) => { if (!t) return ""; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  function postTools(x) {
    if (!admin) return "";
    return `<button type="button" class="link" data-act="pin">${x.pinned ? "고정 풀기" : "맨 위 고정"}</button>
      <button type="button" class="link" data-act="up">위로</button>
      <button type="button" class="link" data-act="down">아래로</button>
      <button type="button" class="link danger" data-act="del">삭제</button>`;
  }
  // 보이는 목록 안에서 바로 위·아래 글과 자리 바꾸기 (고정 글끼리, 일반 글끼리만)
  async function movePost(col, list, id, dir) {
    const i = list.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length || !!list[i].pinned !== !!list[j].pinned) {
      toast(dir < 0 ? "더 위로 갈 수 없어요" : "더 아래로 갈 수 없어요");
      return;
    }
    const oa = list[i].order || 0, ob = list[j].order || 0;
    const na = oa === ob ? ob - dir : ob;
    await B.updateItem(col, list[i].id, { order: na });
    await B.updateItem(col, list[j].id, { order: oa });
  }
  async function postAct(col, list, id, act, btn) {
    const x = list.find((p) => p.id === id);
    if (!x) return;
    try {
      if (act === "pin") { await B.updateItem(col, id, { pinned: !x.pinned, order: Date.now() }); toast(x.pinned ? "고정을 풀었어요" : "맨 위에 고정했어요"); }
      else if (act === "up") await movePost(col, list, id, -1);
      else if (act === "down") await movePost(col, list, id, 1);
      else if (act === "del") confirmTwice(btn, "한 번 더 누르면 삭제", async () => { await B.deleteItem(col, id); toast("삭제했어요"); });
    } catch (err) { console.error(err); toast("저장하지 못했어요. 다시 해 주세요"); }
  }
  const tooFast = (key, sec) => {
    const last = Number(ls.get(key) || 0);
    return Date.now() - last < sec * 1000 ? Math.ceil((sec * 1000 - (Date.now() - last)) / 1000) : 0;
  };

  /* ---------- Q&A ---------- */
  const QCATS = C.qnaCategories && C.qnaCategories.length ? C.qnaCategories : ["기타"];
  const catOf = (x) => (QCATS.includes(x.cat) ? x.cat : QCATS[QCATS.length - 1]);
  let qCat = "전체";
  let qView = [];
  $("#qCat").innerHTML = QCATS.map((c) => `<option>${esc(c)}</option>`).join("");
  function renderQna() {
    const all = sortPosts(B.data.qna);
    $("#qnaCats").innerHTML = ["전체", ...QCATS]
      .map((c) => {
        const n = c === "전체" ? all.length : all.filter((x) => catOf(x) === c).length;
        return `<button type="button" class="qcat${c === qCat ? " on" : ""}" data-qcat="${esc(c)}">${esc(c)} <small>${n}</small></button>`;
      })
      .join("");
    qView = qCat === "전체" ? all : all.filter((x) => catOf(x) === qCat);
    $("#qnaList").innerHTML = qView.length
      ? qView
          .map((x) => `<article class="qa${x.pinned ? " pinned" : ""}" data-id="${esc(x.id)}">
        <div class="post-meta">${x.pinned ? '<span class="pin-badge">고정</span>' : ""}<span class="qa-cat">${esc(catOf(x))}</span>${x.name ? `<span>${esc(x.name)}</span>` : ""}<span>${dateTxt(x.at)}</span></div>
        <p class="qa-q"><b>Q.</b> ${esc(x.q)}</p>
        ${x.a ? `<p class="qa-a"><b>A.</b> ${esc(x.a)}</p>` : `<p class="qa-a wait">답변을 준비하고 있어요</p>`}
        ${admin ? `<div class="qa-admin">
          <textarea class="qa-ans" maxlength="500" rows="2" placeholder="답변 쓰기 (500자까지)">${esc(x.a || "")}</textarea>
          <div class="post-tools">
            <button type="button" class="btn-blue sm" data-act="answer">답변 저장</button>
            <select data-act="cat">${QCATS.map((c) => `<option${c === catOf(x) ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
            ${postTools(x)}
          </div></div>` : ""}
      </article>`)
          .join("")
      : `<p class="empty-msg">${qCat === "전체" ? "아직 질문이 없어요. 첫 질문을 남겨 주세요." : "이 분류에는 아직 질문이 없어요."}</p>`;
  }
  $("#qnaCats").addEventListener("click", (e) => {
    const b = e.target.closest("[data-qcat]");
    if (!b) return;
    qCat = b.dataset.qcat;
    renderQna();
  });
  $("#qnaList").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn || !admin) return;
    const id = btn.closest(".qa").dataset.id;
    if (btn.dataset.act === "answer") {
      const v = btn.closest(".qa").querySelector(".qa-ans").value.trim();
      try { await B.updateItem("qna", id, { a: v }); toast(v ? "답변을 저장했어요" : "답변을 지웠어요"); }
      catch (err) { console.error(err); toast("저장하지 못했어요. 다시 해 주세요"); }
      return;
    }
    postAct("qna", qView, id, btn.dataset.act, btn);
  });
  $("#qnaList").addEventListener("change", async (e) => {
    const s = e.target.closest("select[data-act=cat]");
    if (!s || !admin) return;
    try { await B.updateItem("qna", s.closest(".qa").dataset.id, { cat: s.value }); toast("분류를 바꿨어요"); }
    catch (err) { console.error(err); toast("저장하지 못했어요"); }
  });
  $("#qnaForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = (m) => { $("#qErr").textContent = m; $("#qErr").hidden = !m; };
    const q = $("#qText").value.trim();
    const name = $("#qName").value.trim();
    if (q.length < 5) return err("질문을 5자 이상 적어 주세요");
    const wait = tooFast("gatchi-bar-last-q", 30);
    if (wait) return err(`${wait}초 뒤에 다시 올릴 수 있어요`);
    err("");
    try {
      const r = await B.addItem("qna", { cat: $("#qCat").value, q, name, a: "", dev: DEV });
      if (!r.ok) return err(r.msg);
      ls.set("gatchi-bar-last-q", String(Date.now()));
      $("#qText").value = "";
      qCat = "전체";
      renderQna();
      toast("질문을 올렸어요. 답변이 달리면 여기서 볼 수 있어요");
    } catch (ex) { console.error(ex); err("올리지 못했어요. 다시 해 주세요"); }
  });

  /* ---------- 리뷰 ---------- */
  let rvView = [];
  let rvImg = "";
  function renderReviews() {
    rvView = sortPosts(B.data.reviews);
    $("#rvList").innerHTML = rvView.length
      ? rvView
          .map((x) => `<article class="rv${x.pinned ? " pinned" : ""}" data-id="${esc(x.id)}">
        <figure class="rv-ph">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : ""}</figure>
        <div class="rv-body">
          <div class="post-meta">${x.pinned ? '<span class="pin-badge">고정</span>' : ""}${x.name ? `<span>${esc(x.name)}</span>` : ""}<span>${dateTxt(x.at)}</span></div>
          <p class="rv-text">${esc(x.text)}</p>
          ${admin ? `<div class="post-tools">${postTools(x)}</div>` : ""}
        </div>
      </article>`)
          .join("")
      : `<p class="empty-msg">아직 리뷰가 없어요. 부스를 다녀왔다면 첫 리뷰를 남겨 주세요.</p>`;
  }
  $("#rvList").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn || !admin) return;
    postAct("reviews", rvView, btn.closest(".rv").dataset.id, btn.dataset.act, btn);
  });
  $("#rvFile").addEventListener("change", async () => {
    const f = $("#rvFile").files[0];
    if (!f) return;
    $("#rvPickTxt").textContent = "사진 준비 중…";
    try {
      rvImg = await shrink(f, 900);
      $("#rvPreview").src = rvImg;
      $("#rvPreview").hidden = false;
      $("#rvPickTxt").textContent = "다른 사진으로 바꾸기";
    } catch (err) {
      rvImg = "";
      $("#rvPreview").hidden = true;
      $("#rvPickTxt").textContent = "음료 사진 고르기";
      toast("사진을 읽지 못했어요. JPG나 PNG로 다시 골라 주세요");
    }
  });
  $("#rvForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = (m) => { $("#rvErr").textContent = m; $("#rvErr").hidden = !m; };
    const text = $("#rvText").value.trim();
    const name = $("#rvName").value.trim();
    if (!rvImg) return err("음료 사진을 골라 주세요");
    if (text.length < 2) return err("후기를 2자 이상 적어 주세요");
    const wait = tooFast("gatchi-bar-last-rv", 60);
    if (wait) return err(`${wait}초 뒤에 다시 올릴 수 있어요`);
    err("");
    $("#rvSubmit").disabled = true;
    try {
      const r = await B.addItem("reviews", { img: rvImg, text, name, dev: DEV });
      if (!r.ok) return err(r.msg);
      ls.set("gatchi-bar-last-rv", String(Date.now()));
      rvImg = "";
      $("#rvForm").reset();
      $("#rvPreview").hidden = true;
      $("#rvPickTxt").textContent = "음료 사진 고르기";
      toast("리뷰를 올렸어요. 고마워요!");
    } catch (ex) { console.error(ex); err("올리지 못했어요. 사진이 너무 크면 다른 사진으로 해 주세요"); }
    finally { $("#rvSubmit").disabled = false; }
  });

  /* ---------- 관리자 ---------- */
  const ADMIN_KEY = "gatchi-bar-admin";
  function setAdmin(on) {
    admin = on;
    document.body.classList.toggle("admin", on);
    $("#btnAdmin").textContent = on ? "관리자 나가기" : "관리자로 들어가기";
    $("#adminStrip").textContent = "관리자 모드 · 바텐더·영상·사진 칸 수정 · 접수 현황에서 예약 관리 · Q&A 답변 · 글 고정·순서·삭제";
    try { on ? sessionStorage.setItem(ADMIN_KEY, "1") : sessionStorage.removeItem(ADMIN_KEY); } catch (e) {}
    renderAll();
  }
  $("#btnAdmin").addEventListener("click", () => {
    if (admin) return setAdmin(false);
    $("#pw").value = "";
    $("#pwErr").hidden = true;
    $("#login").hidden = false;
    $("#pw").focus();
  });
  $("#loginCancel").addEventListener("click", () => ($("#login").hidden = true));
  $("#loginForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if ($("#pw").value === C.adminPassword) {
      $("#login").hidden = true;
      setAdmin(true);
      toast("관리자 모드예요");
    } else {
      $("#pwErr").hidden = false;
      $("#pw").select();
    }
  });

  /* ---------- 그리기 ---------- */
  const typing = () => {
    const a = document.activeElement;
    return a && (a.tagName === "INPUT" || a.tagName === "SELECT" || a.tagName === "TEXTAREA") && !a.closest(".modal") && !a.closest(".ops") && !a.closest(".ph-admin") && !a.closest(".ph-mine");
  };
  // 바뀐 게 없으면 다시 안 그림 (예약이 들어올 때 영상이 다시 로딩되지 않게)
  const memo = {};
  function once(key, sig, fn) {
    if (memo[key] === sig) return;
    memo[key] = sig;
    fn();
  }
  const assetSig = (keys) => keys.map((k) => (B.data.assets[k] || "").length + ":" + (B.data.assets[k] || "").slice(-24)).join("|");
  function renderAll(force) {
    if (typing() && !force) { pending = true; return; }
    pending = false;
    applyShift();
    const S = B.data.settings;
    const btKeys = S.bartenders.map((b) => "bt_" + b.id);
    once("bt", admin + btSort + JSON.stringify(S.bartenders) + JSON.stringify(B.data.votes.map((v) => v.id + v.bt)) + assetSig(btKeys), () => { renderBartenders(); renderFoot(); });
    once("mood", admin + assetSig(["mood1", "mood2", "mood3"]), renderMood);
    once("vid", JSON.stringify(S.videos), renderVideos);
    once("rec", admin + assetSig(C.recipes.map((r) => r.image)), renderRecipes);
    once("qna", admin + qCat + JSON.stringify(B.data.qna), renderQna);
    once("rv", admin + JSON.stringify(B.data.reviews.map((r) => [r.id, r.order, r.pinned, r.text, r.name, (r.img || "").length])), renderReviews);
    renderMine();
    renderTickets();
    renderNow();
    renderRounds();
    renderAdminBar();
    renderOps();
    renderLive();
    renderReserveText();
    if (document.activeElement !== $("#faqQ")) renderFaq();
    once("ph", admin + JSON.stringify(B.data.photos) + (admin ? JSON.stringify(Object.keys(B.data.rounds).map((k) => B.data.rounds[k].slots.map((x) => x && x.code))) : ""), renderPhotos);
    if (!$("#big").hidden) renderBig();
    if (!$("#award").hidden) renderAward();
  }
  let pending = false;
  document.addEventListener("focusout", () => setTimeout(() => { if (pending && !typing()) renderAll(); }, 300));

  // 데이터 불러오기
  document.body.classList.add("loading");
  await B.init();
  document.body.classList.remove("loading");
  try { if (sessionStorage.getItem(ADMIN_KEY) === "1") { admin = true; document.body.classList.add("admin"); $("#btnAdmin").textContent = "관리자 나가기"; $("#adminStrip").textContent = "관리자 모드 · 바텐더·영상·사진 칸 수정 · 접수 현황에서 예약 관리 · Q&A 답변 · 글 고정·순서·삭제"; } } catch (e) {}
  B.subscribe(() => renderAll());
  renderAll(true);

  // 1초마다: 예약 카운트다운 / 30초마다: 나머지
  let tickN = 0;
  setInterval(() => {
    tickN++;
    renderTickets();
    if (tickN % 30 === 0) {
      renderNow();
      renderLive();
      if (!typing()) { renderRounds(); renderOps(); }
      if (!$("#big").hidden) renderBig();
    }
  }, 1000);
})();
