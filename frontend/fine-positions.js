/* Observatory positions. Paths use a shared 24-unit grid. */
const finePositions = (() => {
  const paths = {
    conjunction: "M15 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0M13.25 10.75L21 3",
    opposition: "M10 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M21 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M9 14.5L15 9.5",
    square: "M4 4H20V20H4Z",
    trine: "M12 3L22 20H2Z",
    sextile: "M2 12H22M7 3.34L17 20.66M7 20.66L17 3.34",
    semisextile: "M3 19H21M5 5L12 19L19 5",
    quincunx: "M3 5H21M5 19L12 5L19 19",
    semisquare: "M20 4L4 20H20",
    sesquiquadrate: "M3 3H15V15H3Z M21 11L11 21H21",
    sun: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
    moon: "M9 2a10.2 10.2 0 0 1 0 20A12.4 12.4 0 0 0 9 2Z",
    mercury: "M6 2Q12 10 18 2 M17.5 11a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0 M12 16.5V23M8 20h8",
    venus: "M18.5 8.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0 M12 15v8M8 19h8",
    mars: "M16 14.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0 M14 10l7-7M14 3h7v7",
    jupiter: "M4 8C3 1 13 1 12 8Q11 13 4 16H21M17 3v19",
    saturn: "M7 2v15M3 6h8M7 15C10 5 21 8 16 16Q11 24 19 21",
    uranus: "M3 3q6 6 0 12M21 3q-6 6 0 12M6 9h12M12 3v13M15 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    neptune: "M4 4Q4 15 12 15T20 4M12 2v20M8 19h8M2 6l2-3 2 3M10 5l2-3 2 3M18 6l2-3 2 3",
    northnode: "M7 15a3 3 0 1 0 1 2.24C8 14 5 12 5 9a7 6 0 0 1 14 0c0 3-3 5-3 8.24A3 3 0 1 0 17 15",
    pluto: "M15 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M5 6a7 7 0 0 0 14 0M12 13v9M8 18h8",
    chiron: "M16 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 13V2M18 2l-6 5 6 5",
    ceres: "M5 9a7 7 0 1 1 7 7v6M8 19h8",
    pallas: "M12 2l6 7-6 6-6-6Z M12 15v7M8 19h8",
    juno: "M12 2v20M5 9h14M7 4l10 10M7 14L17 4M8 19h8",
    vesta: "M3 7l9 8 9-8M5 13l7 7 7-7M12 3q-5 6 0 8 5-2 0-8Z",
    Aries: "M5 11C-3 2 12-3 12 15V22M19 11C27 2 12-3 12 15",
    Taurus: "M3 3Q12 15 21 3M18.5 15.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0",
    Gemini: "M4 3q8 4 16 0M4 21q8-4 16 0M8 5v14M16 5v14",
    Cancer: "M3 10Q7 1 21 6M21 14Q17 23 3 18M10 10a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M21 14a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
    Leo: "M10 15a4 4 0 1 1-8 0 4 4 0 1 1 8 0M9 12C0-2 23-2 17 12Q11 25 22 19",
    Virgo: "M2 4q3 0 3 5v10M5 8q5-10 5 0v11M10 8q5-10 5 0v6q0 6 7 7M15 11C21 1 26 15 12 22",
    Libra: "M2 20h20M2 15h6a6 6 0 1 1 8 0h6",
    Scorpio: "M2 4q3 0 3 5v10M5 8q5-10 5 0v11M10 8q5-10 5 0v8q0 4 7 4M19 17l3 3-3 2",
    Sagittarius: "M3 21L21 3M12 3h9v9M4 11l9 9",
    Capricorn: "M2 5q4-6 6 13Q15-8 15 11C15 26 28 17 21 13Q16 11 10 22",
    Aquarius: "M2 11l5-5 4 4 5-5 5 4M2 19l5-5 4 4 5-5 5 4",
    Pisces: "M5 2q9 10 0 20M19 2q-9 10 0 20M3 12h18"
  };
  function icon(key) {
    if (!Object.hasOwn(paths, key)) return "";
    return '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[key] + '"/></svg>';
  }
  function longitudeCell(planet, longitude, tag = "td") {
    const cell = document.createElement(tag);
    cell.className = "col-longitude";
    const label = longitude.replace(/^(\d+°) (.+) (\d+′)\d+″/, "$2 $1$3");
    cell.textContent = label;
    cell.insertAdjacentHTML("afterbegin", icon(planet.sign));
    return cell.outerHTML;
  }
  function position(key, name, planet, longitude, house) {
    const number = document.createElement("td");
    number.className = "col-house";
    number.textContent = house;
    return '<tr data-point="' + key + '"><td class="col-planet">' + icon(key) + name + '</td>' + longitudeCell(planet, longitude) + number.outerHTML + '</tr>';
  };

  position.referenceCards = function (angles, houses, unknown, houseSystem) {
    function card(title, content) {
      const body = unknown
        ? '<p class="asteroid-hint">A birth time is needed to calculate ' + title.toLowerCase() + '.</p>'
        : content;
      return '<section class="fine-positions fine-' + title.toLowerCase() + '"><h3>' +
        (title === 'Houses' && houseSystem === 'equal' ? 'Equal houses' : title) + '</h3>' + body + '</section>';
    }
    if (unknown) return card("Houses") + card("Angles");
    function longitude(point, tag) {
      const value = point ? formatLongitude(point.degree, point.sign, false) : "—";
      return longitudeCell(point || {}, value, tag);
    }
    const rows = Array.from({length:12}, (_, i) => {
      const n = i + 1;
      return '<tr data-point="' + n + '"><td class="col-planet">' + n + '</td>' + longitude(houses[n]) + '</tr>';
    });
    const table = '<table class="chart-table"><thead><tr><th class="col-planet">House</th>' +
      '<th class="col-longitude">Longitude</th></tr></thead><tbody>' + rows.join("") + '</tbody></table>';
    const points = [
      ["ASC", angles.ascendant || houses[1]], ["2nd", houses[2]], ["3rd", houses[3]],
      ["MC", angles.midheaven || houses[10]], ["11th", houses[11]], ["12th", houses[12]]
    ];
    const summary = points.map(([label, point]) =>
      '<div data-point="' + (label === "ASC" ? "ascendant" : label === "MC" ? "midheaven" : parseInt(label, 10)) + '"><dt>' + label + '</dt>' +
      longitude(point, "dd") + '</div>'
    ).join("");
    return card("Houses", table) + card("Angles", '<dl>' + summary + '</dl>');
  };
  position.chatTargets = function (grid, ask) {
    const highlight = document.createElement("span");
    highlight.className = "placement-highlight";
    highlight.setAttribute("aria-hidden", "true");
    grid.append(highlight);
    const tip = document.createElement("span");
    tip.className = "placement-tip";
    tip.textContent = "you will ask about this in chat";
    tip.setAttribute("role", "tooltip");
    let timer;
    function clear() {
      clearTimeout(timer);
      tip.remove();
      highlight.classList.remove("active");
    }
    function track(row, hover) {
      clearTimeout(timer);
      tip.remove();
      const bounds = grid.getBoundingClientRect();
      const rect = row.getBoundingClientRect();
      const scale = bounds.width / grid.offsetWidth || 1;
      const x = (rect.left - bounds.left) / scale;
      const y = (rect.top - bounds.top) / scale;
      const w = rect.width / scale, h = rect.height / scale;
      const pad = row.matches(".aspect-link") ? 0 : 3;
      const rightInset = row.closest(".fine-angles") ? w * 0.05 : 0;
      Object.assign(highlight.style, {
        transform: "translate(" + (x - pad) + "px," + y + "px)",
        width: w + 2 * pad - rightInset + "px", height: h + "px",
      });
      if (!highlight.classList.contains("active")) {
        void highlight.offsetWidth;
        highlight.classList.add("active");
      }
      if (!hover) return;
      timer = setTimeout(() => {
        if (!row.isConnected || !row.matches(":hover")) return;
        grid.append(tip);
        tip.style.left = Math.max(0, Math.min(grid.clientWidth - tip.offsetWidth,
          x + (w - tip.offsetWidth) / 2)) + "px";
        const top = y - tip.offsetHeight - 6;
        const viewport = grid.closest("#chart-table-details, .aspect-scroll");
        const header = grid.querySelector("thead th");
        const edge = header?.getBoundingClientRect().bottom ?? viewport.getBoundingClientRect().top;
        tip.style.top = (top >= edge - bounds.top
          ? top : y + h + 6) + "px";
      }, 1000);
    }
    grid.addEventListener("pointerleave", clear);
    grid.addEventListener("pointerover", event => {
      if (!event.target.closest("[data-chat-target]")) clear();
    });
    return function bind(row, query, button) {
      row.dataset.chatTarget = "";
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "placement-ask";
        button.setAttribute("aria-label", query);
        row.firstElementChild.append(button);
      }
      row.addEventListener("pointerenter", e => track(row, e.pointerType !== "touch"));
      row.addEventListener("pointerleave", () => {
        clearTimeout(timer);
        tip.remove();
      });
      button.addEventListener("focus", () => { if (button.matches(":focus-visible")) track(row, false); });
      button.addEventListener("blur", clear);
      button.addEventListener("click", () => { clear(); ask(query); });
      button.addEventListener("keydown", e => { if (e.key === "Escape") clear(); });
    };
  };
  position.enableChat = function (grid, planets, houses, angles, unknown, ask) {
    const bind = position.chatTargets(grid, ask);
    for (const row of grid.querySelectorAll("[data-point]")) {
      const key = row.dataset.point;
      const isHouse = /^\d+$/.test(key);
      const point = isHouse ? houses[key] : angles[key] || planets[key];
      if (!point || point.displayOnly) continue;
      const name = isHouse ? "house " + key : chartLabel(key);
      const sign = point.sign ? " in " + point.sign : "";
      const house = !unknown && planets[key] && point.house ? " in house " + point.house : "";
      const query = isHouse ? "Interpret house " + key + (point.sign ? " with " + point.sign + " on the cusp" : "") + " in my chart."
        : "Interpret my " + name + sign + house + ".";
      bind(row, query);
    }
  };
  position.icon = icon;
  return position;
})();
