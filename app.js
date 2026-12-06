
"use strict";

/* =========================================
   SIDDHARTH ENTERTAINMENT
   Cloudflare Worker + D1 + Razorpay
========================================= */

const API_URL = "https://super-term-26c2.modelsiddu061.workers.dev";

const STORAGE = {
  watchlist: "siddharth_enterprise_watchlist",
  history: "siddharth_enterprise_history",
  profile: "siddharth_enterprise_profile",
  userToken: "siddharth_user_session_token",
  adminToken: "siddharth_admin_session_token"
};

const $ = selector => document.querySelector(selector);

const grid = $("#movieGrid");
const watchlistGrid = $("#watchlistGrid");
const modal = $("#modal");
const modalContent = $("#modalContent");
const adminSection = $("#admin");
const adminForm = $("#movieForm");
const adminList = $("#adminList");

let movies = [];
let watchlist = loadData(STORAGE.watchlist, []).map(String);
let history = loadData(STORAGE.history, []);
let user = null;
let subscription = { active: false, plan: "Free" };
let adminAuthenticated = false;

function loadData(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveData() {
  localStorage.setItem(STORAGE.watchlist, JSON.stringify(watchlist));
  localStorage.setItem(STORAGE.history, JSON.stringify(history));
}

function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function actionButton(label, callback, className = "small-action") {
  const button = element("button", className, label);
  button.type = "button";
  button.addEventListener("click", callback);
  return button;
}

function openModal(content) {
  modalContent.replaceChildren(content);
  modal.classList.remove("hidden");
}

function closeModal() {
  modal.classList.add("hidden");
  modalContent.replaceChildren();
}

function getToken(type) {
  return sessionStorage.getItem(
    type === "admin" ? STORAGE.adminToken : STORAGE.userToken
  ) || "";
}

async function apiRequest(path, options = {}, auth = "user") {
  const token = getToken(auth);
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };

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
    const result = await apiRequest("/movies", {}, "user");
    if (!Array.isArray(result.movies)) throw new Error("Invalid movie response");

    movies = result.movies.map(normalizeMovie);
    const validIds = new Set(movies.map(movie => movie.id));
    watchlist = watchlist.filter(id => validIds.has(id));

    saveData();
    refreshAll();
  } catch (error) {
    console.error(error);
    showToast("Movie loading failed: " + error.message);
  }
}

