(() => {
  const input = document.getElementById("profile-birth-place");
  const list = document.getElementById("birthplace-options");
  // Keep the suggestions outside the scrollable form's layout.
  document.body.append(list);
  function positionList() {
    if (list.hidden) return;
    const rect = input.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop || 0;
    const bottom = top + (viewport?.height || window.innerHeight);
    const below = bottom - rect.bottom - 8;
    const above = rect.top - top - 8;
    const flip = below < 110 && above > below;
    list.style.width = rect.width + "px";
    list.style.left = rect.left + "px";
    list.style.maxHeight = Math.max(0, Math.min(110, flip ? above : below)) + "px";
    list.style.top = (flip ? rect.top - 4 - list.offsetHeight : rect.bottom + 4) + "px";
  }
  window.addEventListener("resize", positionList);
  window.visualViewport?.addEventListener("resize", positionList);
  window.visualViewport?.addEventListener("scroll", positionList);
  document.addEventListener("scroll", event => {
    if (event.target !== list) positionList();
  }, true);
  list.addEventListener("mousedown", event => event.preventDefault());
  const countries = new Intl.DisplayNames(["en"], {type: "region"});
  const names = new Map();
  const fold = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/['’\.]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  let data, selected, matches = [], active = -1;
  function load() {
    return data ||= fetch("birthplaces.gz").then(async response => {
      if (!response.ok) throw Error("City index unavailable");
      const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
      const {regions, rows} = await new Response(stream).json();
      for (const row of rows) {
        const [city, region, code, , , ascii] = row;
        if (!names.has(code)) names.set(code, countries.of(code));
        const state = regions[region] || "";
        row[5] = fold(city);
        row[6] = fold(ascii || city);
        row[7] = fold([state, region.split(".")[1], names.get(code), code,
          code === "US" ? "USA" : code === "GB" ? "UK" : ""].join(" "));
        row[8] = [...new Set([city, state, names.get(code)].filter(Boolean))].join(", ");
      }
      return rows;
    }).catch(error => { data = null; console.warn(error.message); return []; });
  }
  function close() {
    active = -1;
    list.hidden = true;
    list.replaceChildren();
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function choose(row) {
    input.value = row[8];
    selected = {latitude: row[3], longitude: row[4], countryCode: row[2].toLowerCase(),
      displayName: input.value, originalQuery: input.value};
    close();
  }
  window.birthplacePicker = {
    reset(location) { selected = location; close(); },
    coordinates(value) { return selected?.originalQuery === value ? selected : null; }
  };
  function search(rows, value) {
    const [city, ...parts] = value.split(",");
    const prefix = fold(city);
    const terms = fold(parts.join(" ")).split(" ").filter(Boolean);
    const found = [];
    if (prefix.length < 2) return found;
    for (const row of rows) {
      if (!row[5].startsWith(prefix) && !row[6].startsWith(prefix)) continue;
      if (!terms.every(term => (" " + row[7]).includes(" " + term))) continue;
      if (found.some(item => item[8] === row[8])) continue;
      found.push(row);
      if (found.length === 20) break;
    }
    return found;
  }
  let revision = 0;
  async function update() {
    const id = ++revision;
    close();
    if (input.value.trim().length < 2 || selected?.originalQuery === input.value) return;
    const rows = await load();
    if (id !== revision || document.activeElement !== input) return;
    matches = search(rows, input.value);
    if (!matches.length) return;
    matches.forEach((row, i) => {
      const option = document.createElement("div");
      option.id = "birthplace-option-" + i;
      option.setAttribute("role", "option");
      option.textContent = row[8];
      option.addEventListener("click", () => choose(row));
      list.append(option);
    });
    list.hidden = false;
    list.scrollTop = 0;
    positionList();
    input.setAttribute("aria-expanded", "true");
  }
  input.form.addEventListener("focusin", () => load(), {once:true});
  input.form.addEventListener("reset", () => window.birthplacePicker.reset());
  input.addEventListener("focus", update);
  input.addEventListener("input", () => { selected = null; update(); });
  input.addEventListener("blur", () => { revision++; setTimeout(() => {
    if (document.activeElement !== input) close();
  }, 150); });
  input.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      revision++;
      if (!list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
      return;
    }
    if (list.hidden) return;
    if (e.key === "Enter" && active >= 0) {
      e.preventDefault(); choose(matches[active]); return;
    }
    if (!["ArrowDown","ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const n = matches.length;
    active = e.key === "ArrowDown" ? (active + 1) % n : active <= 0 ? n - 1 : active - 1;
    Array.from(list.children).forEach((el,i) => el.setAttribute("aria-selected", i === active));
    const option = list.children[active];
    input.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({block:"nearest"});
  });
})();
