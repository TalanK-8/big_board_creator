(() => {
    "use strict";

    const STORAGE_KEY = "bigBoardSettings";
    const DEFAULTS = {
        theme: "classic-dark",
        accent: "#60a5fa",
        background: "#0e1117",
        panel: "#111827",
        compactCards: false,
        showMeasurements: true,
        showGrades: true,
        showRoundDividers: true,
        showUdfa: true,
        sidebarSort: "name"
    };

    const THEMES = [
        { id:"classic-dark", name:"Classic Dark", accent:"#60a5fa", background:"#0e1117", panel:"#111827" },
        { id:"midnight", name:"Midnight", accent:"#818cf8", background:"#090d1a", panel:"#111a2e" },
        { id:"purple-haze", name:"Purple Haze", accent:"#c084fc", background:"#171020", panel:"#241632" },
        { id:"forest", name:"Forest", accent:"#4ade80", background:"#0c1712", panel:"#14251c" },
        { id:"coffee", name:"Coffee", accent:"#d6a574", background:"#1b1511", panel:"#2a211a" },
        { id:"carbon", name:"Carbon", accent:"#d1d5db", background:"#111315", panel:"#202428" },
        { id:"classic-light", name:"Classic Light", accent:"#2563eb", background:"#f3f4f6", panel:"#ffffff" },
        { id:"arctic", name:"Arctic", accent:"#0891b2", background:"#eaf4f8", panel:"#ffffff" },
        { id:"sandstone", name:"Sandstone", accent:"#a16207", background:"#f4eee4", panel:"#fffaf1" },
        { id:"sage", name:"Sage", accent:"#4d7c0f", background:"#eef2e8", panel:"#fbfdf7" },
        { id:"cyberpunk", name:"Cyberpunk", accent:"#f0abfc", background:"#100d20", panel:"#201633" },
        { id:"crimson", name:"Crimson", accent:"#fb7185", background:"#1a0d12", panel:"#2b151d" },
        { id:"ocean", name:"Ocean", accent:"#38bdf8", background:"#071923", panel:"#102b3a" },
        { id:"sunset", name:"Sunset", accent:"#fb923c", background:"#21130f", panel:"#352018" }
    ];

    let settings = { ...DEFAULTS };
    let modal;

    function loadSettings() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
            settings = { ...DEFAULTS, ...saved };
        } catch {
            settings = { ...DEFAULTS };
        }
    }

    function saveSettings() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        const status = document.getElementById("settings-saved-status");
        if (status) status.textContent = "Saved automatically.";
    }

    function applySettings() {
        const root = document.documentElement;
        root.style.setProperty("--app-background", settings.background);
        root.style.setProperty("--panel-background", settings.panel);
        root.style.setProperty("--accent-color", settings.accent);
        const hex = settings.background.replace("#", "");
        const rgb = [0, 2, 4].map(index => parseInt(hex.slice(index, index + 2), 16) || 0);
        const luminance = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
        const lightTheme = luminance > 0.58;
        root.style.setProperty("--app-text", lightTheme ? "#18212b" : "#f3f4f6");
        root.style.setProperty("--muted-text", lightTheme ? "#5b6470" : "#9ca3af");
        root.style.setProperty("--control-background", lightTheme ? "#e2e8f0" : "#1f2937");
        root.style.setProperty("--border-color", lightTheme ? "#cbd5e1" : "#374151");
        document.body.classList.toggle("compact-player-cards", !!settings.compactCards);
        document.body.classList.toggle("hide-player-measurements", !settings.showMeasurements);
        document.body.classList.toggle("hide-player-grades", !settings.showGrades);
        document.body.classList.toggle("hide-round-dividers", !settings.showRoundDividers);
        document.body.classList.toggle("hide-udfa", !settings.showUdfa);
        if (settings.showRoundDividers) document.body.classList.add("show-round-dividers");
    }

    function setSetting(key, value) {
        settings[key] = value;
        applySettings();
        saveSettings();
        if (key === "sidebarSort" && typeof renderSidebarPlayers === "function") {
            renderSidebarPlayers();
        }
        updateControls();
    }

    function updateControls() {
        const ids = {
            "setting-compact-cards": "compactCards",
            "setting-show-measurements": "showMeasurements",
            "setting-show-grades": "showGrades",
            "setting-show-round-dividers": "showRoundDividers",
            "setting-show-udfa": "showUdfa"
        };
        Object.entries(ids).forEach(([id, key]) => {
            const el = document.getElementById(id);
            if (el) el.checked = !!settings[key];
        });
        const sort = document.getElementById("setting-sidebar-sort");
        if (sort) sort.value = settings.sidebarSort;
        ["accent", "background", "panel"].forEach(key => {
            const color = document.getElementById(`settings-${key}-color`);
            const hex = document.getElementById(`settings-${key}-hex`);
            if (color) color.value = settings[key];
            if (hex) hex.value = settings[key];
        });
        document.querySelectorAll(".settings-theme").forEach(button => {
            button.classList.toggle("selected", button.dataset.themeId === settings.theme);
        });
    }

    function renderThemes() {
        const grid = document.getElementById("settings-theme-grid");
        if (!grid) return;
        grid.innerHTML = THEMES.map(theme => `
            <button type="button" class="settings-theme" data-theme-id="${theme.id}" aria-label="${theme.name}">
                <span class="settings-theme-swatches"><i style="background:${theme.background}"></i><i style="background:${theme.panel}"></i><i style="background:${theme.accent}"></i></span>
                <span>${theme.name}</span>
            </button>
        `).join("");
        grid.addEventListener("click", event => {
            const button = event.target.closest("[data-theme-id]");
            if (!button) return;
            const theme = THEMES.find(item => item.id === button.dataset.themeId);
            if (!theme) return;
            settings.theme = theme.id;
            settings.accent = theme.accent;
            settings.background = theme.background;
            settings.panel = theme.panel;
            applySettings();
            saveSettings();
            updateControls();
        });
    }

    function openSettings() {
        if (!modal) return;
        modal.classList.add("open");
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("settings-open");
    }

    function closeSettings() {
        if (!modal) return;
        modal.classList.remove("open");
        modal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("settings-open");
    }

    function switchTab(tabName) {
        document.querySelectorAll(".settings-tab").forEach(button => {
            button.classList.toggle("active", button.dataset.settingsTab === tabName);
        });
        document.querySelectorAll(".settings-panel").forEach(panel => {
            panel.classList.toggle("active", panel.dataset.settingsPanel === tabName);
        });
    }

    function bindColor(key) {
        const color = document.getElementById(`settings-${key}-color`);
        const hex = document.getElementById(`settings-${key}-hex`);
        if (color) color.addEventListener("input", () => setSetting(key, color.value));
        if (hex) hex.addEventListener("change", () => {
            const value = hex.value.trim();
            if (/^#[0-9a-fA-F]{6}$/.test(value)) setSetting(key, value.toLowerCase());
            else hex.value = settings[key];
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        modal = document.getElementById("settings-modal");
        loadSettings();
        renderThemes();
        applySettings();
        updateControls();

        document.querySelectorAll("#settings-tab-btn").forEach(button => button.addEventListener("click", openSettings));
        document.getElementById("settings-close")?.addEventListener("click", closeSettings);
        modal?.addEventListener("click", event => { if (event.target === modal) closeSettings(); });
        document.addEventListener("keydown", event => { if (event.key === "Escape") closeSettings(); });
        document.querySelectorAll(".settings-tab").forEach(button => button.addEventListener("click", () => switchTab(button.dataset.settingsTab)));

        const bindings = {
            "setting-compact-cards": "compactCards",
            "setting-show-measurements": "showMeasurements",
            "setting-show-grades": "showGrades",
            "setting-show-round-dividers": "showRoundDividers",
            "setting-show-udfa": "showUdfa"
        };
        Object.entries(bindings).forEach(([id, key]) => {
            document.getElementById(id)?.addEventListener("change", event => setSetting(key, event.target.checked));
        });
        document.getElementById("setting-sidebar-sort")?.addEventListener("change", event => setSetting("sidebarSort", event.target.value));
        ["accent", "background", "panel"].forEach(bindColor);

        document.getElementById("settings-reset-appearance")?.addEventListener("click", () => {
            const classic = THEMES[0];
            settings.theme = classic.id;
            settings.accent = classic.accent;
            settings.background = classic.background;
            settings.panel = classic.panel;
            applySettings();
            saveSettings();
            updateControls();
        });
    });
})();