function getFilteredMovies() {
  const search = $("#searchInput").value.toLowerCase().trim();
  const genre = $("#genreFilter").value;
  const language = $("#languageFilter").value;
  const type = $("#typeFilter").value;
  const sort = $("#sortFilter").value;

  const result = movies.filter(movie => {
    const text = `${movie.title} ${movie.genre} ${movie.language} ${movie.description}`.toLowerCase();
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
  info.appendChild(element("p", "card-meta",
    `${movie.genre} · ${movie.language} · ${movie.year}`));
  info.appendChild(element("p", "access-tag",
    `${movie.type.toUpperCase()} · ${movie.access.toUpperCase()}`));

  const actions = element("div", "card-actions");

  actions.append(
    actionButton("Details", () => showMovieDetails(movie.id)),
    actionButton(
      watchlist.includes(movie.id) ? "Saved ✓" : "+ My List",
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

  filtered.forEach(movie => grid.appendChild(createMovieCard(movie)));

  $("#resultCount").textContent = `${filtered.length} titles`;
  $("#emptyState").classList.toggle("hidden", filtered.length > 0);
}

function renderWatchlist() {
  watchlistGrid.replaceChildren();

  const saved = movies.filter(movie => watchlist.includes(movie.id));
  saved.forEach(movie => watchlistGrid.appendChild(createMovieCard(movie)));

  $("#watchlistEmpty").classList.toggle("hidden", saved.length > 0);
}

function toggleWatchlist(id) {
  id = String(id);

  watchlist = watchlist.includes(id)
    ? watchlist.filter(item => item !== id)
    : [...watchlist, id];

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
  password.placeholder = "Password";
  password.required = true;
  password.minLength = 8;

  const status = element("p", "card-meta");

  const login = actionButton("Login", () => authenticate("login"));
  const register = actionButton("Create Account", () => authenticate("register"), "gold-button");

  async function authenticate(mode) {
    if (!email.value.trim() || password.value.length < 8) {
      status.textContent = "Enter a valid email and password (minimum 8 characters).";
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
        },
        "user"
      );

      if (result.token) {
        sessionStorage.setItem(STORAGE.userToken, result.token);
      }

      if (!getToken("user")) {
        throw new Error("Server did not return a login token. Check Worker response.");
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
    user = null;
    subscription = { active: false, plan: "Free" };
    return;
  }

  try {
    const result = await apiRequest("/users/me");
    user = result.user || result;
    await loadSubscription();
  } catch {
    sessionStorage.removeItem(STORAGE.userToken);
    user = null;
    subscription = { active: false, plan: "Free" };
  }
}

async function loadSubscription() {
  try {
    const result = await apiRequest("/subscription/status");
    subscription = {
      active: result.active === true || result.status === "active",
      plan: result.plan || "Free"
    };
  } catch {
    subscription = { active: false, plan: "Free" };
  }
}

function logoutUser() {
  sessionStorage.removeItem(STORAGE.userToken);
  user = null;
  subscription = { active: false, plan: "Free" };
  showToast("Logged out");
}

/* =========================================
   MOVIE DETAILS AND PLAYBACK
========================================= */

function showMovieDetails(id) {
  const movie = movies.find(item => item.id === String(id));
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
    watchlist.includes(movie.id) ? "Remove from My List" : "Add to My List",
    () => {
      toggleWatchlist(movie.id);
      closeModal();
    }
  ));

  if (movie.access === "premium" && !subscription.active) {
    actions.appendChild(actionButton(
      "Unlock Premium",
      () => {
        closeModal();
        choosePlan("Monthly");
      },
      "gold-button"
    ));
  } else if (movie.video && movie.access === "free") {
    actions.appendChild(actionButton(
      "Watch Video",
      () => openPlayer(movie)
    ));
  } else if (movie.access === "premium") {
    actions.appendChild(actionButton(
      "Premium playback unavailable",
      () => showToast("Protected playback endpoint is not configured.")
    ));
  } else {
    actions.appendChild(actionButton(
      "Playback unavailable",
      () => showToast("No authorized video URL configured")
    ));
  }

  box.appendChild(actions);
  openModal(box);
}

function openPlayer(movie) {
  if (!movie.video || !validHttpsURL(movie.video)) {
    showToast("Valid HTTPS video URL required");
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

  history = [
    { id: movie.id, title: movie.title, date: new Date().toISOString() },
    ...history.filter(item => String(item.id) !== movie.id)
  ].slice(0, 30);

  saveData();
  renderHistory();

  video.addEventListener("error", () => showToast("Video could not be loaded"));
  openModal(box);
  video.load();
}

/* =========================================
   RAZORPAY CHECKOUT
========================================= */

async function choosePlan(plan) {
  if (plan === "Free") {
    showToast("Free catalogue selected");
    closeModal();
    return;
  }

  if (!getToken("user")) {
    showToast("Please login before subscribing");
    showAuth();
    return;
  }

  const planKey = plan.toLowerCase();
  if (!["monthly", "yearly"].includes(planKey)) {
    showToast("Invalid membership plan");
    return;
  }

  const box = element("div");
  box.append(
    element("div", "eyebrow", "SIDDHARTH MEMBERSHIP"),
    element("h2", "", `${plan} Premium`),
    element("p", "", plan === "Monthly" ? "₹99 / month" : "₹999 / year"),
    element("p", "card-meta", "Razorpay Test Mode checkout")
  );

  const payButton = actionButton("Continue to Checkout", async () => {
    payButton.disabled = true;
    payButton.textContent = "Creating order...";

    try {
      const order = await apiRequest("/payment/create-order", {
        method: "POST",
        body: JSON.stringify({ plan: planKey })
      });

      if (!order.order || !order.order.id) {
        throw new Error("Worker did not return a valid Razorpay order");
      }

      if (!window.Razorpay) {
        throw new Error("Razorpay Checkout script is missing from index.html");
      }

      const options = {
        key: order.key_id,
        amount: order.order.amount,
        currency: order.order.currency || "INR",
        name: "SIDDHARTH Entertainment",
        description: `${plan} Premium Membership`,
        order_id: order.order.id,
        handler: async function (response) {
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
            showToast(subscription.active
              ? "Payment verified. Premium activated."
              : "Payment verified. Refresh membership status.");
          } catch (error) {
            showToast("Payment verification failed: " + error.message);
          }
        },
        modal: {
          ondismiss: () => showToast("Checkout closed")
        },
        theme: { color: "#D6AE62" }
      };

      const checkout = new window.Razorpay(options);
      checkout.on("payment.failed", event => {
        showToast(event.error?.description || "Payment failed");
      });
      checkout.open();
      closeModal();
    } catch (error) {
      showToast(error.message);
      payButton.disabled = false;
      payButton.textContent = "Continue to Checkout";
    }
  }, "gold-button action");

  box.appendChild(payButton);
  openModal(box);
}

/* =========================================
   ADMIN AUTHENTICATION
========================================= */

const adminWarning = adminSection.querySelector(".admin-warning");
const adminLoginPanel = element("div", "admin-login-panel");
const adminLoginForm = element("form", "admin-form");
const adminToolbar = element("div", "admin-toolbar");
const adminStatus = element("p", "card-meta", "Administrator authenticated");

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

adminSection.insertBefore(adminLoginPanel, adminWarning);
adminSection.insertBefore(adminToolbar, adminForm);

function setAdminVisibility(active) {
  adminAuthenticated = active;
  adminLoginPanel.classList.toggle("hidden", active);
  adminToolbar.classList.toggle("hidden", !active);
  adminForm.classList.toggle("hidden", !active);
  adminList.classList.toggle("hidden", !active);

  adminWarning.textContent = active
    ? "Administrator authenticated through Cloudflare."
    : "Administrator login is required.";

  renderAdmin();
}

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

    if (!result.token) throw new Error("Admin token missing");

    sessionStorage.setItem(STORAGE.adminToken, result.token);
    passwordInput.value = "";

    const verify = await apiRequest("/admin/verify", {}, "admin");
    if (verify.authenticated !== true) throw new Error("Admin verification failed");

    setAdminVisibility(true);
    await loadMovies();
    showToast("Admin login successful");
  } catch (error) {
    sessionStorage.removeItem(STORAGE.adminToken);
    loginStatus.textContent = error.message;
    showToast(error.message);
  } finally {
    loginButton.disabled = false;
  }
}

