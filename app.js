
"use strict";

/* =========================================
   SIDDHARTH ENTERTAINMENT
   Frontend application
========================================= */

const STORAGE = {
  movies: "siddharth_enterprise_movies",
  watchlist: "siddharth_enterprise_watchlist",
  history: "siddharth_enterprise_history",
  profile: "siddharth_enterprise_profile"
};

const demoMovies = [
  {
    id: 1,
    title: "Beyond The Frame",
    genre: "Drama",
    language: "English",
    year: 2026,
    type: "Movie",
    access: "free",
    description: "A filmmaker discovers the power of stories and unexpected possibilities.",
    poster: "",
    video: ""
  },
  {
    id: 2,
    title: "Midnight Signal",
    genre: "Thriller",
    language: "English",
    year: 2026,
    type: "Movie",
    access: "premium",
    description: "An independent thriller concept about a mysterious late-night broadcast.",
    poster: "",
    video: ""
  },
  {
    id: 3,
    title: "The Last Journey",
    genre: "Adventure",
    language: "Hindi",
    year: 2025,
    type: "Movie",
    access: "free",
    description: "A journey through extraordinary landscapes and unexpected discoveries.",
    poster: "",
    video: ""
  },
  {
    id: 4,
    title: "Quiet Earth",
    genre: "Documentary",
    language: "English",
    year: 2025,
    type: "Documentary",
    access: "free",
    description: "A documentary concept exploring people, nature and change.",
    poster: "",
    video: ""
  },
  {
    id: 5,
    title: "City Stories",
    genre: "Comedy",
    language: "Telugu",
    year: 2026,
    type: "Series",
    access: "premium",
    description: "A collection of independent urban comedy stories.",
    poster: "",
    video: ""
  },
  {
    id: 6,
    title: "Hidden World",
    genre: "Science Fiction",
    language: "English",
    year: 2025,
    type: "Movie",
    access: "free",
    description: "An imaginative science fiction story about another world.",
    poster: "",
    video: ""
  },
  {
    id: 7,
    title: "Golden Horizon",
    genre: "Drama",
    language: "Tamil",
    year: 2024,
    type: "Movie",
    access: "premium",
    description: "An independent drama about hope and new beginnings.",
    poster: "",
    video: ""
  },
  {
    id: 8,
    title: "The Unknown",
    genre: "Horror",
    language: "Hindi",
    year: 2025,
    type: "Movie",
    access: "free",
    description: "A fictional mystery and suspense concept.",
    poster: "",
    video: ""
  }
];

/* =========================================
   DATA STORAGE
========================================= */

function loadData(key, fallback) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch {
    return fallback;
  }
}

let movies = loadData(STORAGE.movies, demoMovies);
let watchlist = loadData(STORAGE.watchlist, []);
let history = loadData(STORAGE.history, []);
let profile = loadData(STORAGE.profile, {
  name: "Siddharth",
  email: ""
});

function saveData() {
  localStorage.setItem(STORAGE.movies, JSON.stringify(movies));
  localStorage.setItem(STORAGE.watchlist, JSON.stringify(watchlist));
  localStorage.setItem(STORAGE.history, JSON.stringify(history));
  localStorage.setItem(STORAGE.profile, JSON.stringify(profile));
}

/* =========================================
   DOM HELPERS
========================================= */

const $ = selector => document.querySelector(selector);

const grid = $("#movieGrid");
const watchlistGrid = $("#watchlistGrid");
const modal = $("#modal");
const modalContent = $("#modalContent");

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2500);
}

function openModal(content) {
  modalContent.replaceChildren();
  modalContent.appendChild(content);
  modal.classList.remove("hidden");
}

function closeModal() {
  modal.classList.add("hidden");
  modalContent.replaceChildren();
}

function element(tag, className, text) {
  const node = document.createElement(tag);

  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;

  return node;
}

function actionButton(label, callback, className = "small-action") {
  const button = element("button", className, label);
  button.type = "button";
  button.addEventListener("click", callback);
  return button;
}

/* =========================================
   MOVIE FILTERING
========================================= */

