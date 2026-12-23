// =====================================================
// STATE
// =====================================================

let players = [];
let selectedUnit = "all";
let selectedPosition = null;
let searchQuery = "";

const placedPlayers = new Set();
const playerNotes = {};

const favorites = new Set();
const busts = new Set();
const reviews = new Set();

const evaluations = {};
let gradeFormulas = {};

const savedFavorites = localStorage.getItem("favorites");
if (savedFavorites) JSON.parse(savedFavorites).forEach(id => favorites.add(id));

const savedBusts = localStorage.getItem("busts");
if (savedBusts) JSON.parse(savedBusts).forEach(id => busts.add(id));

const savedReviews = localStorage.getItem("reviews");
if (savedReviews) JSON.parse(savedReviews).forEach(id => reviews.add(id));

// Keep Favorites and Watchlist order independently in localStorage.
function getPlayersInSavedOrder(storageKey, membershipSet) {
    let savedOrder = [];

    try {
        savedOrder = JSON.parse(
            localStorage.getItem(storageKey) || "[]"
        );
    } catch {
        savedOrder = [];
    }

    const members = players.filter(player =>
        membershipSet.has(player.id)
    );

    const byId = new Map(
        members.map(player => [player.id, player])
    );

    const ordered = savedOrder
        .map(id => byId.get(id))
        .filter(Boolean);

    const included = new Set(
        ordered.map(player => player.id)
    );

    // Add newly favorited or watchlisted players at the end.
    members.forEach(player => {
        if (!included.has(player.id)) {
            ordered.push(player);
        }
    });

    return ordered;
}

function saveListOrder(listId, storageKey) {
    const list = document.getElementById(listId);
    if (!list) return;

    const order = [
        ...list.querySelectorAll(
            ".player-card[data-player-id]"
        )
    ].map(card => card.dataset.playerId);

    localStorage.setItem(
        storageKey,
        JSON.stringify(order)
    );
}

Object.assign(playerNotes,
    JSON.parse(localStorage.getItem("playerNotes") || "{}")
);

// =====================================================
// CONSTANTS
// =====================================================

const positionsByUnit = {
    offense: ["QB", "RB", "WR", "TE", "OT", "IOL"],
    defense: ["EDGE", "IDL", "LB", "CB", "S"],
    special: ["K", "P", "LS"]
};

const roundTitles = {
    1: "1st Round",
    2: "2nd Round",
    3: "3rd Round",
    4: "4th Round",
    5: "5th Round",
    6: "6th Round",
    7: "7th Round",
    8: "UDFA"
};


// =====================================================
// INIT
// =====================================================

async function loadPlayers() {
    const playersRes = await fetch("./data/players.json");
    players = await playersRes.json();

    const formulasRes = await fetch("./data/gradeFormulas.json");
    gradeFormulas = await formulasRes.json();
    /* Switch back once finished updating json
    const savedFormulas = localStorage.getItem("gradeFormulas");
    if(savedFormulas){
        gradeFormulas = JSON.parse(savedFormulas);
    }
    else{
        const formulasRes = await fetch("./data/gradeFormulas.json");
        gradeFormulas = await formulasRes.json();
    }
    */

    const savedEvaluations = localStorage.getItem("evaluations");
    if (savedEvaluations) {
        Object.assign(evaluations, JSON.parse(savedEvaluations));
    }

    requestAnimationFrame(() => {
        selectUnit("all");
        loadBoard();
        refreshAllCardGrades();
    });
}

document.addEventListener("DOMContentLoaded", () => {
    loadPlayers();

    const favoritesBtn = document.getElementById("favorites-tab-btn");
    const backBtn = document.getElementById("favorites-back-to-board-btn");

    const watchlistBtn = document.getElementById("watchlist-tab-btn");
    const watchBackBtn = document.getElementById("watchlist-back-to-board-btn")

    favoritesBtn.addEventListener("click", openFavorites);
    watchlistBtn.addEventListener("click", openWatchlist);

    backBtn.addEventListener("click", closeFavorites);
    watchBackBtn.addEventListener("click", closeWatchlist);
});


// =====================================================
// SIDEBAR FILTERING
// =====================================================

function handleSearch(value) {
    searchQuery = value.toLowerCase();
    renderSidebarPlayers(selectedUnit, selectedPosition);
}

function selectUnit(unit) {
    selectedUnit = unit;
    selectedPosition = null;

    const positionContainer = document.getElementById("position-buttons");
    positionContainer.innerHTML = "";

    if (unit !== "all") {
        positionsByUnit[unit].forEach(pos => {
            const btn = document.createElement("button");
            btn.innerText = pos;
            btn.onclick = () => selectPosition(pos);
            positionContainer.appendChild(btn);
        });
    }

    renderSidebarPlayers(unit);
}

