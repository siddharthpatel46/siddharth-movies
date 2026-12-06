
"use strict";

/* =========================================
   SIDDHARTH ENTERTAINMENT
   Cloudflare Worker + D1
========================================= */

const API_URL = "https://super-term-26c2.modelsiddu061.workers.dev";

const STORAGE = {
  watchlist: "siddharth_enterprise_watchlist",
  history: "siddharth_enterprise_history",
  userToken: "siddharth_user_session_token",
  adminToken: "siddharth_admin_session_token"
};

const $ = (selector, root = document) => root.querySelector(selector);

const state = {
  movies: [],
  watchlist: loadData(STORAGE.watchlist, []).map(String),
  history: loadData(STORAGE.history, []),
  user: null,
  subscription: { active: false, plan: "Free" },
  adminAuthenticated: false
};

function loadData(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveData() {
  localStorage.setItem(STORAGE.watchlist, JSON.stringify(state.watchlist));
  localStorage.setItem(STORAGE.history, JSON.stringify(state.history));
}

function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function showToast(message) {
  const toast = $("#toast");
  if (!toast) {
    console.log(message);
    return;
  }

  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function getToken(type = "user") {
  return sessionStorage.getItem(
    type === "admin" ? STORAGE.adminToken : STORAGE.userToken
  ) || "";
}

async function apiRequest(path, options = {}, auth = "user") {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };

  const token = getToken(auth);
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Server error (${response.status})`);
  }

  return data;
}

function validHttpsURL(value) {
  if (!value) return true;

  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function openModal(content) {
  const modal = $("#modal");
  const modalContent = $("#modalContent");

  if (!modal || !modalContent) {
    showToast("Modal elements missing in index.html");
    return;
  }

  modalContent.replaceChildren(content);
  modal.classList.remove("hidden");
}

function closeModal() {
  const modal = $("#modal");
  const modalContent = $("#modalContent");

  if (modal) modal.classList.add("hidden");
  if (modalContent) modalContent.replaceChildren();
}

function actionButton(label, callback, className = "small-action") {
  const button = element("button", className, label);
  button.type = "button";
  button.addEventListener("click", callback);
  return button;
}

/* =========================================
   MOVIES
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

async function loadMovies() {
  try {
    const result = await apiRequest("/movies");

    if (!Array.isArray(result.movies)) {
      throw new Error("Worker response does not contain a movies array");
    }

    state.movies = result.movies.map(normalizeMovie);

    const ids = new Set(state.movies.map(movie => movie.id));
    state.watchlist = state.watchlist.filter(id => ids.has(id));

    saveData();
    refreshAll();
  } catch (error) {
    console.error("Movie loading error:", error);
    showToast("Movie loading failed: " + error.message);
  }
}

function getFilteredMovies() {
  const search = ($("#searchInput")?.value || "").toLowerCase().trim();
  const genre = $("#genreFilter")?.value || "all";
  const language = $("#languageFilter")?.value || "all";
  const type = $("#typeFilter")?.value || "all";
  const sort = $("#sortFilter")?.value || "latest";

  const result = state.movies.filter(movie => {
    const text =
      `${movie.title} ${movie.genre} ${movie.language} ${movie.description}`.toLowerCase();

    return (!search || text.includes(search)) &&
      (genre === "all" || movie.genre === genre) &&
      (language === "all" || movie.language === language) &&
      (type === "all" || movie.type === type);
  });

  if (sort === "latest") result.sort((a, b) => b.year - a.year);
  if (sort === "oldest") result.sort((a, b) => a.year - b.year);
  if (sort === "az") result.sort((a, b) => a.title.localeCompare(b.title));

  return result;
}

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
    movie.access === "premium" ? "PREMIUM COLLECTION" : "FREE COLLECTION"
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
      state.watchlist.includes(movie.id) ? "Saved ✓" : "+ My List",
      () => toggleWatchlist(movie.id)
    )
  );

  info.appendChild(actions);
  card.append(poster, info);

  return card;
}

function renderMovies() {
  const grid = $("#movieGrid");
  if (!grid) return;

  const filtered = getFilteredMovies();
  grid.replaceChildren();

  filtered.forEach(movie => grid.appendChild(createMovieCard(movie)));

  const count = $("#resultCount");
  if (count) count.textContent = `${filtered.length} titles`;

  const empty = $("#emptyState");
  if (empty) empty.classList.toggle("hidden", filtered.length > 0);
}

function renderWatchlist() {
  const grid = $("#watchlistGrid");
  if (!grid) return;

  grid.replaceChildren();

  const saved = state.movies.filter(movie =>
    state.watchlist.includes(movie.id)
  );

  saved.forEach(movie => grid.appendChild(createMovieCard(movie)));

  const empty = $("#watchlistEmpty");
  if (empty) empty.classList.toggle("hidden", saved.length > 0);
}

function toggleWatchlist(id) {
  id = String(id);

  state.watchlist = state.watchlist.includes(id)
    ? state.watchlist.filter(item => item !== id)
    : [...state.watchlist, id];

  saveData();
  renderMovies();
  renderWatchlist();
  showToast("Watchlist updated");
}

/* =========================================
   USER AUTHENTICATION
========================================= */

function showAuth() {
  const box = element("div");
  box.append(
    element("div", "eyebrow", "MEMBER ACCOUNT"),
    element("h2", "", "Sign in or Register")
  );

  const email = element("input");
  email.type = "email";
  email.placeholder = "Email address";
  email.required = true;

  const password = element("input");
  password.type = "password";
  password.placeholder = "Password (minimum 8 characters)";
  password.required = true;
  password.minLength = 8;

  const status = element("p", "card-meta");

  const login = actionButton("Login", () => authenticate("login"));
  const register = actionButton(
    "Create Account",
    () => authenticate("register"),
    "gold-button"
  );

  async function authenticate(mode) {
    if (!email.value.trim() || password.value.length < 8) {
      status.textContent = "Enter a valid email and password.";
      return;
    }

    login.disabled = true;
    register.disabled = true;
    status.textContent = "Please wait...";

    try {
      const result = await apiRequest(
        mode === "login" ? "/users/login" : "/users/register",
        {
          method: "POST",
          body: JSON.stringify({
            email: email.value.trim(),
            password: password.value
          })
        }
      );

      if (result.token) {
        sessionStorage.setItem(STORAGE.userToken, result.token);
      }

      if (!getToken("user")) {
        throw new Error("Worker did not return a login token.");
      }

      password.value = "";
      await loadUser();
      closeModal();
      showToast(mode === "login" ? "Login successful" : "Account created");
    } catch (error) {
      status.textContent = error.message;
    } finally {
      login.disabled = false;
      register.disabled = false;
    }
  }

  box.append(email, password, login, register, status);
  openModal(box);
}

async function loadUser() {
  if (!getToken("user")) {
    state.user = null;
    state.subscription = { active: false, plan: "Free" };
    return;
  }

  try {
    const result = await apiRequest("/users/me");
    state.user = result.user || result;
    await loadSubscription();
  } catch (error) {
    sessionStorage.removeItem(STORAGE.userToken);
    state.user = null;
    state.subscription = { active: false, plan: "Free" };
    console.error("User session:", error);
  }
}

async function loadSubscription() {
  try {
    const result = await apiRequest("/subscription/status");

    state.subscription = {
      active: result.active === true || result.status === "active",
      plan: result.plan || "Free"
    };
  } catch {
    state.subscription = { active: false, plan: "Free" };
  }
}

function logoutUser() {
  sessionStorage.removeItem(STORAGE.userToken);
  state.user = null;
  state.subscription = { active: false, plan: "Free" };
  showToast("Logged out");
}

/* =========================================
   MOVIE DETAILS AND PLAYBACK
========================================= */

function showMovieDetails(id) {
  const movie = state.movies.find(item => item.id === String(id));
  if (!movie) return;

  const box = element("div");

  box.append(
    element("div", "eyebrow", `${movie.type} · ${movie.year}`),
    element("h2", "", movie.title),
    element("p", "", `${movie.genre} · ${movie.language} · ${movie.access}`),
    element("p", "", movie.description)
  );

  const actions = element("div", "card-actions");

  actions.appendChild(actionButton(
    state.watchlist.includes(movie.id) ? "Remove from My List" : "Add to My List",
    () => {
      toggleWatchlist(movie.id);
      closeModal();
    }
  ));

  if (movie.access === "premium" && !state.subscription.active) {
    actions.appendChild(actionButton(
      "Unlock Premium",
      () => {
        closeModal();
        choosePlan("Monthly");
      },
      "gold-button"
    ));
  } else if (movie.access === "premium") {
    actions.appendChild(actionButton(
      "Premium playback unavailable",
      () => showToast("A protected playback API is not configured.")
    ));
  } else if (movie.video) {
    actions.appendChild(actionButton(
      "Watch Video",
      () => openPlayer(movie)
    ));
  } else {
    actions.appendChild(actionButton(
      "Playback unavailable",
      () => showToast("No video URL configured.")
    ));
  }

  box.appendChild(actions);
  openModal(box);
}

function openPlayer(movie) {
  if (!movie.video || !validHttpsURL(movie.video)) {
    showToast("Valid HTTPS video URL required.");
    return;
  }

  const box = element("div");

  box.append(
    element("div", "eyebrow", "NOW PLAYING"),
    element("h2", "", movie.title)
  );

  const video = document.createElement("video");
  video.controls = true;
  video.playsInline = true;
  video.preload = "metadata";
  video.style.width = "100%";

  const source = document.createElement("source");
  source.src = movie.video;
  video.appendChild(source);
  box.appendChild(video);

  state.history = [
    { id: movie.id, title: movie.title, date: new Date().toISOString() },
    ...state.history.filter(item => String(item.id) !== movie.id)
  ].slice(0, 30);

  saveData();
  renderHistory();

  video.addEventListener("error", () => {
    showToast("Video could not be loaded.");
  });

  openModal(box);
  video.load();
}

/* =========================================
   RAZORPAY CHECKOUT
   Use Test Mode credentials for testing.
========================================= */

function loadRazorpayScript() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve();
      return;
    }

    let script = document.querySelector(
      'script[src*="checkout.razorpay.com"]'
    );

    if (script?.dataset.loaded === "true") {
      resolve();
      return;
    }

    if (!script) {
      script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
    }

    script.addEventListener("load", () => {
      script.dataset.loaded = "true";
      if (window.Razorpay) resolve();
      else reject(new Error("Razorpay Checkout failed to initialize."));
    }, { once: true });

    script.addEventListener("error", () => {
      reject(new Error("Could not load Razorpay Checkout."));
    }, { once: true });

    if (!script.isConnected) document.head.appendChild(script);
  });
}

async function choosePlan(plan) {
  if (plan === "Free") {
    showToast("Free catalogue selected.");
    closeModal();
    return;
  }

  if (!getToken("user")) {
    showToast("Please login before subscribing.");
    showAuth();
    return;
  }

  const planKey = String(plan).toLowerCase();

  if (!["monthly", "yearly"].includes(planKey)) {
    showToast("Invalid membership plan.");
    return;
  }

  const box = element("div");

  box.append(
    element("div", "eyebrow", "SIDDHARTH MEMBERSHIP"),
    element("h2", "", `${plan} Premium`),
    element("p", "", planKey === "monthly" ? "₹99 / month" : "₹999 / year"),
    element("p", "card-meta", "Razorpay Test Mode")
  );

  const payButton = actionButton(
    "Continue to Checkout",
    async () => {
      payButton.disabled = true;
      payButton.textContent = "Preparing checkout...";

      try {
        await loadRazorpayScript();

        const result = await apiRequest("/payment/create-order", {
          method: "POST",
          body: JSON.stringify({ plan: planKey })
        });

        if (!result.order?.id || !result.key_id) {
          throw new Error("Invalid Razorpay order response from Worker.");
        }

        const checkout = new window.Razorpay({
          key: result.key_id,
          amount: result.order.amount,
          currency: result.order.currency || "INR",
          name: "SIDDHARTH Entertainment",
          description: `${plan} Premium Membership`,
          order_id: result.order.id,

          handler: async response => {
            try {
              await apiRequest("/payment/verify", {
                method: "POST",
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature
                })
              });

              await loadSubscription();
              closeModal();

              showToast(
                state.subscription.active
                  ? "Payment verified. Premium activated."
                  : "Payment verified. Refresh membership status."
              );
            } catch (error) {
              showToast("Verification failed: " + error.message);
            }
          },

          modal: {
            ondismiss: () => showToast("Checkout closed.")
          },

          theme: { color: "#e50914" }
        });

        checkout.on("payment.failed", event => {
          showToast(event.error?.description || "Payment failed.");
        });

        closeModal();
        checkout.open();
      } catch (error) {
        showToast(error.message);
        payButton.disabled = false;
        payButton.textContent = "Continue to Checkout";
      }
    },
    "gold-button action"
  );

  box.appendChild(payButton);
  openModal(box);
}

/* =========================================
   ADMIN AUTHENTICATION
========================================= */

const adminSection = $("#admin");
const adminForm = $("#movieForm");
const adminList = $("#adminList");

let adminWarning = adminSection?.querySelector(".admin-warning");

if (adminSection && !adminWarning) {
  adminWarning = element("p", "admin-warning");
  adminSection.prepend(adminWarning);
}

const adminLoginPanel = element("div", "admin-login-panel");
const adminLoginForm = element("form", "admin-form");
const adminToolbar = element("div", "admin-toolbar");
const adminStatus = element(
  "p",
  "card-meta",
  "Administrator authenticated"
);

const usernameInput = element("input");
usernameInput.placeholder = "Admin username";
usernameInput.value = "admin";
usernameInput.required = true;

const passwordInput = element("input");
passwordInput.type = "password";
passwordInput.placeholder = "Admin password";
passwordInput.required = true;

const loginButton = element("button", "gold-button", "Admin Login");
loginButton.type = "submit";

const loginStatus = element("p", "card-meta");

adminLoginForm.append(usernameInput, passwordInput, loginButton);

adminLoginPanel.append(
  element("h3", "", "Administrator Login"),
  adminLoginForm,
  loginStatus
);

adminToolbar.append(
  adminStatus,
  actionButton("Logout", logoutAdmin, "outline-button")
);

if (adminSection) {
  adminSection.insertBefore(adminLoginPanel, adminWarning || null);

  if (adminForm) {
    adminSection.insertBefore(adminToolbar, adminForm);
  } else {
    adminSection.appendChild(adminToolbar);
  }
}

/* Admin button: create automatically if HTML does not contain it. */
let adminAccessButton = $("#adminAccessButton");

if (!adminAccessButton) {
  const headerActions = $(".header-actions");

  if (headerActions) {
    adminAccessButton = element(
      "button",
      "outline-button",
      "Admin Login"
    );
    adminAccessButton.id = "adminAccessButton";
    adminAccessButton.type = "button";
    headerActions.appendChild(adminAccessButton);
  }
}

function setAdminVisibility(active, showLogin = false) {
  state.adminAuthenticated = active;

  if (adminSection) {
    adminSection.classList.toggle("hidden", !active && !showLogin);
  }

  adminLoginPanel.classList.toggle("hidden", active || !showLogin);
  adminToolbar.classList.toggle("hidden", !active);

  if (adminForm) adminForm.classList.toggle("hidden", !active);
  if (adminList) adminList.classList.toggle("hidden", !active);

  if (adminWarning) {
    adminWarning.textContent = active
      ? "Administrator authenticated through Cloudflare."
      : "Administrator login is required.";
  }

  if (!active && showLogin) {
    loginStatus.textContent = "";
  }

  renderAdmin();
}

adminAccessButton?.addEventListener("click", () => {
  if (!adminSection) {
    showToast("Admin section missing from index.html.");
    return;
  }

  setAdminVisibility(false, true);
  adminSection.scrollIntoView({ behavior: "smooth" });
});

async function loginAdmin(event) {
  event.preventDefault();

  loginButton.disabled = true;
  loginStatus.textContent = "Verifying...";

  try {
    const result = await apiRequest("/admin/login", {
      method: "POST",
      body: JSON.stringify({
        username: usernameInput.value.trim(),
        password: passwordInput.value
      })
    }, "admin");

    if (!result.token) {
      throw new Error("Admin token missing from Worker response.");
    }

    sessionStorage.setItem(STORAGE.adminToken, result.token);
    passwordInput.value = "";

    const verify = await apiRequest("/admin/verify", {}, "admin");

    if (verify.authenticated !== true) {
      throw new Error("Admin verification failed.");
    }

    setAdminVisibility(true);
    await loadMovies();
    showToast("Admin login successful.");
  } catch (error) {
    sessionStorage.removeItem(STORAGE.adminToken);
    setAdminVisibility(false, true);
    loginStatus.textContent = error.message;
    showToast(error.message);
  } finally {
    loginButton.disabled = false;
  }
}

function logoutAdmin() {
  sessionStorage.removeItem(STORAGE.adminToken);
  passwordInput.value = "";
  setAdminVisibility(false, false);
  showToast("Admin logged out.");
}

adminLoginForm.addEventListener("submit", loginAdmin);

async function verifyAdmin() {
  if (!getToken("admin")) {
    setAdminVisibility(false, false);
    return;
  }

  try {
    const result = await apiRequest("/admin/verify", {}, "admin");
    setAdminVisibility(result.authenticated === true);
  } catch {
    sessionStorage.removeItem(STORAGE.adminToken);
    setAdminVisibility(false, false);
  }
}

/* =========================================
   ADMIN MOVIE MANAGEMENT
========================================= */

function renderAdmin() {
  if (!adminList) return;

  adminList.replaceChildren();

  if (!state.adminAuthenticated) return;

  state.movies.forEach(movie => {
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
  if (!state.adminAuthenticated) return;

  const movie = state.movies.find(item => item.id === String(id));

  if (!movie || !confirm(`Delete "${movie.title}"?`)) return;

  try {
    await apiRequest(`/movies/${encodeURIComponent(id)}`, {
      method: "DELETE"
    }, "admin");

    state.watchlist = state.watchlist.filter(item => item !== String(id));
    state.history = state.history.filter(
      item => String(item.id) !== String(id)
    );

    saveData();
    await loadMovies();
    showToast("Movie deleted.");
  } catch (error) {
    showToast(error.message);
  }
}

if (adminForm) {
  adminForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!state.adminAuthenticated) {
      showToast("Admin login required.");
      return;
    }

    const title = $("#movieTitle")?.value.trim() || "";
    const genre = $("#movieGenre")?.value.trim() || "";
    const language = $("#movieLanguage")?.value.trim() || "";
    const year = Number($("#movieYear")?.value);
    const type = $("#movieType")?.value || "Movie";
    const access = $("#movieAccess")?.value || "free";
    const poster = $("#moviePoster")?.value.trim() || "";
    const video = $("#movieVideo")?.value.trim() || "";
    const description = $("#movieDescription")?.value.trim() || "";

    if (!title || !genre || !language || !description) {
      showToast("Complete all required fields.");
      return;
    }

    if (!Number.isInteger(year) || year < 1888 || year > 2100) {
      showToast("Enter a valid release year.");
      return;
    }

    if (!validHttpsURL(poster) || !validHttpsURL(video)) {
      showToast("Media URLs must use HTTPS.");
      return;
    }

    const submit = adminForm.querySelector('[type="submit"]');
    if (submit) submit.disabled = true;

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
      }, "admin");

      adminForm.reset();

      const languageField = $("#movieLanguage");
      if (languageField) languageField.value = "English";

      await loadMovies();
      showToast("Movie added to database.");
    } catch (error) {
      showToast(error.message);
    } finally {
      if (submit) submit.disabled = false;
    }
  });
}

/* =========================================
   PROFILE AND HISTORY
========================================= */

function editProfile() {
  if (!getToken("user")) {
    showAuth();
    return;
  }

  const box = element("div");

  box.append(
    element("div", "eyebrow", "YOUR ACCOUNT"),
    element("h2", "", state.user?.email || "Member Account"),
    element(
      "p",
      "",
      `Membership: ${state.subscription.active ? state.subscription.plan : "Free"}`
    )
  );

  box.appendChild(actionButton("Refresh Membership", async () => {
    await loadSubscription();
    closeModal();
    editProfile();
  }));

  box.appendChild(actionButton("Logout", () => {
    logoutUser();
    closeModal();
  }, "outline-button"));

  openModal(box);
}

function renderHistory() {
  const list = $("#historyList");
  if (!list) return;

  list.replaceChildren();

  state.history.forEach(item => {
    const row = element("div", "history-item");
    const info = element("div");

    info.appendChild(element("strong", "", item.title));

    const date = new Date(item.date);

    info.appendChild(element(
      "p",
      "card-meta",
      isNaN(date.getTime()) ? "" : date.toLocaleString()
    ));

    const movie = state.movies.find(m => m.id === String(item.id));

    row.append(
      info,
      actionButton("Watch Again", () => {
        if (movie) showMovieDetails(movie.id);
        else showToast("Title unavailable.");
      })
    );

    list.appendChild(row);
  });

  if (!state.history.length) {
    list.appendChild(
      element("p", "empty-message", "No viewing history yet.")
    );
  }
}

/* =========================================
   EVENTS
========================================= */

[
  "#searchInput",
  "#genreFilter",
  "#languageFilter",
  "#typeFilter",
  "#sortFilter"
].forEach(selector => {
  const input = $(selector);
  if (!input) return;

  input.addEventListener("input", renderMovies);
  input.addEventListener("change", renderMovies);
});

$("#clearSearch")?.addEventListener("click", () => {
  const defaults = {
    "#searchInput": "",
    "#genreFilter": "all",
    "#languageFilter": "all",
    "#typeFilter": "all",
    "#sortFilter": "latest"
  };

  Object.entries(defaults).forEach(([selector, value]) => {
    const input = $(selector);
    if (input) input.value = value;
  });

  renderMovies();
});

$("#searchFocus")?.addEventListener("click", () => {
  $("#searchInput")?.focus();
  $("#movies")?.scrollIntoView({ behavior: "smooth" });
});

$("#profileButton")?.addEventListener("click", editProfile);
$("#editProfile")?.addEventListener("click", editProfile);

$("#clearHistory")?.addEventListener("click", () => {
  state.history = [];
  saveData();
  renderHistory();
  showToast("History cleared.");
});

$("#modalClose")?.addEventListener("click", closeModal);

$("#modal")?.addEventListener("click", event => {
  if (event.target === $("#modal")) closeModal();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeModal();
});

document.querySelectorAll(".plan-action").forEach(button => {
  button.addEventListener("click", () => {
    choosePlan(button.dataset.plan);
  });
});

/* =========================================
   REFRESH + START
========================================= */

function refreshAll() {
  renderMovies();
  renderWatchlist();
  renderHistory();
  renderAdmin();
}

async function initializeApp() {
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  refreshAll();
  setAdminVisibility(false, false);

  await loadMovies();
  await loadUser();
  await verifyAdmin();

  console.log("SIDDHARTH Entertainment initialized.");
}

initializeApp();