function getFilteredMovies() {
  const search = $("#searchInput").value.toLowerCase().trim();
  const genre = $("#genreFilter").value;
  const language = $("#languageFilter").value;
  const type = $("#typeFilter").value;
  const sort = $("#sortFilter").value;

  let result = movies.filter(movie => {
    const searchable =
      `${movie.title} ${movie.genre} ${movie.language} ${movie.description}`
      .toLowerCase();

    return (
      (!search || searchable.includes(search)) &&
      (genre === "all" || movie.genre === genre) &&
      (language === "all" || movie.language === language) &&
      (type === "all" || movie.type === type)
    );
  });

  if (sort === "latest") {
    result.sort((a, b) => b.year - a.year);
  }

  if (sort === "oldest") {
    result.sort((a, b) => a.year - b.year);
  }

  if (sort === "az") {
    result.sort((a, b) => a.title.localeCompare(b.title));
  }

  return result;
}

/* =========================================
   MOVIE CARD CREATION
========================================= */

function createMovieCard(movie) {
  const card = element("article", "movie-card");

  const poster = element("div", "poster");

  if (movie.poster) {
    try {
      const url = new URL(movie.poster);

      if (url.protocol === "https:") {
        poster.style.backgroundImage =
          `linear-gradient(0deg,#000a,transparent),url("${url.href}")`;
      }
    } catch {
      // Keep the gradient placeholder.
    }
  }

  const label = element(
    "span",
    "poster-label",
    movie.access === "premium" ? "PREMIUM COLLECTION" : "FREE COLLECTION"
  );

  poster.appendChild(label);

  const info = element("div", "card-content");
  const title = element("h3", "", movie.title);

  const meta = element(
    "p",
    "card-meta",
    `${movie.genre} · ${movie.language} · ${movie.year}`
  );

  const type = element(
    "p",
    "access-tag",
    `${movie.type.toUpperCase()} · ${movie.access.toUpperCase()}`
  );

  const actions = element("div", "card-actions");

  const detailsButton = actionButton("Details", () => {
    showMovieDetails(movie.id);
  });

  const saved = watchlist.includes(movie.id);

  const listButton = actionButton(
    saved ? "Saved ✓" : "+ My List",
    () => toggleWatchlist(movie.id)
  );

  actions.append(detailsButton, listButton);
  info.append(title, meta, type, actions);
  card.append(poster, info);

  return card;
}

/* =========================================
   CATALOGUE RENDERING
========================================= */

function renderMovies() {
  const filtered = getFilteredMovies();

  grid.replaceChildren();

  filtered.forEach(movie => {
    grid.appendChild(createMovieCard(movie));
  });

  $("#resultCount").textContent =
    `${filtered.length} titles`;

  $("#emptyState").classList.toggle(
    "hidden",
    filtered.length > 0
  );
}

function renderWatchlist() {
  watchlistGrid.replaceChildren();

  const savedMovies = movies.filter(movie =>
    watchlist.includes(movie.id)
  );

  savedMovies.forEach(movie => {
    watchlistGrid.appendChild(createMovieCard(movie));
  });

  $("#watchlistEmpty").classList.toggle(
    "hidden",
    savedMovies.length > 0
  );
}

/* =========================================
   WATCHLIST
========================================= */

function toggleWatchlist(id) {
  if (watchlist.includes(id)) {
    watchlist = watchlist.filter(item => item !== id);
    showToast("Removed from your watchlist");
  } else {
    watchlist.push(id);
    showToast("Added to your watchlist");
  }

  saveData();
  renderMovies();
  renderWatchlist();
}

/* =========================================
   MOVIE DETAILS
========================================= */

function showMovieDetails(id) {
  const movie = movies.find(item => item.id === id);

  if (!movie) return;

  const container = element("div");

  container.appendChild(
    element("div", "eyebrow", `${movie.type} · ${movie.year}`)
  );

  container.appendChild(
    element("h2", "", movie.title)
  );

  container.appendChild(
    element(
      "p",
      "",
      `${movie.genre} | ${movie.language} | ${movie.access.toUpperCase()}`
    )
  );

  container.appendChild(
    element("p", "", movie.description)
  );

  const warning = element(
    "div",
    "modal-note",
    movie.access === "premium"
      ? "Premium access is a demonstration. A verified subscription backend is required."
      : "Only authorized content can be streamed."
  );

  container.appendChild(warning);

  const buttons = element("div", "card-actions");

  buttons.appendChild(
    actionButton(
      watchlist.includes(id) ? "Remove from My List" : "Add to My List",
      () => {
        toggleWatchlist(id);
        closeModal();
      }
    )
  );

  if (movie.video) {
    buttons.appendChild(
      actionButton("Watch Video", () => {
        openPlayer(movie);
      })
    );
  } else {
    buttons.appendChild(
      actionButton("Playback unavailable", () => {
        showToast("No authorized video URL has been configured");
      })
    );
  }

  container.appendChild(buttons);
  openModal(container);
}

