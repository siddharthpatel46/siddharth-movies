
"use strict";

/* =========================================
   SIDDHARTH ENTERTAINMENT
   Cloudflare D1 + Admin API
========================================= */

const API_URL = "https://super-term-26c2.modelsiddu061.workers.dev";

const STORAGE = {
  watchlist: "siddharth_enterprise_watchlist",
  history: "siddharth_enterprise_history",
  profile: "siddharth_enterprise_profile",
  adminToken: "siddharth_admin_session_token"
};

/* =========================================
   LOCAL USER DATA
========================================= */

function loadData(key, fallback) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch {
    return fallback;
  }
}

let movies = [];
let watchlist = loadData(STORAGE.watchlist, []).map(String);
let history = loadData(STORAGE.history, []);
let profile = loadData(STORAGE.profile, {
  name: "Siddharth",
  email: ""
});

function saveData() {
  try {
    localStorage.setItem(STORAGE.watchlist, JSON.stringify(watchlist));
    localStorage.setItem(STORAGE.history, JSON.stringify(history));
    localStorage.setItem(STORAGE.profile, JSON.stringify(profile));
  } catch {
    showToast("Could not save browser data");
  }
}

/* =========================================
   HELPERS
========================================= */

const $ = selector => document.querySelector(selector);

const grid = $("#movieGrid");
const watchlistGrid = $("#watchlistGrid");
const modal = $("#modal");
const modalContent = $("#modalContent");

function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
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

function validHttpsURL(value) {
  if (!value) return true;

  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/* =========================================
   CLOUDFLARE API
========================================= */

function getAdminToken() {
  return sessionStorage.getItem(STORAGE.adminToken) || "";
}

async function apiRequest(path, options = {}) {
  const token = getAdminToken();

  const requestHeaders = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: requestHeaders
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("Invalid server response");
  }

  if (!response.ok) {
    throw new Error(data.error || `Server error (${response.status})`);
  }

  return data;
}

/* =========================================
   DATABASE MOVIE FORMAT
========================================= */

function normalizeMovie(movie) {
  return {
    id: String(movie.id),
    title: movie.title || "",
    genre: movie.genre || "",
    language: movie.language || "",
    year: Number(movie.year) || 0,
    type: movie.type || "Movie",
    access: movie.access || "free",
    description: movie.description || "",
    poster: movie.poster_url || "",
    video: movie.video_url || ""
  };
}

async function loadMoviesFromDatabase(showMessage = false) {
  try {
    const result = await apiRequest("/movies");

    if (!result.success || !Array.isArray(result.movies)) {
      throw new Error("Unexpected movie database response");
    }

    movies = result.movies.map(normalizeMovie);

    // Remove watchlist items that no longer exist.
    const validIds = new Set(movies.map(movie => movie.id));
    watchlist = watchlist.filter(id => validIds.has(String(id)));

    saveData();
    refreshAll();

    if (showMessage) {
      showToast(`${movies.length} movies loaded from database`);
    }

    return true;
  } catch (error) {
    console.error("Movie database error:", error);
    movies = [];
    refreshAll();
    showToast("Could not load movies: " + error.message);
    return false;
  }
}

/* =========================================
   ADMIN AUTHENTICATION
========================================= */

let adminAuthenticated = false;

const adminSection = $("#admin");
const adminForm = $("#movieForm");
const adminList = $("#adminList");
const adminWarning = adminSection.querySelector(".admin-warning");

const adminLoginPanel = element("div", "admin-login-panel");
const adminLoginForm = element("form", "admin-form");

const loginTitle = element("h3", "", "Administrator Login");
const loginDescription = element(
  "p",
  "card-meta",
  "Sign in to access the Admin Studio."
);

const usernameInput = element("input");
usernameInput.type = "text";
usernameInput.placeholder = "Admin username";
usernameInput.autocomplete = "username";
usernameInput.required = true;
usernameInput.value = "admin";

