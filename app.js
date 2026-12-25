// Animaciones y gráficos de la web de presentación. Sin dependencias.
"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const DATA = window.EIGEN;
  const CLIMATES = ["Calma", "Transición", "Frágil", "Ruptura"];
  const FIELDS = [
    [63, 191, 95],
    [251, 191, 51],
    [241, 138, 89],
    [233, 89, 90],
  ];
  const FIELD_INK = "#0b0b0b";
  const DISPLAY = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const MONTHS = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
  ];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (x) => {
    const t = clamp(x);
    return t * t * (3 - 2 * t);
  };
  const percent = (x) => `${Math.round(x)}\u00a0%`;

  /** Color de fondo para un clima entre 0 (calma) y 3 (ruptura). */
  function field(level) {
    const i = Math.min(2, Math.floor(level));
    const mix = FIELDS[i].map((c, k) => Math.round(lerp(c, FIELDS[i + 1][k], level - i)));
    return `rgb(${mix.join(" ")})`;
  }

  /** Números repetibles: el dibujo es el mismo en cada visita. */
  function random(seed) {
    let s = seed;
    return () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  }

  // Reloj común: solo trabaja con lo que está a la vista ------------------

  const scenes = [];
  let paused = reduced;
  let clock = 0;
  let last = 0;
  let running = 0;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!paused) clock += dt;
    const visible = scenes.filter((s) => s.visible);
    for (const s of visible) s.draw(clock, dt);
    running = visible.length ? requestAnimationFrame(frame) : 0;
  }

  function wake() {
    if (running) return;
    last = performance.now();
    running = requestAnimationFrame(frame);
  }

  function scene(element, draw) {
    const s = { visible: false, draw };
    scenes.push(s);
    new IntersectionObserver(([entry]) => {
      s.visible = entry.isIntersecting;
      if (s.visible) wake();
    }).observe(element);
  }

  /** Acerca un valor a su destino con suavidad; sin movimiento, de un salto. */
  const approach = (value, target, dt, speed) =>
    reduced ? target : value + (target - value) * (1 - Math.exp(-dt * speed));

  function onceVisible(element, action) {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        action();
      },
      { threshold: 0.35 },
    );
    observer.observe(element);
  }

  /** Lienzo nítido que sigue el tamaño de su caja. */
  function surface(canvas) {
    const ctx = canvas.getContext("2d");
    const box = { w: 0, h: 0 };
    const fit = () => {
      const ratio = Math.min(2, devicePixelRatio || 1);
      box.w = canvas.clientWidth;
      box.h = canvas.clientHeight;
      canvas.width = Math.round(box.w * ratio);
      canvas.height = Math.round(box.h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    new ResizeObserver(() => {
      fit();
      wake();
    }).observe(canvas);
    fit();
    return { ctx, box };
  }

  // Hilos: cada uno a su aire o todos a la vez ----------------------------

  const makeThreads = (count, seed) => {
    const r = random(seed);
    return Array.from({ length: count }, (_, i) => ({
      base: (i + 0.5) / count,
      f1: 3 + r() * 6,
      f2: 9 + r() * 10,
      v1: (0.35 + r() * 0.6) * (r() < 0.5 ? -1 : 1),
      v2: (0.5 + r() * 0.9) * (r() < 0.5 ? -1 : 1),
      p1: r() * 6.28,
      p2: r() * 6.28,
      joins: r(),
    }));
  };

  const own = (k, x, t) =>
    0.62 * Math.sin(x * k.f1 + t * k.v1 + k.p1) + 0.38 * Math.sin(x * k.f2 + t * k.v2 + k.p2);

  const shared = (x, t) =>
    0.5 * Math.sin(x * 6 + t * 0.9) +
    0.3 * Math.sin(x * 14.5 + t * 1.6 + 1) +
    0.2 * Math.sin(x * 31 + t * 2.4 + 2);

  function drawThreads(ctx, box, threads, t, sync, alpha, right = 0) {
    const { w, h } = box;
    const step = Math.max(4, w / 260);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = FIELD_INK;
    ctx.globalAlpha = alpha;
    for (const k of threads) {
      // Se van sumando de una en una, no todas de golpe.
      const s = smooth(sync * 1.7 - 0.7 * k.joins);
      const centre = lerp(h * lerp(0.08, 0.92, k.base), h * lerp(0.32, 0.68, k.base), s);
      ctx.beginPath();
      for (let x = 0; x <= w - right + step; x += step) {
        const u = (x / w) * Math.min(1, w / 900 + 0.25);
        const y = centre + h * lerp(0.05 * own(k, u, t), 0.29 * shared(u, t), s);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(Math.min(x, w - right), y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Portada ---------------------------------------------------------------

  function hero() {
    const section = $(".hero");
    const slider = $("#tension");
    const text = $("#tension-text");
    const { ctx, box } = surface($("#hero-threads"));
    const threads = makeThreads(21, 4711);
    const messages = [
      "Cada línea es una inversión distinta. En calma, cada una va a su aire.",
      "La tensión sube: algunas empiezan a moverse juntas.",
      "Casi todas van ya en la misma dirección.",
      "Todas a la vez. Repartir el dinero protege mucho menos.",
    ];
    let level = 0;
    let shown = 0;
    // Al llegar, la tensión sube y baja una vez para enseñar qué hace el mando.
    let demo = !reduced;
    let demoTime = 0;

    const stop = () => {
      demo = false;
    };
    const sync = () => {
      const step = Math.min(3, Math.floor((slider.value / 100) * 4));
      slider.setAttribute("aria-valuetext", CLIMATES[step]);
      if (step === shown) return;
      shown = step;
      text.textContent = messages[step];
    };
    slider.addEventListener("pointerdown", stop);
    slider.addEventListener("keydown", stop);
    slider.addEventListener("input", () => {
      stop();
      sync();
    });
    sync();

    scene(section, (t, dt) => {
      if (demo && !paused) {
        demoTime += dt;
        const up = smooth((demoTime - 1.5) / 4);
        const down = smooth((demoTime - 7) / 3.5);
        slider.value = Math.round(100 * (up - 0.94 * down));
        sync();
        if (demoTime > 10.5) stop();
      }
      level = approach(level, slider.value / 100, dt, 7);
      section.style.setProperty("--field", field(level * 3));
      ctx.clearRect(0, 0, box.w, box.h);
      drawThreads(ctx, box, threads, t, level, 0.8);
    });
  }

  // Cestas ----------------------------------------------------------------

  function baskets() {
    const NS = "http://www.w3.org/2000/svg";
    const figure = $("#baskets");
    const rope = $("#basket-rope");
    const text = $("#baskets-text");
    const buttons = $$("[data-baskets]");
    const count = 5;
    const TOP = 20;
    const FLOOR = 350;
    const BOWL = 58; // del final de la cuerda al fondo de la cesta
    const REST = [120, 152, 104, 138, 116];

    const list = REST.map((rest, i) => {
      const group = document.createElementNS(NS, "g");
      group.setAttribute("class", "basket");
      const part = (tag, name, attributes) => {
        const node = document.createElementNS(NS, tag);
        node.setAttribute("class", name);
        for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
        return node;
      };
      const string = part("line", "string", { x1: 0, y1: 0, x2: 0, y2: rest });
      const body = document.createElementNS(NS, "g");
      body.append(
        part("path", "handle", { d: "M-32 26 Q0 -26 32 26" }),
        part("ellipse", "egg", { cx: -14, cy: 21, rx: 10, ry: 13, transform: "rotate(-14 -14 21)" }),
        part("ellipse", "egg", { cx: 14, cy: 21, rx: 10, ry: 13, transform: "rotate(12 14 21)" }),
        part("ellipse", "egg", { cx: 0, cy: 18, rx: 10, ry: 13 }),
        part("path", "bowl", { d: "M-38 25 H38 L28 54 Q27 58 22 58 H-22 Q-27 58 -28 54 Z" }),
        part("path", "weave", { d: "M-34 36 H34 M-31 46 H31" }),
      );
      group.append(string, body);
      $("#basket-list").append(group);
      return { group, string, body, x: 80 + i * 110, rest, phase: i * 1.3 };
    });

    let target = 0;
    let crisis = 0;
    // Orden en que caen en un día normal, para que no parezca una fila de fichas.
    const turn = [2, 0, 3, 1, 4];
    const CYCLE = 3.4;

    for (const button of buttons) {
      button.addEventListener("click", () => {
        target = Number(button.dataset.baskets);
        for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
        text.textContent = target
          ? "Atadas por la misma cuerda, se caen las cinco."
          : "Se cae una cesta. Las otras cuatro aguantan.";
        wake();
      });
    }

    scene(figure, (t, dt) => {
      crisis = approach(crisis, target, dt, target ? 5 : 3);
      figure.style.setProperty("--field", field(crisis * 3));
      const lowest = FLOOR - TOP - BOWL;
      const now = (t + 0.9) / CYCLE;
      const points = list.map((b, i) => {
        const k = (now - turn.indexOf(i) + count * 1000) % count;
        // Cae rápido, se queda abajo y vuelve despacio.
        const fall = k < 1 ? smooth(k / 0.14) * (1 - smooth((k - 0.62) / 0.38)) : 0;
        const length = lerp(lerp(b.rest, lowest - 6, fall), lowest - 6, crisis);
        const swing = 3.4 * Math.sin(t * (1.1 + i * 0.13) + b.phase) * (1 - fall * 0.7);
        const angle = lerp(swing, 1.1 * Math.sin(t * 1.4), crisis);
        b.group.setAttribute("transform", `translate(${b.x} ${TOP}) rotate(${angle.toFixed(2)})`);
        b.string.setAttribute("y2", length.toFixed(1));
        b.body.setAttribute("transform", `translate(0 ${length.toFixed(1)})`);
        const a = (angle * Math.PI) / 180;
        return [b.x - Math.sin(a) * length, TOP + Math.cos(a) * length];
      });
      rope.style.opacity = crisis.toFixed(2);
      rope.setAttribute(
        "d",
        points
          .map(([x, y], i) => {
            if (i === 0) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
            const [px, py] = points[i - 1];
            return `Q${((x + px) / 2).toFixed(1)} ${((y + py) / 2 + 26).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(" "),
      );
    });
  }

  // Barras que crecen al verse ---------------------------------------------

  function grow(element) {
    if (reduced) return;
    element.style.setProperty("--fill", "0");
    onceVisible(element, () => element.style.setProperty("--fill", "1"));
  }

  function meters() {
    for (const value of $$("[data-coupling]")) {
      const share = DATA.coupling[value.dataset.coupling] * 100;
      value.textContent = percent(share);
      value.parentElement.style.setProperty("--value", `${share}%`);
    }
    grow($("#meters"));
    for (const cell of $$("#bars td, #results td")) {
      cell.style.setProperty("--value", cell.dataset.value);
    }
    grow($("#bars"));
    grow($("#results"));
  }

  // Los cuatro climas -------------------------------------------------------

  function climates() {
    if (reduced) return;
    document.documentElement.classList.add("is-live");
    const track = $("#climates-track");
    const stage = $("#climates-stage");
    const articles = $$("[data-climate]");
    const steps = $$("[data-goto]");
    const { ctx, box } = surface($("#climate-threads"));
    const threads = makeThreads(21, 977);
    // Cuánto se mueven, cuánto van juntas y si los bonos compensan (-) o acompañan (+).
    const LOOK = [
      { size: 0.1, sync: 0, bonds: -0.9 },
      { size: 0.17, sync: 0.42, bonds: -0.7 },
      { size: 0.33, sync: 0.85, bonds: -0.8 },
      { size: 0.33, sync: 1, bonds: 0.92 },
    ];
    let active = 0;
    let level = 0;

    const progress = () => {
      const rect = track.getBoundingClientRect();
      return clamp(-rect.top / (rect.height - innerHeight)) * 4;
    };

    const activate = (index) => {
      if (index === active) return;
      active = index;
      articles.forEach((a, i) => a.classList.toggle("is-active", i === index));
      steps.forEach((s, i) => {
        if (i === index) s.setAttribute("aria-current", "step");
        else s.removeAttribute("aria-current");
      });
    };

    for (const step of steps) {
      step.addEventListener("click", () => {
        const rect = track.getBoundingClientRect();
        const share = (Number(step.dataset.goto) + 0.5) / 4;
        scrollTo({ top: scrollY + rect.top + share * (rect.height - innerHeight) });
      });
    }

    const label = (name, y) => {
      ctx.fillStyle = FIELD_INK;
      ctx.textBaseline = "middle";
      ctx.font = `650 16px ${DISPLAY}`;
      ctx.fillText(name, box.w - 62, y);
    };

    scene(stage, (t, dt) => {
      const index = Math.min(3, Math.floor(progress()));
      activate(index);
      level = approach(level, index, dt, 5);
      stage.style.setProperty("--field", field(level));

      const i = Math.min(2, Math.floor(level));
      const mix = (key) => lerp(LOOK[i][key], LOOK[i + 1][key], level - i);
      const [size, sync, bonds] = [mix("size"), mix("sync"), mix("bonds")];
      const { w, h } = box;
      const RIGHT = 74;
      ctx.clearRect(0, 0, w, h);
      drawThreads(ctx, box, threads, t, sync, 0.22, RIGHT);

      const step = Math.max(3, w / 320);
      const scale = Math.min(1, w / 900 + 0.25);
      const stock = (x) => h * (0.5 - size * shared((x / w) * scale, t * 1.1));
      const bond = (x) =>
        h * (0.5 - size * bonds * shared((x / w) * scale, t * 1.1)) + (bonds > 0 ? 14 * bonds : 0);
      const ends = [stock, bond].map((line, k) => {
        ctx.beginPath();
        for (let x = 0; x <= w - RIGHT; x += step) {
          if (x === 0) ctx.moveTo(x, line(x));
          else ctx.lineTo(x, line(x));
        }
        ctx.lineTo(w - RIGHT, line(w - RIGHT));
        ctx.lineWidth = 5;
        ctx.lineJoin = "round";
        ctx.strokeStyle = k === 0 ? FIELD_INK : "#ffffff";
        ctx.stroke();
        return line(w - RIGHT);
      });
      // Los nombres no se pisan aunque las líneas vayan juntas.
      const gap = Math.max(0, 22 - Math.abs(ends[0] - ends[1])) / 2;
      const up = ends[0] <= ends[1] ? -1 : 1;
      label("Bolsa", clamp(ends[0] + up * gap, 12, h - 12));
      label("Bonos", clamp(ends[1] - up * gap, 12, h - 12));
    });
  }

  // Historia ----------------------------------------------------------------

  /** Etiqueta junto al cursor, sin salirse de la caja. */
  function place(tip, cursor, box, ratio) {
    tip.hidden = cursor.hidden = false;
    const x = ratio * box.clientWidth;
    cursor.style.left = `${x}px`;
    const room = box.clientWidth - tip.offsetWidth;
    const left = x + 12 > room ? x - tip.offsetWidth - 12 : x + 12;
    tip.style.left = `${clamp(left, 0, Math.max(0, room))}px`;
  }

  function fillTip(tip, value, detail) {
    const strong = document.createElement("strong");
    strong.textContent = value;
    tip.replaceChildren(strong, detail);
  }

  function history() {
    const NS = "http://www.w3.org/2000/svg";
    const codes = [...DATA.months.regime].map(Number);
    const [startYear, startMonth] = DATA.months.start.split("-").map(Number);
    const yearOf = (i) => startYear + Math.floor((startMonth - 1 + i) / 12);
    const firstOf = (year) => (year - startYear) * 12 - (startMonth - 1);
    const svg = $("#lane-svg");
    const plot = $("#lane-plot");
    svg.setAttribute("viewBox", `0 0 ${codes.length} 4`);

    const rect = (x, lane, width, name) => {
      const node = document.createElementNS(NS, "rect");
      node.setAttribute("x", x);
      node.setAttribute("y", 3 - lane + 0.12);
      node.setAttribute("width", width);
      node.setAttribute("height", 0.76);
      node.setAttribute("class", name);
      svg.append(node);
      return node;
    };
    for (let lane = 0; lane < 4; lane++) rect(0, lane, codes.length, "rule");

    // Meses seguidos del mismo clima y del mismo año forman una sola marca.
    const runs = [];
    for (let i = 0; i < codes.length; ) {
      let end = i + 1;
      while (end < codes.length && codes[end] === codes[i] && yearOf(end) === yearOf(i)) end++;
      const node = rect(i, codes[i], end - i + (codes[end] === codes[i] ? 0.05 : 0), "run");
      node.dataset.lane = codes[i];
      runs.push({ node, year: yearOf(i) });
      i = end;
    }

    const axis = $("#lane-axis");
    const every = innerWidth < 600 ? 10 : 5;
    for (let year = 2005; year <= 2025; year += every) {
      const tick = document.createElement("span");
      tick.textContent = year;
      tick.style.left = `${(firstOf(year) / codes.length) * 100}%`;
      axis.append(tick);
    }

    const share = (year, lane) => {
      const days = DATA.years[year];
      return (days[lane] / days.reduce((a, b) => a + b, 0)) * 100;
    };
    const messages = {
      "": "Los tramos largos de calma se rompen de golpe. Pulsa un año para verlo de cerca.",
      2008: `La crisis financiera. El mercado estuvo frágil el ${percent(share(2008, 2))} de los días.`,
      2017: "Un año entero en calma: ni un solo día de bolsa en otro clima.",
      2020: `La pandemia. El ${percent(share(2020, 2))} de los días fueron frágiles.`,
      2022: `La bolsa y los bonos cayeron juntos. Hubo ruptura el ${percent(share(2022, 3))} de los días, más que en ningún otro año.`,
    };
    const buttons = $$("[data-year]");
    for (const button of buttons) {
      button.addEventListener("click", () => {
        const { year } = button.dataset;
        for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
        for (const r of runs) r.node.classList.toggle("is-dim", year !== "" && r.year !== +year);
        $("#history-text").textContent = messages[year];
      });
    }

    const tip = $("#lane-tip");
    const cursor = $("#lane-cursor");
    const hide = () => {
      tip.hidden = cursor.hidden = true;
    };
    plot.addEventListener("pointermove", (event) => {
      const box = plot.getBoundingClientRect();
      const i = Math.floor(clamp((event.clientX - box.left) / box.width, 0, 0.9999) * codes.length);
      fillTip(tip, CLIMATES[codes[i]], `${MONTHS[(startMonth - 1 + i) % 12]} de ${yearOf(i)}`);
      place(tip, cursor, plot, (i + 0.5) / codes.length);
    });
    plot.addEventListener("pointerleave", hide);

    const body = $("#year-table tbody");
    for (const year of Object.keys(DATA.years)) {
      const row = body.insertRow();
      const head = document.createElement("th");
      head.scope = "row";
      head.textContent = year;
      row.append(head);
      for (let lane = 0; lane < 4; lane++) row.insertCell().textContent = percent(share(year, lane));
    }

    if (!reduced) {
      svg.classList.add("will-draw");
      onceVisible(plot, () => svg.classList.add("is-drawn"));
    }
  }

  // Del ruido al aviso --------------------------------------------------------

  function flow() {
    const canvas = $("#flow");
    const { ctx, box } = surface(canvas);
    const threads = makeThreads(DATA.channels, 31);
    const kept = new Map([
      [4, -0.42],
      [12, -0.14],
      [20, 0.14],
      [28, 0.42],
    ]);
    const outputs = [
      ["1 semana", -0.6],
      ["1 mes", 0],
      ["1 trimestre", 0.6],
    ];
    const GATE = 0.29;
    const NODE = 0.62;
    let ink = "";
    let plane = "";
    const theme = () => {
      const style = getComputedStyle(document.documentElement);
      ink = style.getPropertyValue("--ink").trim();
      plane = style.getPropertyValue("--plane").trim();
      wake();
    };
    theme();
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", theme);

    scene(canvas, (t) => {
      const { w, h } = box;
      const small = w < 600;
      const END = small ? 0.76 : 0.87;
      const X = (u) => u * w;
      const Y = (v) => h / 2 + v * h * 0.46;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = ctx.fillStyle = ink;
      ctx.lineJoin = "round";

      const noisy = (k, u) =>
        lerp(-1, 1, k.base) * 0.92 +
        0.05 * Math.sin(u * 170 + t * 5 * k.v2 + k.p1) +
        0.06 * Math.sin(u * 71 - t * 3 * k.v1 + k.p2);
      const clean = (k, lane, u) => {
        const wave = lane + 0.07 * Math.sin(u * 22 - t * 1.6 + k.p1);
        return lerp(wave, 0, smooth((u - 0.45) / (NODE - 0.45)));
      };

      threads.forEach((k, i) => {
        const lane = kept.get(i);
        ctx.lineWidth = lane === undefined ? 1 : 1.75;
        ctx.globalAlpha = lane === undefined ? 0.45 : 1;
        ctx.beginPath();
        for (let u = 0; u <= GATE; u += 0.004) {
          if (u === 0) ctx.moveTo(X(u), Y(noisy(k, u)));
          else ctx.lineTo(X(u), Y(noisy(k, u)));
        }
        ctx.stroke();
        if (lane === undefined) return;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(X(GATE), Y(noisy(k, GATE)));
        for (let u = GATE; u <= NODE; u += 0.006) {
          const join = smooth((u - GATE) / 0.07);
          ctx.lineTo(X(u), Y(lerp(noisy(k, GATE), clean(k, lane, u), join)));
        }
        ctx.lineTo(X(NODE), Y(0));
        ctx.stroke();
        // Un punto recorre cada línea limpia.
        const u = lerp(GATE + 0.07, NODE, (t * 0.22 + i / 33) % 1);
        ctx.beginPath();
        ctx.arc(X(u), Y(clean(k, lane, u)), small ? 3.5 : 5, 0, 7);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      const branch = (v, u) => v * smooth((u - NODE) / (END - NODE));
      ctx.lineWidth = 2.5;
      ctx.font = `600 ${small ? 13 : 17}px ${DISPLAY}`;
      ctx.textBaseline = "middle";
      outputs.forEach(([name, v], i) => {
        ctx.beginPath();
        for (let u = NODE; u <= END; u += 0.006) ctx.lineTo(X(u), Y(branch(v, u)));
        ctx.stroke();
        const u = lerp(NODE, END, (t * 0.3 + i / 3) % 1);
        ctx.beginPath();
        ctx.arc(X(u), Y(branch(v, u)), small ? 3.5 : 5, 0, 7);
        ctx.fill();
        ctx.fillText(name, X(END) + 10, Y(v));
      });

      // El filtro
      ctx.fillRect(X(GATE) - 2, Y(-1), 4, Y(1) - Y(-1));
      // La inteligencia artificial, que late despacio
      const radius = (small ? 13 : 24) * (1 + 0.06 * Math.sin(t * 2.2));
      ctx.beginPath();
      ctx.arc(X(NODE), Y(0), radius, 0, 7);
      ctx.fill();
      ctx.fillStyle = plane;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + t * 0.5;
        ctx.beginPath();
        ctx.arc(X(NODE) + Math.cos(a) * radius * 0.55, Y(0) + Math.sin(a) * radius * 0.55, radius * 0.12, 0, 7);
        ctx.fill();
      }
    });
  }

  // Revivir una crisis ----------------------------------------------------------

  function replay() {
    const line = $("#replay-line");
    const svg = $("#replay-svg");
    const plot = $("#replay-plot");
    const tip = $("#replay-tip");
    const cursor = $("#replay-cursor");
    const buttons = $$("[data-crisis]");
    const FLOOR = 0.4; // el eje llega al -40 %
    let current = "gfc";

    const monthOf = (iso) => {
      const [year, month] = iso.split("-").map(Number);
      return `${MONTHS[month - 1]} de ${year}`;
    };
    // El primer punto es el máximo previo: ahí la pérdida es cero.
    const series = (id) => {
      const { start, dates, path } = DATA.replay[id];
      return { dates: [start, ...dates], path: [0, ...path] };
    };

    const draw = () => {
      const { dates, path } = series(current);
      line.setAttribute(
        "d",
        path
          .map((value, i) => {
            const x = (i / (path.length - 1)) * 100;
            const y = (-value / FLOOR) * 40;
            return `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
          })
          .join(""),
      );
      $("#replay-from").textContent = monthOf(dates[0]);
      $("#replay-to").textContent = monthOf(dates[dates.length - 1]);
    };

    const reveal = () => {
      if (reduced) return;
      svg.classList.remove("is-drawn");
      svg.classList.add("will-draw");
      svg.getBoundingClientRect(); // aplica el estado inicial antes de animar
      svg.classList.add("is-drawn");
    };

    for (const button of buttons) {
      button.addEventListener("click", () => {
        current = button.dataset.crisis;
        for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
        const { start, end, drawdown } = DATA.replay[current];
        $("#replay-text").textContent =
          `Entre ${monthOf(start)} y ${monthOf(end)}, esa misma cartera habría perdido hasta un ${percent(drawdown * 100)}.`;
        tip.hidden = cursor.hidden = true;
        draw();
        reveal();
      });
    }

    plot.addEventListener("pointermove", (event) => {
      const { dates, path } = series(current);
      const box = plot.getBoundingClientRect();
      const i = Math.round(clamp((event.clientX - box.left) / box.width) * (path.length - 1));
      const [year, month, day] = dates[i].split("-").map(Number);
      const value = path[i] * 100;
      const sign = value <= -0.05 ? "−" : value >= 0.05 ? "+" : "";
      fillTip(
        tip,
        `${sign}${Math.abs(value).toFixed(1).replace(".", ",")}\u00a0%`,
        `${day} de ${MONTHS[month - 1]} de ${year}`,
      );
      place(tip, cursor, plot, i / (path.length - 1));
    });
    plot.addEventListener("pointerleave", () => {
      tip.hidden = cursor.hidden = true;
    });

    draw();
    if (!reduced) {
      svg.classList.add("will-draw");
      onceVisible(plot, reveal);
    }
  }

  // Un desplome mañana no cambia el hoy --------------------------------------------

  function shock() {
    const figure = $("#shock-figure");
    const button = $("#shock");
    const future = $("#shock-future");
    const result = $("#shock-result");
    const r = random(2024);
    const TODAY = 450;
    let y = 120;
    const past = Array.from({ length: 46 }, (_, i) => {
      y = clamp(y + (r() - 0.52) * 26, 50, 150);
      return [i * 10, y];
    });
    const [, today] = past[past.length - 1];
    $("#shock-past").setAttribute("d", `M${past.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L")}`);

    let depth = 0;
    let target = 0;
    scene(figure, (_, dt) => {
      depth = approach(depth, target, dt, 9);
      const end = depth < 0.004 ? "" : `M${TODAY} ${today}L${lerp(TODAY, 520, depth)} ${lerp(today, 246, depth)}`;
      future.setAttribute("d", end);
    });

    button.addEventListener("click", () => {
      target = 1 - target;
      figure.classList.toggle("is-shocked", target === 1);
      result.textContent = target ? "0,0000000" : "Pulsa el botón";
      button.textContent = target ? "Quitar el desplome" : "Provocar un desplome mañana";
      wake();
    });
  }

  // Vídeo ---------------------------------------------------------------------------

  /** El botón grande sustituye a los controles hasta que se pulsa. Sin JavaScript, quedan los controles. */
  function clip() {
    const video = $("#clip");
    const button = $("#play");
    video.controls = false;
    button.hidden = false;
    button.addEventListener("click", () => {
      button.hidden = true;
      video.controls = true;
      video.focus();
      video.play().catch(() => {}); // el fallo de carga lo cuenta el evento «error»
    });
    video.addEventListener("error", () => {
      $("#clip-error").textContent = "No se ha podido cargar el vídeo. Puedes leer el diálogo.";
    });
  }

  // Pausa ---------------------------------------------------------------------------

  function motion() {
    const button = $("#motion");
    const update = () => {
      $("#motion-verb").textContent = paused ? "Activar" : "Pausar";
    };
    button.hidden = false;
    button.addEventListener("click", () => {
      paused = !paused;
      update();
      wake();
    });
    update();
  }

  motion();
  hero();
  clip();
  baskets();
  meters();
  climates();
  history();
  flow();
  replay();
  shock();
})();
