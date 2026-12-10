const ANILIST_USER = "inazauru"; // <-- Cambia esto por tu usuario de AniList

// Aquí puedes forzar que distintas temporadas caigan en la misma franquicia
const FRANCHISE_OVERRIDES = {
  "boku no hero academia": "Boku no Hero Academia",
  "my hero academia": "Boku no Hero Academia"
};

let currentTab = "CURRENT";
let groupedByStatus = { CURRENT: [], COMPLETED: [], PLANNING: [] };

function getFranchiseName(media) {
  const raw = (media.title.romaji || media.title.english || "").toLowerCase();
  const cleaned = raw
    .replace(/\b(\d+)(st|nd|rd|th)\s+season\b/gi, "")
    .replace(/\bseason\s+\d+\b/gi, "")
    .replace(/\bpart\s+\d+\b/gi, "")
    .replace(/\bcour\s+\d+\b/gi, "")
    .replace(/\bthe final season\b/gi, "")
    .replace(/[:\-–—]+$/g, "")
    .trim();

  for (const key of Object.keys(FRANCHISE_OVERRIDES)) {
    if (cleaned.includes(key) || raw.includes(key)) {
      return FRANCHISE_OVERRIDES[key];
    }
  }
  return (cleaned || media.title.romaji || "Sin título")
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
              coverImage { large }
            }
          }
        }
      }
    }
  `;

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
      const title = media.title.english || media.title.romaji;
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
}

function render() {
  const container = document.getElementById("list");
  const items = groupedByStatus[currentTab] || [];

  if (!items.length) {
    container.innerHTML = "<p>No hay animes en esta sección o revisa tu usuario de AniList.</p>";
    return;
  }

  container.innerHTML = items.map((item) => `
    <div class="card">
      ${item.cover ? `<img src="${item.cover}" alt="${item.name}">` : ""}
      <div>
        <strong>${item.name}</strong>
        <div>Caps: ${item.progressSum} / ${item.episodesSum || "?"}</div>
        <div class="seasons">${item.seasons.join(" • ")}</div>
      </div>
    </div>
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

fetchAniList();