/* =========================================
   VIDEO PLAYER
========================================= */

function openPlayer(movie) {
  if (!movie.video) {
    showToast("Video URL is missing");
    return;
  }

  let videoURL;

  try {
    videoURL = new URL(movie.video);

    if (videoURL.protocol !== "https:") {
      showToast("Only HTTPS video URLs are accepted");
      return;
    }
  } catch {
    showToast("Invalid video URL");
    return;
  }

  const container = element("div");

  container.appendChild(
    element("div", "eyebrow", "NOW PLAYING")
  );

  container.appendChild(
    element("h2", "", movie.title)
  );

  const video = document.createElement("video");
  video.controls = true;
  video.preload = "metadata";
  video.playsInline = true;

  const source = document.createElement("source");
  source.src = videoURL.href;

  video.appendChild(source);

  container.appendChild(video);

  container.appendChild(
    element(
      "p",
      "",
      "Playback requires an authorized, browser-compatible video URL."
    )
  );

  const historyEntry = {
    id: movie.id,
    title: movie.title,
    date: new Date().toISOString()
  };

  history = [
    historyEntry,
    ...history.filter(item => item.id !== movie.id)
  ].slice(0, 30);

  saveData();
  renderHistory();

  video.addEventListener("error", () => {
    showToast("Video could not be loaded. Check the media URL.");
  });

  openModal(container);

  video.load();
}

/* =========================================
   VIEWING HISTORY
========================================= */

function renderHistory() {
  const list = $("#historyList");
  list.replaceChildren();

  history.forEach(item => {
    const row = element("div", "history-item");

    const info = element("div");
    info.appendChild(element("strong", "", item.title));

    const date = new Date(item.date);

    info.appendChild(
      element(
        "p",
        "card-meta",
        isNaN(date.getTime()) ? "" : date.toLocaleString()
      )
    );

    const movie = movies.find(m => m.id === item.id);

    row.append(
      info,
      actionButton("Watch Again", () => {
        if (movie) showMovieDetails(movie.id);
        else showToast("This title is no longer available");
      })
    );

    list.appendChild(row);
  });

  if (history.length === 0) {
    list.appendChild(
      element("p", "empty-message", "No viewing history yet.")
    );
  }
}

/* =========================================
   ADMIN CATALOGUE DEMO
========================================= */

function renderAdmin() {
  const list = $("#adminList");
  list.replaceChildren();

  movies.forEach(movie => {
    const row = element("div", "admin-row");

    const info = element("div");

    info.appendChild(
      element("strong", "", movie.title)
    );

    info.appendChild(
      element(
        "p",
        "card-meta",
        `${movie.genre} · ${movie.year} · ${movie.access}`
      )
    );

    const remove = actionButton(
      "Delete",
      () => deleteMovie(movie.id)
    );

    row.append(info, remove);
    list.appendChild(row);
  });
}

function deleteMovie(id) {
  const movie = movies.find(item => item.id === id);

  if (!movie) return;

  const confirmed = window.confirm(
    `Delete ${movie.title} from this browser's catalogue?`
  );

  if (!confirmed) return;

  movies = movies.filter(item => item.id !== id);
  watchlist = watchlist.filter(item => item !== id);

  saveData();
  refreshAll();

  showToast("Catalogue entry deleted locally");
}

$("#movieForm").addEventListener("submit", event => {
  event.preventDefault();

  const title = $("#movieTitle").value.trim();
  const genre = $("#movieGenre").value.trim();
  const language = $("#movieLanguage").value.trim();
  const year = Number($("#movieYear").value);
  const type = $("#movieType").value;
  const access = $("#movieAccess").value;
  const poster = $("#moviePoster").value.trim();
  const video = $("#movieVideo").value.trim();
  const description = $("#movieDescription").value.trim();

  if (!title || !genre || !language || !description) {
    showToast("Please complete all required fields");
    return;
  }

  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    showToast("Enter a valid release year");
    return;
  }

  for (const address of [poster, video]) {
    if (address) {
      try {
        if (new URL(address).protocol !== "https:") {
          showToast("Media URLs must use HTTPS");
          return;
        }
      } catch {
        showToast("Please enter a valid media URL");
        return;
      }
    }
  }

  const newMovie = {
    id: Date.now(),
    title,
    genre,
    language,
    year,
    type,
    access,
    poster,
    video,
    description
  };

  movies.unshift(newMovie);

  saveData();
  refreshAll();

  event.target.reset();

  $("#movieLanguage").value = "English";

  showToast("Movie added to this browser's catalogue");
});

