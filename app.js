(() => {
  const $ = (id) => document.getElementById(id);

  // O job roda às 10h de Brasília (UTC-3; o Brasil não tem horário de verão desde 2019).
  const RELEASE_HOUR = 10;
  const BRT_OFFSET_H = -3;
  const POLL_WAITING_MS = 30_000; // esperando o Fabio do dia
  const POLL_IDLE_MS = 5 * 60_000; // no resto do tempo
  const canPoll = location.protocol !== "file:"; // aberto do disco não dá para buscar a lista de novo

  const fmtDate = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
  };
  const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // inclinação fixa por figurinha, para parecer colada à mão (sempre a mesma em cada visita)
  const tilt = (n) => `${(((n * 37) % 7) - 3) * 0.55}deg`;

  // relógio de Brasília
  const brt = (ms = Date.now()) => new Date(ms + BRT_OFFSET_H * 3600e3); // ler com getUTC*
  const todayBRT = () => brt().toISOString().slice(0, 10);
  const nextRelease = () => {
    const b = brt();
    let t = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate(), RELEASE_HOUR) - BRT_OFFSET_H * 3600e3;
    if (t <= Date.now()) t += 864e5;
    return t;
  };

  let raw = []; // lista como veio do servidor
  let fabios = []; // com número da figurinha
  let query = "";
  let visible = [];

  // ---------- dados ----------
  function setData(data) {
    raw = data.fabios || [];
    // a lista já vem na ordem do álbum (a original primeiro, depois por data)
    fabios = raw.map((f, i) => ({ ...f, num: i + 1 }));
    renderHeader();
    renderGrid();
    $("foot").textContent = data.atualizado ? `Atualizado em ${fmtDate(data.atualizado)}.` : "";
  }

  async function refresh() {
    if (!canPoll) return;
    try {
      const res = await fetch(`fabios.js?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const m = (await res.text()).match(/window\.FABIOS = ([\s\S]*);\s*$/);
      if (!m) return;
      const data = JSON.parse(m[1]);
      if (JSON.stringify(data.fabios) !== JSON.stringify(raw)) setData(data);
    } catch {
      // sem internet ou lista sendo publicada: tenta de novo no próximo ciclo
    }
  }

  // ---------- topo ----------
  const hasToday = () => fabios.length > 0 && fabios.at(-1).data.slice(0, 10) === todayBRT();

  function renderHeader() {
    const n = fabios.length;
    $("count").textContent = `${n} ${n === 1 ? "figurinha adicionada" : "figurinhas adicionadas"} à coleção.`;

    const latest = fabios.at(-1);
    const today = $("today");
    if (today.dataset.src === (latest?.src || "")) return; // nada novo: não refaz (nem repete a animação)
    today.dataset.src = latest?.src || "";
    today.replaceChildren();
    if (!latest) {
      today.innerHTML = '<p class="intro">Nenhum Fabio ainda. O primeiro sai às 10h.</p>';
      return;
    }
    const st = stickerEl(latest, hasToday() ? "Fabio de hoje" : "Último Fabio");
    st.style.cursor = "zoom-in";
    st.addEventListener("click", () => openViewer(fabios, fabios.length - 1));
    today.append(st);
  }

  // ---------- contador + atualização automática ----------
  let nextPollAt = 0;

  function tick() {
    const b = brt();
    const waiting = b.getUTCHours() >= RELEASE_HOUR && !hasToday();

    if (waiting) {
      $("next-label").textContent = "O Fabio de hoje está a caminho";
      $("next-time").textContent = "a página atualiza sozinha quando ele chegar";
      $("next-time").classList.add("waiting");
    } else {
      const s = Math.max(0, Math.floor((nextRelease() - Date.now()) / 1000));
      const hh = String(Math.floor(s / 3600)).padStart(2, "0");
      const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
      const ss = String(s % 60).padStart(2, "0");
      $("next-label").textContent = "Próximo Fabio em";
      $("next-time").textContent = `${hh}:${mm}:${ss}`;
      $("next-time").classList.remove("waiting");
    }

    if (Date.now() >= nextPollAt) {
      nextPollAt = Date.now() + (waiting ? POLL_WAITING_MS : POLL_IDLE_MS);
      refresh();
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh(); // voltou para a aba: confere na hora
  });

  // ---------- figurinha ----------
  function stickerEl(f, label) {
    const fig = document.createElement("figure");
    fig.className = "sticker";
    fig.style.setProperty("--tilt", tilt(f.num));
    fig.innerHTML = `
      <span class="sticker-num">${f.num}</span>
      ${label ? `<span class="today-label">${label}</span>` : ""}
      <img loading="lazy" alt="">
      <figcaption><strong></strong><time></time></figcaption>`;
    fig.querySelector("img").src = f.src;
    fig.querySelector("img").alt = `Fabio como ${f.tema}`;
    fig.querySelector("strong").textContent = f.tema;
    fig.querySelector("time").textContent = fmtDate(f.data);
    fig.querySelector("time").dateTime = f.data;
    return fig;
  }

  // ---------- grade ----------
  function renderGrid() {
    visible = query ? fabios.filter((f) => norm(f.tema).includes(query)) : fabios;
    const grid = $("grid");
    grid.replaceChildren();

    visible.forEach((f, i) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.className = "stick-btn";
      btn.setAttribute("aria-label", `Ver figurinha ${f.num}, ${f.tema}, em tamanho ampliado`);
      btn.append(stickerEl(f));
      btn.addEventListener("click", () => openViewer(visible, i));
      li.append(btn);
      grid.append(li);
    });

    const empty = $("empty");
    empty.hidden = visible.length > 0;
    if (!empty.hidden) {
      empty.textContent = query
        ? `Nenhum Fabio com "${$("search").value.trim()}" ainda. Tente outro tema.`
        : "Ainda não tem nenhuma figurinha na coleção. A primeira sai às 10h.";
    }
  }

  $("search").addEventListener("input", (e) => {
    query = norm(e.target.value.trim());
    renderGrid();
  });

  // ---------- visualizador ----------
  const viewer = $("viewer");
  let vList = [];
  let vIdx = 0;

  function openViewer(list, idx) {
    vList = list;
    show(idx);
    if (!viewer.open) viewer.showModal();
  }
  function show(idx) {
    vIdx = (idx + vList.length) % vList.length;
    const f = vList[vIdx];
    $("v-img").src = f.src;
    $("v-img").alt = `Fabio como ${f.tema}`;
    $("v-title").textContent = f.tema;
    $("v-meta").textContent = `Figurinha ${f.num}, ${fmtDate(f.data)}`;
    $("v-prev").hidden = $("v-next").hidden = vList.length < 2;
  }

  $("v-prev").addEventListener("click", () => show(vIdx - 1));
  $("v-next").addEventListener("click", () => show(vIdx + 1));
  $("v-close").addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", (e) => {
    if (e.target === viewer || e.target.tagName === "FIGURE") viewer.close();
  });
  viewer.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") show(vIdx - 1);
    if (e.key === "ArrowRight") show(vIdx + 1);
  });

  // ---------- início ----------
  setData(window.FABIOS || { fabios: [] });
  nextPollAt = Date.now() + POLL_WAITING_MS; // a lista acabou de carregar com a página
  tick();
  setInterval(tick, 1000);
})();
