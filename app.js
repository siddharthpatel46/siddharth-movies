
const movies = [
  {
    title: "Beyond The Frame",
    genre: "Drama",
    year: 2026
  },
  {
    title: "Midnight Signal",
    genre: "Thriller",
    year: 2026
  },
  {
    title: "The Last Journey",
    genre: "Action",
    year: 2025
  },
  {
    title: "Quiet Earth",
    genre: "Drama",
    year: 2025
  },
  {
    title: "City Stories",
    genre: "Comedy",
    year: 2026
  },
  {
    title: "Hidden World",
    genre: "Adventure",
    year: 2025
  }
];

const grid = document.getElementById("movieGrid");

function displayMovies(data) {
  grid.innerHTML = "";

  data.forEach(movie => {
    const card = document.createElement("div");
    card.className = "movie-card";

    const poster = document.createElement("div");
    poster.className = "movie-poster";
    poster.textContent = movie.title;

    const info = document.createElement("div");
    info.className = "movie-info";

    const title = document.createElement("h3");
    title.textContent = movie.title;

    const details = document.createElement("p");
    details.textContent =
      movie.genre + " • " + movie.year;

    info.append(title, details);
    card.append(poster, info);
    grid.appendChild(card);
  });
}

displayMovies(movies);

document
  .getElementById("searchInput")
  .addEventListener("input", event => {
    const value = event.target.value.toLowerCase();

    const filtered = movies.filter(movie =>
      movie.title.toLowerCase().includes(value) ||
      movie.genre.toLowerCase().includes(value)
    );

    displayMovies(filtered);
  });

document
  .getElementById("loginBtn")
  .addEventListener("click", () => {
    alert("Secure login will be added with Firebase.");
  });