/* =========================================
   PROFILE DEMONSTRATION
========================================= */

function renderProfileButton() {
  $("#profileButton").textContent =
    (profile.name || "S").charAt(0).toUpperCase();
}

function editProfile() {
  const container = element("div");

  container.appendChild(
    element("div", "eyebrow", "PERSONAL SETTINGS")
  );

  container.appendChild(
    element("h2", "", "Edit Profile")
  );

  const nameInput = element("input");
  nameInput.value = profile.name;
  nameInput.placeholder = "Display name";
  nameInput.maxLength = 50;

  const emailInput = element("input");
  emailInput.value = profile.email;
  emailInput.placeholder = "Email address";
  emailInput.type = "email";

  container.append(nameInput, emailInput);

  container.appendChild(
    element(
      "div",
      "modal-note",
      "This is a local display profile, not a verified account."
    )
  );

  container.appendChild(
    actionButton("Save Profile", () => {
      if (!nameInput.value.trim()) {
        showToast("Enter a display name");
        return;
      }

      profile = {
        name: nameInput.value.trim(),
        email: emailInput.value.trim()
      };

      saveData();
      renderProfileButton();
      closeModal();
      showToast("Local profile updated");
    }, "gold-button action")
  );

  openModal(container);
}

/* =========================================
   MEMBERSHIP DEMONSTRATION
========================================= */

function choosePlan(plan) {
  const container = element("div");

  container.appendChild(
    element("div", "eyebrow", "SIDDHARTH MEMBERSHIP")
  );

  container.appendChild(
    element("h2", "", `${plan} Plan`)
  );

  container.appendChild(
    element(
      "p",
      "",
      "You selected the " + plan + " membership."
    )
  );

  container.appendChild(
    element(
      "div",
      "modal-note",
      "This is a plan preview only. No payment has been collected and no subscription has been activated. Real checkout and server-side payment verification must be integrated before launch."
    )
  );

  container.appendChild(
    actionButton("Close", closeModal, "gold-button action")
  );

  openModal(container);
}

/* =========================================
   SEARCH AND FILTER EVENTS
========================================= */

[
  "#searchInput",
  "#genreFilter",
  "#languageFilter",
  "#typeFilter",
  "#sortFilter"
].forEach(selector => {
  $(selector).addEventListener("input", renderMovies);
  $(selector).addEventListener("change", renderMovies);
});

$("#clearSearch").addEventListener("click", () => {
  $("#searchInput").value = "";
  $("#genreFilter").value = "all";
  $("#languageFilter").value = "all";
  $("#typeFilter").value = "all";
  $("#sortFilter").value = "latest";

  renderMovies();
});

$("#searchFocus").addEventListener("click", () => {
  $("#searchInput").focus();

  $("#movies").scrollIntoView({
    behavior: "smooth"
  });
});

/* =========================================
   PROFILE AND NAVIGATION EVENTS
========================================= */

$("#profileButton").addEventListener("click", editProfile);
$("#editProfile").addEventListener("click", editProfile);

$("#clearHistory").addEventListener("click", () => {
  history = [];
  saveData();
  renderHistory();
  showToast("Viewing history cleared");
});

/* =========================================
   MODAL EVENTS
========================================= */

$("#modalClose").addEventListener("click", closeModal);

modal.addEventListener("click", event => {
  if (event.target === modal) closeModal();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeModal();
});

/* =========================================
   PLAN EVENTS
========================================= */

document.querySelectorAll(".plan-action").forEach(button => {
  button.addEventListener("click", () => {
    choosePlan(button.dataset.plan);
  });
});

/* =========================================
   REFRESH ALL SECTIONS
========================================= */

function refreshAll() {
  renderMovies();
  renderWatchlist();
  renderHistory();
  renderAdmin();
  renderProfileButton();
}

/* =========================================
   APPLICATION START
========================================= */

function initializeApp() {
  $("#year").textContent = new Date().getFullYear();

  refreshAll();

  console.log(
    "SIDDHARTH Entertainment frontend initialized."
  );
}

initializeApp();
