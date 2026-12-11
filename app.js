const ANILIST_USER = "inazauru";

const FRANCHISE_RULES = [
  { match: ["boku no hero academia", "my hero academia"], name: "Boku no Hero Academia" },
  { match: ["haikyuu"], name: "Haikyuu!!" },
  { match: ["kuroshitsuji", "black butler"], name: "Kuroshitsuji" },
  { match: ["psycho-pass", "psycho pass"], name: "Psycho-Pass" },
  { match: ["nanatsu no taizai", "seven deadly sins"], name: "Nanatsu no Taizai" }
];

let currentTab = "CURRENT";
let searchQuery = "";
let groupedByStatus = { CURRENT: [], COMPLETED: [], PLANNING: [] };

function getAnimeName(media) {
  const titles = [
    media.title?.romaji,
    media.title?.english,
    ...(media.synonyms || [])
  ]
    .filter(Boolean)
    .map((t) => t.toLowerCase());

  const combined = titles.join(" | ");

  for (const rule of FRANCHISE_RULES) {
    if (rule.match.some((word) => combined.includes(word))) {
      return rule.name;
    }
  }

  const base = (media.title?.romaji || media.title?.english || "Sin título").toLowerCase();
  const cleaned = base
    .replace(/\b(\d+)(st|nd|rd|th)\s+season\b/gi, "")
    .replace(/\bseason\s+\d+\b/gi, "")
    .replace(/\bpart\s+\d+\b/gi, "")
    .replace(/\bcour\s+\d+\b/gi, "")
    .replace(/\bthe final season\b/gi, "")
    .replace(/\b(ii|iii|iv|v)\b$/gi, "")
    .replace(/[:\-–—]+$/g, "")
    .trim();

  return (cleaned || media.title?.romaji || "Sin título")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

async function requestAniList(query) {
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    body: JSON.stringify({
      query,
      variables: { userName: ANILIST_USER }
    })
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors[0].message || "Error en consulta GraphQL");
  }

  return json?.data?.MediaListCollection?.lists || [];
}

async function fetchAniList() {
  const query = `
    query ($userName: String) {
      MediaListCollection(userName: $userName, type: ANIME, status_in: [CURRENT, COMPLETED, PLANNING]) {
        lists {
          status
          entries {
            progress
            status
            media {
              id
              episodes
              title { romaji english }
              synonyms
              coverImage { large }
            }
          }
        }
      }
    }
  `;

  try {
    let lists;
    try {
      lists = await requestAniList(query);
    } catch (_) {
      // Pequeña pausa y segundo intento por si AniList limitó momentáneamente
      await new Promise((r) => setTimeout(r, 900));
      lists = await requestAniList(query);
    }

    const bucket = { CURRENT: new Map(), COMPLETED: new Map(), PLANNING: new Map() };

    for (const list of lists) {
      for (const entry of list.entries || []) {
        const status = entry.status || list.status;
        if (!bucket[status]) continue;

        const media = entry.media;
        const animeName = getAnimeName(media);
        const key = animeName.toLowerCase();

        if (!bucket[status].has(key)) {
          bucket[status].set(key, {
            name: animeName,
            cover: media.coverImage?.large || "",
            progressSum: 0,
            episodesSum: 0
          });
        }

        const item = bucket[status].get(key);
        item.progressSum += entry.progress || 0;
        item.episodesSum += media.episodes || 0;
      }
    }

    groupedByStatus = {
      CURRENT: Array.from(bucket.CURRENT.values()),
      COMPLETED: Array.from(bucket.COMPLETED.values()),
      PLANNING: Array.from(bucket.PLANNING.values())
    };

    render();
  } catch (err) {
    document.getElementById("list").innerHTML =
      `<div class="empty-state">No se pudo cargar la lista de AniList (${err.message}). Intenta recargar en unos segundos.</div>`;
  }
}

function render() {
  const container = document.getElementById("list");
  const allItems = groupedByStatus[currentTab] || [];
  const filtered = allItems.filter((item) =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalEpisodes = filtered.reduce((acc, item) => acc + item.progressSum, 0);
  const episodesCard = document.getElementById("stat-episodes-card");

  document.getElementById("stat-animes").textContent = filtered.length;
  document.getElementById("stat-episodes").textContent = totalEpisodes;

  if (currentTab === "PLANNING") {
    episodesCard.style.display = "none";
  } else {
    episodesCard.style.display = "";
  }

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">No hay animes en esta sección.</div>`;
    return;
  }

  container.innerHTML = filtered.map((item) => {
    const capText =
      currentTab === "PLANNING"
        ? `Caps: ${item.episodesSum || "?"}`
        : `Caps: ${item.progressSum} / ${item.episodesSum || "?"}`;

    return `
      <article class="card">
        ${item.cover ? `<img src="${item.cover}" alt="${item.name}">` : ""}
        <div class="card-body">
          <h2 class="card-title">${item.name}</h2>
          <span class="badge">${capText}</span>
        </div>
      </article>
    `;
  }).join("");
}

document.querySelectorAll(".tabs button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentTab = btn.dataset.status;
    render();
  });
});

document.getElementById("search-input").addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  render();
});

fetchAniList();