const passwordInput = element("input");
passwordInput.type = "password";
passwordInput.placeholder = "Admin password";
passwordInput.autocomplete = "current-password";
passwordInput.required = true;

const loginButton = element("button", "gold-button", "Admin Login");
loginButton.type = "submit";

const loginStatus = element("p", "card-meta", "");

adminLoginForm.append(
  usernameInput,
  passwordInput,
  loginButton
);

adminLoginPanel.append(
  loginTitle,
  loginDescription,
  adminLoginForm,
  loginStatus
);

adminSection.insertBefore(adminLoginPanel, adminWarning);

const adminToolbar = element("div", "admin-toolbar");
const adminStatus = element("p", "card-meta", "Administrator authenticated");

const logoutButton = actionButton(
  "Logout",
  logoutAdmin,
  "outline-button"
);

adminToolbar.append(adminStatus, logoutButton);
adminSection.insertBefore(adminToolbar, adminForm);

function setAdminVisibility(isLoggedIn) {
  adminAuthenticated = isLoggedIn;

  adminLoginPanel.classList.toggle("hidden", isLoggedIn);
  adminToolbar.classList.toggle("hidden", !isLoggedIn);
  adminForm.classList.toggle("hidden", !isLoggedIn);
  adminList.classList.toggle("hidden", !isLoggedIn);

  if (adminWarning) {
    adminWarning.textContent = isLoggedIn
      ? "Admin verified by Cloudflare. Movie changes are saved in the shared D1 database."
      : "Administrator authentication is required to access the Admin Studio.";
  }

  renderAdmin();
}

async function loginAdmin(event) {
  event.preventDefault();

  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  if (!username || !password) {
    showToast("Enter username and password");
    return;
  }

  loginButton.disabled = true;
  loginButton.textContent = "Verifying...";
  loginStatus.textContent = "Connecting to secure admin service...";

  try {
    const result = await apiRequest("/admin/login", {
      method: "POST",
      body: JSON.stringify({ username, password })
    });

    if (!result.success || !result.token) {
      throw new Error("Login was not successful");
    }

    sessionStorage.setItem(STORAGE.adminToken, result.token);
    passwordInput.value = "";

    const verified = await verifyAdminToken();

    if (!verified) {
      sessionStorage.removeItem(STORAGE.adminToken);
      throw new Error("Admin verification failed");
    }

    loginStatus.textContent = "";
    await loadMoviesFromDatabase();
    setAdminVisibility(true);
    showToast("Admin login successful");
  } catch (error) {
    loginStatus.textContent = error.message;
    showToast(error.message);
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Admin Login";
  }
}

async function verifyAdminToken() {
  const token = getAdminToken();

  if (!token) {
    setAdminVisibility(false);
    return false;
  }

  try {
    const result = await apiRequest("/admin/verify", {
      method: "GET"
    });

    const valid = result.authenticated === true;

    if (!valid) {
      sessionStorage.removeItem(STORAGE.adminToken);
    }

    setAdminVisibility(valid);
    return valid;
  } catch {
    sessionStorage.removeItem(STORAGE.adminToken);
    setAdminVisibility(false);
    return false;
  }
}

function logoutAdmin() {
  sessionStorage.removeItem(STORAGE.adminToken);
  passwordInput.value = "";
  loginStatus.textContent = "";

  setAdminVisibility(false);
  showToast("Admin logged out");

  adminLoginPanel.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}

adminLoginForm.addEventListener("submit", loginAdmin);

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

  if (sort === "latest") result.sort((a, b) => b.year - a.year);
  if (sort === "oldest") result.sort((a, b) => a.year - b.year);
  if (sort === "az") result.sort((a, b) => a.title.localeCompare(b.title));

  return result;
}

/* =========================================
   MOVIE CARDS
========================================= */

