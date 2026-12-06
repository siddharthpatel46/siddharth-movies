
"use strict";

/* =========================================
   SIDDHARTH ENTERTAINMENT
   Cloudflare Worker + D1 + Razorpay Test Mode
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

let razorpayLoading = null;

/* =========================================
   STORAGE + HELPERS
========================================= */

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

  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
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

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers
    });
  } catch (error) {
    console.error("API NETWORK ERROR:", error);
    throw new Error("Server connection failed. Please try again.");
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.error || `Server error (${response.status})`
    );

    error.status = response.status;
    error.requestId = data.requestId || null;

    console.error("API ERROR:", {
      path,
      status: response.status,
      response: data
    });

    throw error;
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
      throw new Error("Worker response does not contain movies.");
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

  filtered.forEach(movie => {
    grid.appendChild(createMovieCard(movie));
  });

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
  email.autocomplete = "email";

  const password = element("input");
  password.type = "password";
  password.placeholder = "Password (minimum 10 characters)";
  password.required = true;
  password.minLength = 10;
  password.maxLength = 128;
  password.autocomplete = "current-password";

  const status = element("p", "card-meta");

  const login = actionButton(
    "Login",
    () => authenticate("login")
  );

  const register = actionButton(
    "Create Account",
    () => authenticate("register"),
    "gold-button"
  );

  async function authenticate(mode) {
    const cleanEmail = email.value.trim().toLowerCase();

    if (!cleanEmail) {
      status.textContent = "Enter your email address.";
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      status.textContent = "Enter a valid email address.";
      return;
    }

    if (password.value.length < 10 || password.value.length > 128) {
      status.textContent = "Password must be 10 to 128 characters.";
      return;
    }

    login.disabled = true;
    register.disabled = true;
    status.textContent = "Please wait...";

    try {
      const endpoint = mode === "login"
        ? "/users/login"
        : "/users/register";

      const result = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify({
          email: cleanEmail,
          password: password.value
        })
      });

      if (!result.token) {
        throw new Error("Worker did not return a login token.");
      }

      sessionStorage.setItem(STORAGE.userToken, result.token);

      password.value = "";

      await loadUser();

      if (!state.user) {
        throw new Error("Account session could not be loaded.");
      }

      closeModal();

      showToast(
        mode === "login"
          ? "Login successful"
          : "Account created successfully"
      );

    } catch (error) {
      console.error("AUTHENTICATION ERROR:", error);

      let message = error.message;

      if (error.requestId) {
        message += ` (Request ID: ${error.requestId})`;
      }

      status.textContent = message;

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
    console.error("User session:", error);

    sessionStorage.removeItem(STORAGE.userToken);

    state.user = null;
    state.subscription = { active: false, plan: "Free" };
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

  loadMovies();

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
    state.watchlist.includes(movie.id)
      ? "Remove from My List"
      : "Add to My List",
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
        choosePlan("monthly");
      },
      "gold-button"
    ));

  } else if (movie.access === "premium" && movie.video) {
    actions.appendChild(actionButton(
      "Watch Premium Video",
      () => openPlayer(movie),
      "gold-button"
    ));

  } else if (movie.access === "premium") {
    actions.appendChild(actionButton(
      "Premium video unavailable",
      () => showToast("No protected video URL was returned.")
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

  if (movie.access === "premium" && !state.subscription.active) {
    showToast("Active Premium membership required.");
    choosePlan("monthly");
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
    {
      id: movie.id,
      title: movie.title,
      date: new Date().toISOString()
    },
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
   TEST MODE ONLY
========================================= */

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();

  if (razorpayLoading) return razorpayLoading;

  razorpayLoading = new Promise((resolve, reject) => {
    const script = document.createElement("script");

    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;

    script.onload = () => {
      if (window.Razorpay) {
        resolve();
      } else {
        reject(new Error("Razorpay Checkout failed to load."));
      }
    };

    script.onerror = () => {
      razorpayLoading = null;
      reject(new Error("Could not load Razorpay Checkout."));
    };

    document.head.appendChild(script);
  });

  return razorpayLoading;
}

function normalizePlan(plan) {
  const value = String(plan || "").toLowerCase();

  if (value.includes("year")) return "yearly";
  if (value.includes("month")) return "monthly";
  if (value === "free") return "free";

  return value;
}

async function choosePlan(plan) {
  const selectedPlan = normalizePlan(plan);

  if (selectedPlan === "free") {
    showToast("Free catalogue selected.");
    closeModal();
    return;
  }

  if (!["monthly", "yearly"].includes(selectedPlan)) {
    showToast("Invalid subscription plan.");
    return;
  }

  if (!getToken("user")) {
    showToast("Please login before subscribing.");
    showAuth();
    return;
  }

  try {
    showToast("Preparing secure payment...");

    await loadRazorpay();

    const orderResult = await apiRequest("/payment/create-order", {
      method: "POST",
      body: JSON.stringify({
        plan: selectedPlan
      })
    });

    const orderData = orderResult.order || orderResult;

    const keyId =
      orderResult.keyId ||
      orderResult.key_id ||
      orderResult.key ||
      orderData.keyId ||
      orderData.key_id;

    const orderId =
      orderResult.orderId ||
      orderResult.order_id ||
      orderData.id;

    const amount = Number(
      orderResult.amount ?? orderData.amount
    );

    const currency =
      orderResult.currency ||
      orderData.currency ||
      "INR";

    if (!keyId || !orderId || !Number.isFinite(amount) || amount <= 0) {
      console.error("Invalid create-order response:", orderResult);
      throw new Error("Invalid payment order response from server.");
    }

    const options = {
      key: keyId,
      amount,
      currency,
      name: "SIDDHARTH ENTERTAINMENT",
      description: selectedPlan === "monthly"
        ? "Monthly Premium Membership"
        : "Yearly Premium Membership",

      order_id: orderId,

      prefill: {
        email: orderResult.email || state.user?.email || ""
      },

      theme: {
        color: "#d5b477"
      },

      handler: async function (paymentResponse) {
        try {
          showToast("Verifying payment securely...");

          const verification = await apiRequest("/payment/verify", {
            method: "POST",
            body: JSON.stringify({
              razorpay_order_id: paymentResponse.razorpay_order_id,
              razorpay_payment_id: paymentResponse.razorpay_payment_id,
              razorpay_signature: paymentResponse.razorpay_signature
            })
          });

          if (
            verification.success === false ||
            verification.verified === false
          ) {
            throw new Error(
              verification.message || "Payment verification failed."
            );
          }

          await loadSubscription();

          if (!state.subscription.active) {
            throw new Error(
              "Payment received, but subscription is not active yet. Refresh membership status."
            );
          }

          await loadMovies();

          closeModal();

          showToast("Premium membership activated successfully!");

          editProfile();

        } catch (error) {
          console.error("PAYMENT VERIFICATION ERROR:", error);

          showToast("Verification error: " + error.message);
        }
      },

      modal: {
        ondismiss: function () {
          showToast("Payment window closed.");
        }
      }
    };

    const checkout = new window.Razorpay(options);

    checkout.on("payment.failed", function (response) {
      console.error("RAZORPAY PAYMENT FAILED:", response.error);

      showToast(
        response.error?.description || "Payment failed. Please try again."
      );
    });

    checkout.open();

  } catch (error) {
    console.error("SUBSCRIPTION ERROR:", error);

    showToast("Payment error: " + error.message);
  }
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
usernameInput.autocomplete = "username";

const passwordInput = element("input");
passwordInput.type = "password";
passwordInput.placeholder = "Admin password";
passwordInput.required = true;
passwordInput.autocomplete = "current-password";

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
    await loadMovies();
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

    const movie = state.movies.find(
      m => m.id === String(item.id)
    );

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

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  refreshAll();

  setAdminVisibility(false, false);

  await loadMovies();
  await loadUser();
  await verifyAdmin();

  console.log("SIDDHARTH Entertainment initialized.");
}

initializeApp();
