const ANILIST_USER = "inazauru";

// Agrega aquí cualquier título o parte del nombre para forzarlo a una misma franquicia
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

function getFranchiseName(media) {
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
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ query, variables: { userName: ANILIST_USER } })
    });

    const json = await res.json();
    const lists = json?.data?.MediaListCollection?.lists || [];
    const bucket = { CURRENT: new Map(), COMPLETED: new Map(), PLANNING: new Map() };

    for (const list of lists) {
      for (const entry of list.entries || []) {
        const status = entry.status || list.status;
        if (!bucket[status]) continue;

        const media = entry.media;
        const franchise = getFranchiseName(media);
        const key = franchise.toLowerCase();

        if (!bucket[status].has(key)) {
          bucket[status].set(key, {
            name: franchise,
            cover: media.coverImage?.large || "",
            progressSum: 0,
            episodesSum: 0,
            seasons: []
          });
        }

        const item = bucket[status].get(key);
        const title = media.title?.english || media.title?.romaji;
        item.progressSum += entry.progress || 0;
        item.episodesSum += media.episodes || 0;
        item.seasons.push(`${title} (${entry.progress || 0}/${media.episodes || "?"})`);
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
      `<div class="empty-state">No se pudo cargar la lista de @inazauru en AniList.</div>`;
  }
}

function render() {
  const container = document.getElementById("list");
  const allItems = groupedByStatus[currentTab] || [];
  const filtered = allItems.filter((item) =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.seasons.some((s) => s.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const totalEpisodes = filtered.reduce((acc, item) => acc + item.progressSum, 0);
  const totalSeasons = filtered.reduce((acc, item) => acc + item.seasons.length, 0);

  document.getElementById("stat-franchises").textContent = filtered.length;
  document.getElementById("stat-episodes").textContent = totalEpisodes;
  document.getElementById("stat-seasons").textContent = totalSeasons;

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">No hay animes que coincidan en esta pestaña.</div>`;
    return;
  }

  container.innerHTML = filtered.map((item) => `
    <article class="card">
      ${item.cover ? `<img src="${item.cover}" alt="${item.name}">` : ""}
      <div class="card-body">
        <h2 class="card-title">${item.name}</h2>
        <span class="badge">Caps: ${item.progressSum} / ${item.episodesSum || "?"}</span>
        <div class="seasons">${item.seasons.join(" • ")}</div>
      </div>
    </article>
  `).join("");
}

document.querySelectorAll(".tabs button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentTab = btn.dataset.status;
    render();
  });
});

document.querySelectorAll(".theme-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".theme-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.body.setAttribute("data-theme", btn.dataset.theme);
  });
});

document.getElementById("search-input").addEventListener("input", (e) => {
  searchQuery = e.target.value.trim();
  render();
});

document.getElementById("jump-to-list").addEventListener("click", () => {
  document.getElementById("list-toolbar").scrollIntoView({ behavior: "smooth" });
});

fetchAniList();