function createMovieCard(movie) {
  const card = element("article", "movie-card");
  const poster = element("div", "poster");

  if (movie.poster && validHttpsURL(movie.poster)) {
    poster.style.backgroundImage =
      `linear-gradient(0deg,#000a,transparent),url("${movie.poster}")`;
  }

  poster.appendChild(element(
    "span",
    "poster-label",
    movie.access === "premium"
      ? "PREMIUM COLLECTION"
      : "FREE COLLECTION"
  ));

  const info = element("div", "card-content");

  info.appendChild(element("h3", "", movie.title));

  info.appendChild(element(
    "p",
    "card-meta",
    `${movie.genre} · ${movie.language} · ${movie.year}`
  ));

  info.appendChild(element(
    "p",
    "access-tag",
    `${movie.type.toUpperCase()} · ${movie.access.toUpperCase()}`
  ));

  const actions = element("div", "card-actions");

  actions.append(
    actionButton("Details", () => showMovieDetails(movie.id)),
    actionButton(
      watchlist.includes(String(movie.id)) ? "Saved ✓" : "+ My List",
      () => toggleWatchlist(movie.id)
    )
  );

  info.appendChild(actions);
  card.append(poster, info);

  return card;
}

function renderMovies() {
  const filtered = getFilteredMovies();
  grid.replaceChildren();

  filtered.forEach(movie => {
    grid.appendChild(createMovieCard(movie));
  });

  $("#resultCount").textContent = `${filtered.length} titles`;
  $("#emptyState").classList.toggle("hidden", filtered.length > 0);
}

function renderWatchlist() {
  watchlistGrid.replaceChildren();

  const savedMovies = movies.filter(movie =>
    watchlist.includes(String(movie.id))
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
  id = String(id);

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
  const movie = movies.find(item => String(item.id) === String(id));
  if (!movie) return;

  const container = element("div");

  container.append(
    element("div", "eyebrow", `${movie.type} · ${movie.year}`),
    element("h2", "", movie.title),
    element(
      "p",
      "",
      `${movie.genre} | ${movie.language} | ${movie.access.toUpperCase()}`
    ),
    element("p", "", movie.description),
    element(
      "div",
      "modal-note",
      movie.access === "premium"
        ? "Premium membership checks and payment access are not yet connected."
        : "Only authorized content can be streamed."
    )
  );

  const buttons = element("div", "card-actions");

  buttons.appendChild(actionButton(
    watchlist.includes(String(id))
      ? "Remove from My List"
      : "Add to My List",
    () => {
      toggleWatchlist(id);
      closeModal();
    }
  ));

  buttons.appendChild(
    movie.video
      ? actionButton("Watch Video", () => openPlayer(movie))
      : actionButton("Playback unavailable", () =>
          showToast("No authorized video URL has been configured")
        )
  );

  container.appendChild(buttons);
  openModal(container);
}

/* =========================================
   VIDEO PLAYER
========================================= */

function openPlayer(movie) {
  if (!movie.video || !validHttpsURL(movie.video)) {
    showToast("A valid HTTPS video URL is required");
    return;
  }

  const container = element("div");

  container.append(
    element("div", "eyebrow", "NOW PLAYING"),
    element("h2", "", movie.title)
  );

  const video = document.createElement("video");
  video.controls = true;
  video.preload = "metadata";
  video.playsInline = true;

  const source = document.createElement("source");
  source.src = movie.video;
  video.appendChild(source);

  container.append(
    video,
    element(
      "p",
      "",
      "Playback requires an authorized, browser-compatible video URL."
    )
  );

  history = [
    {
      id: String(movie.id),
      title: movie.title,
      date: new Date().toISOString()
    },
    ...history.filter(item => String(item.id) !== String(movie.id))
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

    info.appendChild(element(
      "p",
      "card-meta",
      isNaN(date.getTime()) ? "" : date.toLocaleString()
    ));

    const movie = movies.find(
      m => String(m.id) === String(item.id)
    );

    row.append(
      info,
      actionButton("Watch Again", () => {
        if (movie) showMovieDetails(movie.id);
        else showToast("This title is no longer available");
      })
    );

    list.appendChild(row);
  });

  if (!history.length) {
    list.appendChild(
      element("p", "empty-message", "No viewing history yet.")
    );
  }
}