function selectPosition(position) {
    selectedPosition = position;
    renderSidebarPlayers(selectedUnit, position);
}


// =====================================================
// SIDEBAR RENDERING
// =====================================================

function renderSidebarPlayers(filterUnit = null, filterPosition = null) {
    const playerList = document.getElementById("player-list");
    if (!playerList) return;
    playerList.innerHTML = "";

    const unitFilter = filterUnit || selectedUnit;
    const positionFilter = filterPosition || selectedPosition;

    // Sorting is deliberately limited to unplaced players in the sidebar.
    // Board placements, Favorites, and Watchlist keep their own saved order.
    const positionOrder = [
        ...positionsByUnit.offense,
        ...positionsByUnit.defense,
        ...positionsByUnit.special
    ];
    const sortMode = (() => {
        try {
            return JSON.parse(localStorage.getItem("bigBoardSettings") || "{}").sidebarSort || "name";
        } catch {
            return "name";
        }
    })();

    const sidebarPlayers = players.filter(p => {
        if (placedPlayers.has(p.id)) return false;
        if (unitFilter !== "all" && !p.unit.includes(unitFilter)) return false;
        if (positionFilter && p.position !== positionFilter && p.secondaryPosition !== positionFilter) return false;
        if (searchQuery && !p.name.toLowerCase().includes(searchQuery)) return false;
        return true;
    });

    sidebarPlayers.sort((a, b) => {
        if (sortMode === "position") {
            const aPos = positionOrder.indexOf(a.position);
            const bPos = positionOrder.indexOf(b.position);
            const positionCompare = (aPos < 0 ? 999 : aPos) - (bPos < 0 ? 999 : bPos);
            if (positionCompare !== 0) return positionCompare;
            return a.name.localeCompare(b.name);
        }

        if (sortMode === "grade") {
            const aGrade = calculateOverallGrade(a);
            const bGrade = calculateOverallGrade(b);
            if (aGrade === null && bGrade !== null) return 1;
            if (bGrade === null && aGrade !== null) return -1;
            if (aGrade !== null && bGrade !== null && aGrade !== bGrade) return bGrade - aGrade;
            return a.name.localeCompare(b.name);
        }

        return a.name.localeCompare(b.name);
    });

    sidebarPlayers.forEach(p => {

        const card = document.createElement("div");
        card.className = "player-card";
        card.draggable = true;
        card.dataset.playerId = p.id;
        card.ondragstart = drag;

        if (favorites.has(p.id)) card.classList.add("favorited");
        if (busts.has(p.id)) card.classList.add("busted");
        if (reviews.has(p.id)) card.classList.add("reviewed");

        card.innerHTML = `
            <img src="${p.logo}" class="school_logo">

            ${!selectedPosition ? `<p class="player-position">${p.position}</p>` : ""}

            <div class="player-info">
                <h3 class="player-name">${p.name}</h3>
                <p>${p.height} | ${p.weight}lbs | ${p.age}yrs</p>
            </div>

            <div class="card-grade-container">
                ${renderCardGrade(p)}
            </div>
        `;

        addPlacementButton(card, p.id);
        playerList.appendChild(card);
    });
}


// =====================================================
// TOGGLES (GLOBAL STATE)
// =====================================================

function toggleFavorite(playerId) {
    favorites.has(playerId)
        ? favorites.delete(playerId)
        : favorites.add(playerId);

    localStorage.setItem(
        "favorites",
        JSON.stringify([...favorites])
    );

    updateAllFavoriteIcons(playerId);

    const favoritesScreen =
        document.getElementById("favorites-screen");

    if (
        favoritesScreen &&
        favoritesScreen.style.display !== "none"
    ) {
        renderFavorites();
    }
}

function toggleBust(playerId) {
    busts.has(playerId) ? busts.delete(playerId) : busts.add(playerId);
    localStorage.setItem("busts", JSON.stringify([...busts]));
    updateAllBustsIcons(playerId);

    const myWatchlistScreen = document.getElementById("my-watchlist-screen");

    if (myWatchlistScreen && myWatchlistScreen.style.display !== "none") {
        renderWatchlist();
    }
}

