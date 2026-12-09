(() => {
  const data = window.FABIOS || { fabios: [] };
  const $ = (id) => document.getElementById(id);

  const fmtDate = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
  };
  const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();
  const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // inclinação fixa por figurinha, para parecer colada à mão (sempre a mesma em cada visita)
  const tilt = (n) => `${(((n * 37) % 7) - 3) * 0.55}deg`;

  // a lista já vem na ordem do álbum (a original primeiro, depois por data)
  const fabios = data.fabios.map((f, i) => ({ ...f, num: i + 1 }));

  // ---------- topo ----------
  $("count").textContent = `${fabios.length} ${fabios.length === 1 ? "figurinha colada" : "figurinhas coladas"}`;

  const latest = fabios.at(-1);
  if (latest) {
    const st = stickerEl(latest, isToday(latest.data) ? "Fabio de hoje" : "Último Fabio");
    st.style.cursor = "zoom-in";
    st.addEventListener("click", () => openViewer(fabios, fabios.length - 1));
    $("today").append(st);
  } else {
    $("today").innerHTML = '<p class="intro">Nenhum Fabio ainda. O primeiro sai às 10h.</p>';
  }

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
  let query = "";
  let visible = [];

  function render() {
    visible = query ? fabios.filter((f) => norm(f.tema).includes(query)) : fabios;
    const grid = $("grid");
    grid.replaceChildren();

    visible.forEach((f, i) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.className = "stick-btn";
      btn.setAttribute("aria-label", `Ver figurinha ${f.num}, ${f.tema}, em tamanho grande`);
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
        : "Ainda não tem nenhum Fabio. Gere um com python main.py --now, ou coloque fotos em output/ e rode python main.py --gallery.";
    }
  }

  $("search").addEventListener("input", (e) => {
    query = norm(e.target.value.trim());
    render();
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

  if (data.atualizado) $("foot").textContent = `Atualizado em ${fmtDate(data.atualizado)}.`;
  render();
})();