/* =========================================
   ADMIN MOVIE MANAGEMENT - D1 DATABASE
========================================= */

function renderAdmin() {
  adminList.replaceChildren();

  if (!adminAuthenticated) return;

  movies.forEach(movie => {
    const row = element("div", "admin-row");
    const info = element("div");

    info.append(
      element("strong", "", movie.title),
      element(
        "p",
        "card-meta",
        `${movie.genre} · ${movie.year} · ${movie.access}`
      )
    );

    row.append(
      info,
      actionButton("Delete", () => deleteMovie(movie.id))
    );

    adminList.appendChild(row);
  });
}

async function deleteMovie(id) {
  if (!adminAuthenticated) {
    showToast("Admin login required");
    return;
  }

  const movie = movies.find(
    item => String(item.id) === String(id)
  );

  if (!movie) return;

  if (!window.confirm(`Delete "${movie.title}" from the shared database?`)) {
    return;
  }

  try {
    await apiRequest(`/movies/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });

    watchlist = watchlist.filter(item => item !== String(id));
    history = history.filter(item => String(item.id) !== String(id));

    await loadMoviesFromDatabase();
    saveData();

    showToast("Movie deleted from shared database");
  } catch (error) {
    showToast(error.message);
  }
}

adminForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!adminAuthenticated) {
    showToast("Admin login required");
    return;
  }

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

  if (!Number.isInteger(year) || year < 1888 ||
      year > new Date().getFullYear() + 5) {
    showToast("Enter a valid release year");
    return;
  }

  if (!validHttpsURL(poster) || !validHttpsURL(video)) {
    showToast("Media URLs must be valid HTTPS URLs");
    return;
  }

  const submitButton = adminForm.querySelector(
    'button[type="submit"], input[type="submit"]'
  );

  if (submitButton) submitButton.disabled = true;

  try {
    await apiRequest("/movies", {
      method: "POST",
      body: JSON.stringify({
        title,
        genre,
        language,
        year,
        type,
        access,
        description,
        poster_url: poster,
        video_url: video
      })
    });

    adminForm.reset();
    $("#movieLanguage").value = "English";

    await loadMoviesFromDatabase();
    showToast("Movie added to shared database");
  } catch (error) {
    showToast(error.message);
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});

/* =========================================
   PROFILE
========================================= */

function renderProfileButton() {
  $("#profileButton").textContent =
    (profile.name || "S").charAt(0).toUpperCase();
}

function editProfile() {
  const container = element("div");

  container.append(
    element("div", "eyebrow", "PERSONAL SETTINGS"),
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

  container.appendChild(element(
    "div",
    "modal-note",
    "This is a local display profile, not a verified account."
  ));

  container.appendChild(actionButton("Save Profile", () => {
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
  }, "gold-button action"));

  openModal(container);
}

/* =========================================
   MEMBERSHIP PREVIEW
========================================= */

function choosePlan(plan) {
  const container = element("div");

  container.append(
    element("div", "eyebrow", "SIDDHARTH MEMBERSHIP"),
    element("h2", "", `${plan} Plan`),
    element("p", "", `You selected the ${plan} membership.`),
    element(
      "div",
      "modal-note",
      "Payment is not connected. No payment has been collected and no subscription has been activated."
    ),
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
  $("#movies").scrollIntoView({ behavior: "smooth" });
});

/* =========================================
   PROFILE AND NAVIGATION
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
   REFRESH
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

async function initializeApp() {
  $("#year").textContent = new Date().getFullYear();

  refreshAll();
  setAdminVisibility(false);

  console.log("SIDDHARTH Entertainment initialized.");

  await loadMoviesFromDatabase();
  await verifyAdminToken();
}

initializeApp();