function toggleReview(playerId) {
    reviews.has(playerId)
        ? reviews.delete(playerId)
        : reviews.add(playerId);

    localStorage.setItem(
        "reviews",
        JSON.stringify([...reviews])
    );

    updateAllReviewsIcons(playerId);

    const watchlistScreen =
        document.getElementById("watchlist-screen");

    if (
        watchlistScreen &&
        watchlistScreen.style.display !== "none"
    ) {
        renderWatchlist();
    }
}


// =====================================================
// ICON UPDATES (used by BOTH board + modal)
// =====================================================

function updateAllFavoriteIcons(playerId) {
    const isFav = favorites.has(playerId);

    document.querySelectorAll(`.player-card[data-player-id="${playerId}"] .favorite-btn`)
        .forEach(btn => {
            btn.innerHTML = isFav ? "★" : "☆";
            btn.classList.toggle("active", isFav);
        });

    const modalStar = document.querySelector("#player-modal .favorite-btn");
    if (modalStar) {
        modalStar.innerHTML = isFav ? "★" : "☆";
        modalStar.classList.toggle("active", isFav);
    }
}

function updateAllBustsIcons(playerId) {
    const isBust = busts.has(playerId);

    document.querySelectorAll(`.player-card[data-player-id="${playerId}"] .bust-btn`)
        .forEach(btn => {
            btn.innerHTML = isBust ? "▼" : "▽";
            btn.classList.toggle("active", isBust);
        });

    const modalArrow = document.querySelector("#player-modal .bust-btn");
    if (modalArrow) {
        modalArrow.innerHTML = isBust ? "▼" : "▽";
        modalArrow.classList.toggle("active", isBust);
    }
}

function updateAllReviewsIcons(playerId) {
    const isReview = reviews.has(playerId);

    document.querySelectorAll(`.player-card[data-player-id="${playerId}"] .review-btn`)
        .forEach(btn => {
            btn.innerHTML = isReview ? "⚑" : "⚐";
            btn.classList.toggle("active", isReview);
        });

    const modalFlag = document.querySelector("#player-modal .review-btn");
    if (modalFlag) {
        modalFlag.innerHTML = isReview ? "⚑" : "⚐";
        modalFlag.classList.toggle("active", isReview);
    }
}


// =====================================================
// PLAYER PROFILE OPENER
// =====================================================




document.addEventListener("click", (e) => {
    // Never open a profile while a player is selected.
    if (selectedPlayerId !== null) return;

    const card = e.target.closest(".player-card");
    if (!card) return;

    if (e.target.closest(".placement-btn")) return;
    if (e.target.closest(".card-actions")) return;

    const playerId = card.dataset.playerId;
    if (!playerId || !players.length) return;

    const player = players.find(p => p.id === playerId);
    if (!player) return;

    openPlayerModal(player);
});




// =====================================================
// HELPER FUNCTION FOR GRADES
// =====================================================

function calculateOverallGrade(player) {
    const position = player.position;

    const formula = gradeFormulas[position];
    if (!formula) return null;

    const evaluation = evaluations[player.id];
    if (!evaluation) return null;

    let total = 0;

    for (const characteristic in formula) {
        const value = evaluation[characteristic];

        if (value === undefined) continue;

        total += value * formula[characteristic];
    }

    return total;
}

function renderCardGrade(player) {
    const grade = calculateOverallGrade(player);

    if (grade === null) {
        return "";
    }

    return `
        <div class="card-grade">
            ${grade.toFixed(1)}
        </div>
    `;
}

function refreshAllCardGrades() {

    document.querySelectorAll(".player-card").forEach(card => {

        const playerId = card.dataset.playerId;

        const player = players.find(
            p => p.id === playerId
        );

        if (!player) return;

        let gradeContainer = card.querySelector(".card-grade-container");

        if (!gradeContainer) {
            gradeContainer = document.createElement("div");
            gradeContainer.className = "card-grade-container";
            card.appendChild(gradeContainer);
        }

        gradeContainer.innerHTML = renderCardGrade(player);

    });
}

function updatePlayerCardGrade(playerId) {

    const player = players.find(p => p.id === playerId);
    if (!player) return;

    document
        .querySelectorAll(`.player-card[data-player-id="${playerId}"]`)
        .forEach(card => {

            console.log("BEFORE");
            console.log(card.innerHTML);

            const gradeContainer = card.querySelector(".card-grade-container");
            if (!gradeContainer) return;

            gradeContainer.innerHTML = renderCardGrade(player);

            console.log("AFTER");
            console.log(card.innerHTML);

        });
}

function saveEvaluations() {
    localStorage.setItem(
        "evaluations",
        JSON.stringify(evaluations)
    );
}

