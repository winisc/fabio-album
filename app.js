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
    $("count").textContent = `${n} ${n === 1 ? "Fabio adicionado" : "Fabios adicionados"} à coleção.`;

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
    st.style.cursor = "pointer";
    st.addEventListener("click", () => openInOrder(latest));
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
  // no celular (uma coluna) a lista vai do mais recente para o primeiro
  const mobile = matchMedia("(max-width: 760px)");
  mobile.addEventListener("change", () => renderGrid());

  // abre o visualizador na mesma ordem em que a grade aparece na tela
  function openInOrder(f) {
    const list = mobile.matches ? [...fabios].reverse() : fabios;
    openViewer(list, list.indexOf(f));
  }

  function renderGrid() {
    // o Fabio do dia (o mais recente) fica só no destaque do topo, fora da lista
    const list = fabios.slice(0, -1);
    visible = query ? list.filter((f) => norm(f.tema).includes(query)) : list;
    if (mobile.matches) visible = [...visible].reverse();
    const grid = $("grid");
    grid.replaceChildren();

    visible.forEach((f, i) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.className = "stick-btn";
      btn.setAttribute("aria-label", `Ver Fabio nº ${f.num}, ${f.tema}, em tamanho ampliado`);
      btn.append(stickerEl(f));
      btn.addEventListener("click", () => openViewer(visible, i));
      li.append(btn);
      grid.append(li);
    });

    const empty = $("empty");
    empty.hidden = visible.length > 0 || (!query && fabios.length > 0);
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
  let vFile = null; // imagem já baixada, para compartilhar o arquivo na hora do toque

  const slugify = (t) => norm(t).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const fileName = (f) => `fabio-${f.num}-${slugify(f.tema)}.jpg`;
  const linkTo = (f) => `${location.origin}${location.pathname}#fabio-${f.num}`;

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
    $("v-meta").textContent = `Fabio nº ${f.num}, ${fmtDate(f.data)}`;
    $("v-pos").textContent = vList.length > 1 ? `${vIdx + 1} de ${vList.length}` : "";
    $("v-prev").hidden = $("v-next").hidden = vList.length < 2;
    $("v-download").href = f.src;
    $("v-download").download = fileName(f);
    history.replaceState(null, "", `#fabio-${f.num}`);

    // baixa a imagem já, para o "Compartilhar" mandar o arquivo sem esperar
    vFile = null;
    if (canPoll && navigator.canShare) {
      fetch(f.src)
        .then((r) => r.blob())
        .then((b) => {
          const file = new File([b], fileName(f), { type: b.type || "image/jpeg" });
          if (vList[vIdx] === f && navigator.canShare({ files: [file] })) vFile = file;
        })
        .catch(() => {});
    }
  }

  let toastTimer;
  function toast(msg) {
    $("toast").textContent = msg;
    $("toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2200);
  }

  async function share() {
    const f = vList[vIdx];
    const title = `Fabio nº ${f.num}: ${f.tema}`;
    const url = linkTo(f);
    try {
      if (vFile) return await navigator.share({ files: [vFile], title, text: `${title}\n${url}` });
      if (navigator.share) return await navigator.share({ title, text: title, url });
      await navigator.clipboard.writeText(url);
      toast("Link copiado");
    } catch (e) {
      if (e.name !== "AbortError") toast("Não deu para compartilhar. Tente baixar a imagem.");
    }
  }

  $("v-prev").addEventListener("click", () => show(vIdx - 1));
  $("v-next").addEventListener("click", () => show(vIdx + 1));
  $("v-close").addEventListener("click", () => viewer.close());
  $("v-share").addEventListener("click", share);
  viewer.addEventListener("close", () => history.replaceState(null, "", location.pathname + location.search));
  viewer.addEventListener("click", (e) => {
    if (e.target === viewer || e.target === $("v-fig")) viewer.close();
  });
  viewer.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") show(vIdx - 1);
    if (e.key === "ArrowRight") show(vIdx + 1);
  });

  // arrastar o dedo para os lados: a figurinha acompanha o dedo e, ao soltar, troca de Fabio
  const vImg = $("v-img");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let drag = null; // { x, y, dx, horizontal }

  const setImg = (dx, animate) => {
    vImg.style.transition = animate ? "transform .2s ease-out, opacity .2s ease-out" : "none";
    vImg.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 35}deg)` : "";
    vImg.style.opacity = dx ? String(Math.max(0.35, 1 - Math.abs(dx) / 500)) : "";
  };

  $("v-fig").addEventListener("touchstart", (e) => {
    if (vList.length < 2 || e.touches.length > 1) return;
    drag = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, horizontal: null };
    setImg(0, false);
  }, { passive: true });

  $("v-fig").addEventListener("touchmove", (e) => {
    if (!drag) return;
    const dx = e.touches[0].clientX - drag.x;
    const dy = e.touches[0].clientY - drag.y;
    if (drag.horizontal === null && Math.hypot(dx, dy) > 8) drag.horizontal = Math.abs(dx) > Math.abs(dy);
    if (!drag.horizontal) return;
    drag.dx = dx;
    setImg(dx, false);
  }, { passive: true });

  const endDrag = () => {
    if (!drag) return;
    const { dx, horizontal } = drag;
    drag = null;
    if (!horizontal || Math.abs(dx) < 70) return setImg(0, true); // não passou do limite: volta
    const dir = dx < 0 ? 1 : -1; // arrastou para a esquerda = próximo
    if (reduceMotion.matches) {
      setImg(0, false);
      return show(vIdx + dir);
    }
    setImg(-dir * window.innerWidth, true); // sai pelo lado arrastado
    setTimeout(() => {
      show(vIdx + dir);
      setImg(dir * window.innerWidth * 0.6, false); // a próxima entra pelo outro lado
      vImg.getBoundingClientRect(); // aplica a posição antes de animar
      setImg(0, true);
    }, 200);
  };
  $("v-fig").addEventListener("touchend", endDrag, { passive: true });
  $("v-fig").addEventListener("touchcancel", endDrag, { passive: true });

  // link direto (…#fabio-3) abre aquele Fabio
  function openFromHash() {
    const m = location.hash.match(/^#fabio-(\d+)$/);
    const i = m ? Number(m[1]) - 1 : -1;
    if (fabios[i]) openInOrder(fabios[i]);
  }
  window.addEventListener("hashchange", openFromHash);

  // ---------- início ----------
  setData(window.FABIOS || { fabios: [] });
  openFromHash();
  nextPollAt = Date.now() + POLL_WAITING_MS; // a lista acabou de carregar com a página
  tick();
  setInterval(tick, 1000);
})();