function logoutAdmin() {
  sessionStorage.removeItem(STORAGE.adminToken);
  passwordInput.value = "";
  setAdminVisibility(false);
  showToast("Admin logged out");
}

adminLoginForm.addEventListener("submit", loginAdmin);

async function verifyAdmin() {
  if (!getToken("admin")) {
    setAdminVisibility(false);
    return;
  }

  try {
    const result = await apiRequest("/admin/verify", {}, "admin");
    setAdminVisibility(result.authenticated === true);
  } catch {
    sessionStorage.removeItem(STORAGE.adminToken);
    setAdminVisibility(false);
  }
}

/* =========================================
   ADMIN MOVIE MANAGEMENT
========================================= */

function renderAdmin() {
  adminList.replaceChildren();
  if (!adminAuthenticated) return;

  movies.forEach(movie => {
    const row = element("div", "admin-row");
    const info = element("div");

    info.append(
      element("strong", "", movie.title),
      element("p", "card-meta", `${movie.genre} · ${movie.year} · ${movie.access}`)
    );

    row.append(
      info,
      actionButton("Delete", () => deleteMovie(movie.id))
    );
    adminList.appendChild(row);
  });
}

async function deleteMovie(id) {
  if (!adminAuthenticated) return;

  const movie = movies.find(item => item.id === String(id));
  if (!movie || !confirm(`Delete "${movie.title}"?`)) return;

  try {
    await apiRequest(`/movies/${encodeURIComponent(id)}`, {
      method: "DELETE"
    }, "admin");

    watchlist = watchlist.filter(item => item !== String(id));
    history = history.filter(item => String(item.id) !== String(id));

    saveData();
    await loadMovies();
    showToast("Movie deleted");
  } catch (error) {
    showToast(error.message);
  }
}

adminForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!adminAuthenticated) return showToast("Admin login required");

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
    return showToast("Complete all required fields");
  }

  if (!Number.isInteger(year) || year < 1888 || year > 2100) {
    return showToast("Enter a valid release year");
  }

  if (!validHttpsURL(poster) || !validHttpsURL(video)) {
    return showToast("Media URLs must use HTTPS");
  }

  const submit = adminForm.querySelector('[type="submit"]');
  submit.disabled = true;

  try {
    await apiRequest("/movies", {
      method: "POST",
      body: JSON.stringify({
        title, genre, language, year, type, access, description,
        poster_url: poster,
        video_url: video
      })
    }, "admin");

    adminForm.reset();
    $("#movieLanguage").value = "English";
    await loadMovies();
    showToast("Movie added to database");
  } catch (error) {
    showToast(error.message);
  } finally {
    submit.disabled = false;
  }
});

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
    element("h2", "", user?.email || "Member Account"),
    element("p", "", `Membership: ${subscription.active ? subscription.plan : "Free"}`)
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
  list.replaceChildren();

  history.forEach(item => {
    const row = element("div", "history-item");
    const info = element("div");
    info.appendChild(element("strong", "", item.title));

    const date = new Date(item.date);
    info.appendChild(element("p", "card-meta",
      isNaN(date.getTime()) ? "" : date.toLocaleString()));

    const movie = movies.find(m => m.id === String(item.id));
    row.append(
      info,
      actionButton("Watch Again", () => {
        if (movie) showMovieDetails(movie.id);
        else showToast("Title unavailable");
      })
    );
    list.appendChild(row);
  });

  if (!history.length) {
    list.appendChild(element("p", "empty-message", "No viewing history yet."));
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

$("#profileButton").addEventListener("click", editProfile);
$("#editProfile").addEventListener("click", editProfile);

$("#clearHistory").addEventListener("click", () => {
  history = [];
  saveData();
  renderHistory();
  showToast("History cleared");
});

$("#modalClose").addEventListener("click", closeModal);
modal.addEventListener("click", event => {
  if (event.target === modal) closeModal();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeModal();
});

document.querySelectorAll(".plan-action").forEach(button => {
  button.addEventListener("click", () => choosePlan(button.dataset.plan));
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
  $("#year").textContent = new Date().getFullYear();

  if (!document.querySelector('script[src*="checkout.razorpay.com"]')) {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.head.appendChild(script);
  }

  refreshAll();
  setAdminVisibility(false);

  await loadMovies();
  await loadUser();
  await verifyAdmin();

  console.log("SIDDHARTH Entertainment initialized.");
}

initializeApp();