function saveGradeFormulas() {
    localStorage.setItem(
        "gradeFormulas",
        JSON.stringify(gradeFormulas)
    );
}

// =====================================================
// FAVORITES FUNCTIONS
// =====================================================

function openFavorites() {
    document.getElementById("big-board-screen").style.display = "none";
    document.getElementById("watchlist-screen").style.display = "none";
    document.getElementById("favorites-screen").style.display = "block";

    renderFavorites();
}

function closeFavorites() {
    document.getElementById("favorites-screen").style.display = "none";
    document.getElementById("big-board-screen").style.display = "block";
}

function renderFavorites() {
    const list = document.getElementById("favorites-list");
    if (!list) return;

    list.onclick = event => handleSavedListClick(event, "favorites");

    list.innerHTML = "";

    getPlayersInSavedOrder("favoritesOrder", favorites).forEach(player => {
        const card = document.createElement("div");
        card.className = "player-card";
        card.draggable = true;
        card.dataset.playerId = player.id;
        card.ondragstart = drag;

        card.innerHTML = `
            <img src="${player.logo}" class="school_logo">

            <p class="player-position">${player.position}</p>

            <div class="player-info">
                <h3 class="player-name">${player.name}</h3>
                <p>${player.height} | ${player.weight}lbs | ${player.age}yrs</p>
            </div>

            <div class="card-grade-container">
                ${renderCardGrade(player)}
            </div>
        `;

        card.prepend(createSavedListMoveButton(player.id, "favorites"));

        list.appendChild(card);
    });

    saveListOrder("favorites-list", "favoritesOrder");
}

function dropIntoFavorites(ev) {
    ev.preventDefault();

    const playerId = ev.dataTransfer.getData("text/plain");
    const source = ev.dataTransfer.getData("source");

    if (!playerId) return;

    if (source !== "favorites") return;

    const list = document.getElementById("favorites-list");
    if (!list) return;

    const card = list.querySelector(
        `.player-card[data-player-id="${playerId}"]`
    );

    if (!card) return;

    const afterElement = getDragAfterElement(
        list,
        ev.clientY
    );

    if (!afterElement) {
        list.appendChild(card);
    } else {
        list.insertBefore(card, afterElement);
    }
    saveListOrder("favorites-list", "favoritesOrder");
}

// =====================================================
// WATCHLIST FUNCTIONS
// =====================================================

function openWatchlist() {
    document.getElementById("big-board-screen").style.display = "none";
    document.getElementById("favorites-screen").style.display = "none";
    document.getElementById("watchlist-screen").style.display = "block";

    renderWatchlist();
}

function closeWatchlist() {
    document.getElementById("watchlist-screen").style.display = "none";
    document.getElementById("big-board-screen").style.display = "block";
}

function renderWatchlist() {
    const list = document.getElementById("watchlist-list");
    if (!list) return;

    list.onclick = event => handleSavedListClick(event, "watchlist");

    list.innerHTML = "";

    getPlayersInSavedOrder("watchlistOrder", reviews).forEach(player => {
        const card = document.createElement("div");
        card.className = "player-card";
        card.draggable = true;
        card.dataset.playerId = player.id;
        card.ondragstart = drag;

        card.innerHTML = `
            <img src="${player.logo}" class="school_logo">

            <p class="player-position">${player.position}</p>

            <div class="player-info">
                <h3 class="player-name">${player.name}</h3>
                <p>${player.height} | ${player.weight}lbs | ${player.age}yrs</p>
            </div>

            <div class="card-grade-container">
                ${renderCardGrade(player)}
            </div>
        `;

        card.prepend(createSavedListMoveButton(player.id, "watchlist"));

        list.appendChild(card);
    });

    saveListOrder("watchlist-list", "watchlistOrder");
}

function dropIntoWatchlist(ev) {
    ev.preventDefault();

    const playerId = ev.dataTransfer.getData("text/plain");
    const source = ev.dataTransfer.getData("source");

    if (!playerId) return;

    if (source !== "watchlist") return;

    const list = document.getElementById("watchlist-list");
    if (!list) return;

    const card = list.querySelector(
        `.player-card[data-player-id="${playerId}"]`
    );

    if (!card) return;

    const afterElement = getDragAfterElement(
        list,
        ev.clientY
    );

    if (!afterElement) {
        list.appendChild(card);
    } else {
        list.insertBefore(card, afterElement);
    }
    saveListOrder("watchlist-list", "watchlistOrder");
}

// =====================================================
// NOTES STORAGE
// =====================================================

Object.assign(playerNotes,
    JSON.parse(localStorage.getItem("playerNotes") || "{}")
);
