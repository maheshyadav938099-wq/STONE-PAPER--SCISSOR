/* ==========================================================================
   Stone · Paper · Scissors — Interactive Frontend Engine
   Supports Vs CPU (3 AI levels) + Vs Friend (Secret Pass-and-Play & Hotkeys)
   with 3 themes, 3D tilt cards, ambient particles, Web Audio SFX, & confetti.
   ========================================================================== */

(() => {
    "use strict";

    const SVG_NS = "http://www.w3.org/2000/svg";
    const XLINK_NS = "http://www.w3.org/1999/xlink";
    const MUTE_KEY = "sps_sound_muted";
    const THEME_KEY = "sps_theme";
    const OPP_KEY = "sps_opponent";
    const DIFF_KEY = "sps_difficulty";
    const P1_NAME_KEY = "sps_p1_name";
    const P2_NAME_KEY = "sps_p2_name";

    const storage = {
        get(key) {
            try { return localStorage.getItem(key); } catch (_) { return null; }
        },
        set(key, value) {
            try { localStorage.setItem(key, value); } catch (_) {}
        },
    };

    const MODE_LABELS = {
        best_of_3: "First to 2 wins",
        best_of_5: "First to 3 wins",
        endless: "Endless Arena",
    };

    const CHOICE_LABELS = {
        stone: "Stone",
        paper: "Paper",
        scissors: "Scissors",
    };

    const CPU_KEYS = { r: "stone", 1: "stone", p: "paper", 2: "paper", s: "scissors", 3: "scissors" };
    const P1_KEYS = { a: "stone", s: "paper", d: "scissors" };
    const P2_KEYS = { j: "stone", k: "paper", l: "scissors" };

    const THEME_PARTICLES = {
        neon: ["#22d3ee", "#e879f9", "#a78bfa", "#ffffff"],
        sunset: ["#fb923c", "#f43f5e", "#fde047", "#ffffff"],
        emerald: ["#34d399", "#38bdf8", "#a3e635", "#ffffff"],
    };

    // ======================================================================
    // Ambient Background Particle Field
    // ======================================================================
    class AmbientParticles {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext("2d");
            this.dots = [];
            this.colors = THEME_PARTICLES.neon;
            this._resize = this._resize.bind(this);
            this._loop = this._loop.bind(this);
            window.addEventListener("resize", this._resize);
            this._resize();
            this._seed();
            requestAnimationFrame(this._loop);
        }

        setTheme(theme) {
            this.colors = THEME_PARTICLES[theme] || THEME_PARTICLES.neon;
            this.dots.forEach((d, idx) => {
                d.color = this.colors[idx % this.colors.length];
            });
        }

        _resize() {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            this.w = window.innerWidth;
            this.h = window.innerHeight;
            this.canvas.width = Math.floor(this.w * dpr);
            this.canvas.height = Math.floor(this.h * dpr);
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        _seed() {
            const count = Math.min(48, Math.max(22, Math.floor(window.innerWidth / 34)));
            this.dots = Array.from({ length: count }, (_, i) => ({
                x: Math.random() * this.w,
                y: Math.random() * this.h,
                r: 1.2 + Math.random() * 2.4,
                vx: (Math.random() - 0.5) * 0.35,
                vy: -0.15 - Math.random() * 0.35,
                alpha: 0.16 + Math.random() * 0.38,
                color: this.colors[i % this.colors.length],
            }));
        }

        _loop() {
            this.ctx.clearRect(0, 0, this.w, this.h);
            for (const d of this.dots) {
                d.x += d.vx;
                d.y += d.vy;
                if (d.y < -10) {
                    d.y = this.h + 10;
                    d.x = Math.random() * this.w;
                }
                if (d.x < -10) d.x = this.w + 10;
                if (d.x > this.w + 10) d.x = -10;

                this.ctx.globalAlpha = d.alpha;
                this.ctx.fillStyle = d.color;
                this.ctx.beginPath();
                this.ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
                this.ctx.fill();
            }
            this.ctx.globalAlpha = 1;
            requestAnimationFrame(this._loop);
        }
    }

    // ======================================================================
    // Web Audio API Synthesizer
    // ======================================================================
    class SoundEngine {
        constructor() {
            this.ctx = null;
            this.muted = storage.get(MUTE_KEY) === "true";
        }

        _ensure() {
            if (this.muted) return null;
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return null;
                this.ctx = new AudioCtx();
            }
            if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
            return this.ctx;
        }

        _tone(freq, dur, { type = "triangle", vol = 0.12, delay = 0, slideTo = null } = {}) {
            const ctx = this._ensure();
            if (!ctx) return;
            const t = ctx.currentTime + delay;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t);
            if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);

            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(vol, t + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + dur + 0.02);
        }

        toggleMute() {
            this.muted = !this.muted;
            storage.set(MUTE_KEY, String(this.muted));
            return this.muted;
        }

        click() { this._tone(540, 0.055, { type: "sine", vol: 0.08, slideTo: 720 }); }
        lock() {
            this._tone(480, 0.08, { type: "triangle", vol: 0.1 });
            this._tone(720, 0.12, { type: "triangle", vol: 0.11, delay: 0.06 });
        }
        tick(step = 0) { this._tone([250, 305, 370][step % 3], 0.09, { type: "square", vol: 0.045 }); }
        shoot() { this._tone(580, 0.14, { type: "triangle", vol: 0.12, slideTo: 880 }); }
        win() {
            this._tone(523.25, 0.11, { delay: 0, vol: 0.12 });
            this._tone(659.25, 0.11, { delay: 0.08, vol: 0.12 });
            this._tone(783.99, 0.24, { delay: 0.16, vol: 0.14 });
        }
        streak() {
            this._tone(659.25, 0.1, { delay: 0, vol: 0.13 });
            this._tone(783.99, 0.1, { delay: 0.07, vol: 0.13 });
            this._tone(987.77, 0.1, { delay: 0.14, vol: 0.13 });
            this._tone(1174.66, 0.28, { delay: 0.21, vol: 0.15 });
        }
        lose() {
            this._tone(330, 0.15, { type: "sawtooth", vol: 0.065, slideTo: 270 });
            this._tone(235, 0.26, { type: "sawtooth", vol: 0.065, delay: 0.13, slideTo: 155 });
        }
        draw() {
            this._tone(420, 0.1, { type: "sine", vol: 0.09 });
            this._tone(420, 0.14, { type: "sine", vol: 0.09, delay: 0.12 });
        }
        victory() {
            [523.25, 659.25, 783.99, 1046.5].forEach((n, i, arr) => {
                this._tone(n, i === arr.length - 1 ? 0.48 : 0.13, { vol: 0.14, delay: i * 0.1 });
            });
        }
        defeat() {
            [330, 293.66, 261.63, 196].forEach((n, i, arr) => {
                this._tone(n, i === arr.length - 1 ? 0.42 : 0.14, { type: "sawtooth", vol: 0.065, delay: i * 0.12 });
            });
        }
    }

    // ======================================================================
    // Canvas Confetti Celebration
    // ======================================================================
    class ConfettiEngine {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext("2d");
            this.particles = [];
            this.rafId = null;
            this.timers = [];
            this.colors = ["#22d3ee", "#10b981", "#e879f9", "#fbbf24", "#f472b6", "#f8fafc"];
            this._resize = this._resize.bind(this);
            this._tick = this._tick.bind(this);
            window.addEventListener("resize", this._resize);
            this._resize();
        }

        _resize() {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            this.w = window.innerWidth;
            this.h = window.innerHeight;
            this.canvas.width = Math.floor(this.w * dpr);
            this.canvas.height = Math.floor(this.h * dpr);
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        burst(count = 140, originX = this.w / 2, originY = this.h * 0.34) {
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 4 + Math.random() * 12;
                this.particles.push({
                    x: originX + (Math.random() - 0.5) * 90,
                    y: originY + (Math.random() - 0.5) * 30,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 6.5,
                    size: 6 + Math.random() * 7,
                    color: this.colors[Math.floor(Math.random() * this.colors.length)],
                    rot: Math.random() * 360,
                    vr: (Math.random() - 0.5) * 14,
                    g: 0.24 + Math.random() * 0.08,
                    drag: 0.985,
                    alpha: 1,
                    circle: Math.random() < 0.32,
                });
            }
            if (!this.rafId) this.rafId = requestAnimationFrame(this._tick);
        }

        celebrate() {
            this.clear();
            this.burst(155);
            this.timers.push(setTimeout(() => this.burst(95, this.w * 0.25, this.h * 0.38), 260));
            this.timers.push(setTimeout(() => this.burst(95, this.w * 0.75, this.h * 0.38), 420));
        }

        clear() {
            this.timers.forEach((id) => clearTimeout(id));
            this.timers = [];
            this.particles = [];
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = null;
            }
            this.ctx.clearRect(0, 0, this.w, this.h);
        }

        _tick() {
            this.ctx.clearRect(0, 0, this.w, this.h);
            this.particles = this.particles.filter((p) => {
                p.vx *= p.drag;
                p.vy = p.vy * p.drag + p.g;
                p.x += p.vx;
                p.y += p.vy;
                p.rot += p.vr;
                p.alpha -= 0.0085;
                if (p.alpha <= 0 || p.y > this.h + 40) return false;

                this.ctx.save();
                this.ctx.translate(p.x, p.y);
                this.ctx.rotate((p.rot * Math.PI) / 180);
                this.ctx.globalAlpha = Math.max(0, p.alpha);
                this.ctx.fillStyle = p.color;
                if (p.circle) {
                    this.ctx.beginPath();
                    this.ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
                    this.ctx.fill();
                } else {
                    this.ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
                }
                this.ctx.restore();
                return true;
            });

            if (this.particles.length) {
                this.rafId = requestAnimationFrame(this._tick);
            } else {
                this.rafId = null;
                this.ctx.clearRect(0, 0, this.w, this.h);
            }
        }
    }

    // ======================================================================
    // DOM References
    // ======================================================================
    const dom = {
        html: document.documentElement,
        brandSub: document.getElementById("brand-sub"),
        oppButtons: Array.from(document.querySelectorAll(".opp-btn")),
        themeDots: Array.from(document.querySelectorAll(".theme-dot")),
        modeButtons: Array.from(document.querySelectorAll(".mode-btn")),
        diffButtons: Array.from(document.querySelectorAll(".diff-btn")),
        choiceButtons: Array.from(document.querySelectorAll(".choice-btn")),

        cpuSettings: document.getElementById("cpu-settings"),
        friendSettings: document.getElementById("friend-settings"),
        p1NameInput: document.getElementById("p1-name-input"),
        p2NameInput: document.getElementById("p2-name-input"),

        muteBtn: document.getElementById("mute-btn"),
        muteIcon: document.getElementById("mute-icon"),
        resetBtn: document.getElementById("reset-btn"),
        playAgainBtn: document.getElementById("play-again-btn"),
        switchOppAfterBtn: document.getElementById("switch-opp-after-btn"),
        errorToast: document.getElementById("error-toast"),

        labelLeft: document.getElementById("label-left"),
        labelRight: document.getElementById("label-right"),
        scoreLeft: document.getElementById("score-left"),
        scoreRight: document.getElementById("score-right"),
        pipsLeft: document.getElementById("pips-left"),
        pipsRight: document.getElementById("pips-right"),
        scoreDraws: document.getElementById("score-draws"),
        labelStat4: document.getElementById("label-stat-4"),
        valueStat4: document.getElementById("value-stat-4"),
        hintStat4: document.getElementById("hint-stat-4"),
        labelStat5: document.getElementById("label-stat-5"),
        valueStat5: document.getElementById("value-stat-5"),
        hintStat5: document.getElementById("hint-stat-5"),

        arenaPanel: document.getElementById("arena-panel"),
        modeIndicator: document.getElementById("mode-indicator"),
        momentumLeft: document.getElementById("momentum-left"),
        momentumRight: document.getElementById("momentum-right"),
        momentumSpark: document.getElementById("momentum-spark"),
        roundStatus: document.getElementById("round-status"),

        turnBanner: document.getElementById("turn-banner"),
        turnText: document.getElementById("turn-text"),

        fighterLeft: document.getElementById("fighter-left"),
        fighterRight: document.getElementById("fighter-right"),
        tagLeft: document.getElementById("tag-left"),
        tagRight: document.getElementById("tag-right"),
        svgLeft: document.getElementById("svg-left"),
        svgRight: document.getElementById("svg-right"),
        nameLeft: document.getElementById("name-left"),
        nameRight: document.getElementById("name-right"),
        lockLeft: document.getElementById("lock-left"),
        lockRight: document.getElementById("lock-right"),

        impactRing: document.getElementById("impact-ring"),
        vsBadge: document.getElementById("vs-badge"),
        floatCallout: document.getElementById("float-callout"),

        resultBanner: document.getElementById("result-banner"),
        resultTitle: document.getElementById("result-title"),
        resultMessage: document.getElementById("result-message"),

        matchOverCard: document.getElementById("match-over-card"),
        matchOverBadge: document.getElementById("match-over-badge"),
        matchOverTitle: document.getElementById("match-over-title"),
        matchOverSub: document.getElementById("match-over-sub"),

        historyCount: document.getElementById("history-count"),
        historyList: document.getElementById("history-list"),

        shortcutsCpu: document.getElementById("shortcuts-cpu"),
        shortcutsFriend: document.getElementById("shortcuts-friend"),
        fsP1Label: document.getElementById("fs-p1-label"),
        fsP2Label: document.getElementById("fs-p2-label"),

        ambientCanvas: document.getElementById("ambient-canvas"),
        confettiCanvas: document.getElementById("confetti-canvas"),
    };

    // ======================================================================
    // State & Helpers
    // ======================================================================
    const ambient = new AmbientParticles(dom.ambientCanvas);
    const sound = new SoundEngine();
    const confetti = new ConfettiEngine(dom.confettiCanvas);

    const initialData = loadInitialData();
    const states = {
        cpu: initialData.cpu,
        friend: initialData.friend,
    };

    // Restore preferred difficulty & friend names if no rounds played yet
    const savedDiff = storage.get(DIFF_KEY);
    if (savedDiff && ["easy", "normal", "hard"].includes(savedDiff) && states.cpu.round_number === 0) {
        states.cpu.difficulty = savedDiff;
    }
    const savedP1 = storage.get(P1_NAME_KEY);
    const savedP2 = storage.get(P2_NAME_KEY);
    if (savedP1 && states.friend.round_number === 0) states.friend.p1_name = savedP1.slice(0, 18);
    if (savedP2 && states.friend.round_number === 0) states.friend.p2_name = savedP2.slice(0, 18);

    let opponent = storage.get(OPP_KEY) === "friend" ? "friend" : "cpu";
    let pendingP1 = null;
    let pendingP2 = null;
    let isAnimating = false;
    let errorTimer = null;

    function loadInitialData() {
        const el = document.getElementById("initial-data");
        if (el) {
            try { return JSON.parse(el.textContent); } catch (_) {}
        }
        return {
            cpu: {
                opponent: "cpu",
                scores: { player: 0, computer: 0, draws: 0, streak: 0, high_streak: 0 },
                history: [],
                mode: "best_of_3",
                difficulty: "easy",
                target_wins: 2,
                round_number: 0,
                match_over: false,
                match_winner: null,
            },
            friend: {
                opponent: "friend",
                scores: { p1: 0, p2: 0, draws: 0 },
                p1_name: "Player 1",
                p2_name: "Player 2",
                history: [],
                mode: "best_of_3",
                target_wins: 2,
                round_number: 0,
                match_over: false,
                match_winner: null,
            },
        };
    }

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const currentState = () => states[opponent];
    const p1Name = () => (dom.p1NameInput.value.trim() || states.friend.p1_name || "Player 1").slice(0, 18);
    const p2Name = () => (dom.p2NameInput.value.trim() || states.friend.p2_name || "Player 2").slice(0, 18);

    function setSvg(svgEl, symbolId) {
        const use = svgEl.querySelector("use");
        if (!use) return;
        const ref = `#${symbolId}`;
        use.setAttribute("href", ref);
        use.setAttributeNS(XLINK_NS, "xlink:href", ref);
    }

    function createMiniIcon(symbolId) {
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("class", "history-icon");
        svg.setAttribute("aria-hidden", "true");
        const use = document.createElementNS(SVG_NS, "use");
        use.setAttribute("href", `#${symbolId}`);
        use.setAttributeNS(XLINK_NS, "xlink:href", `#${symbolId}`);
        svg.appendChild(use);
        return svg;
    }

    function showError(msg) {
        dom.errorToast.textContent = msg;
        dom.errorToast.hidden = false;
        clearTimeout(errorTimer);
        errorTimer = setTimeout(() => { dom.errorToast.hidden = true; }, 4200);
    }

    function bump(el) {
        el.classList.remove("is-bumped");
        void el.offsetWidth;
        el.classList.add("is-bumped");
    }

    function triggerImpactFX(calloutText = "") {
        dom.impactRing.classList.remove("is-bursting");
        void dom.impactRing.offsetWidth;
        dom.impactRing.classList.add("is-bursting");

        dom.arenaPanel.classList.remove("is-hit-shake");
        void dom.arenaPanel.offsetWidth;
        dom.arenaPanel.classList.add("is-hit-shake");

        if (calloutText) {
            dom.floatCallout.textContent = calloutText;
            dom.floatCallout.classList.remove("is-popping");
            void dom.floatCallout.offsetWidth;
            dom.floatCallout.classList.add("is-popping");
        }
    }

    function applyTheme(theme) {
        const valid = ["neon", "sunset", "emerald"].includes(theme) ? theme : "neon";
        dom.html.setAttribute("data-theme", valid);
        storage.set(THEME_KEY, valid);
        ambient.setTheme(valid);
        dom.themeDots.forEach((dot) => dot.classList.toggle("is-active", dot.dataset.theme === valid));
    }

    // 3D Tilt & Spotlight Hover Effect for Choice Cards
    function initTiltCards() {
        dom.choiceButtons.forEach((btn) => {
            btn.addEventListener("mousemove", (e) => {
                if (btn.disabled) return;
                const rect = btn.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const pctX = (x / rect.width) * 100;
                const pctY = (y / rect.height) * 100;
                const rotY = ((x / rect.width) - 0.5) * 14;
                const rotX = (0.5 - (y / rect.height)) * 14;
                btn.style.setProperty("--mx", `${pctX}%`);
                btn.style.setProperty("--my", `${pctY}%`);
                btn.style.transform = `translateY(-5px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
            });
            btn.addEventListener("mouseleave", () => {
                btn.style.transform = "";
            });
        });
    }

    // ======================================================================
    // UI Rendering
    // ======================================================================
    function updateMuteUI() {
        setSvg(dom.muteIcon, sound.muted ? "icon-sound-off" : "icon-sound-on");
        dom.muteBtn.classList.toggle("is-muted", sound.muted);
    }

    function renderWinPips(container, filled, target) {
        container.textContent = "";
        if (!target) return;
        for (let i = 0; i < target; i++) {
            const pip = document.createElement("span");
            pip.className = "win-pip" + (i < filled ? " is-filled" : "");
            container.appendChild(pip);
        }
    }

    function renderMomentum(leftScore, rightScore) {
        const total = leftScore + rightScore;
        const pct = total === 0 ? 50 : Math.min(92, Math.max(8, (leftScore / total) * 100));
        dom.momentumLeft.style.width = `${pct}%`;
        dom.momentumRight.style.width = `${100 - pct}%`;
        dom.momentumSpark.style.left = `${pct}%`;
    }

    function updateFriendNamesUI() {
        const n1 = p1Name();
        const n2 = p2Name();
        dom.fsP1Label.textContent = n1;
        dom.fsP2Label.textContent = n2;
        if (opponent === "friend") {
            dom.labelLeft.textContent = n1;
            dom.labelRight.textContent = n2;
            dom.tagLeft.textContent = n1;
            dom.tagRight.textContent = n2;
            renderScoreboard(false);
            renderMatchOver();
            updateTurnBanner();
        }
    }

    function renderKeyHints() {
        const hints = {
            stone: opponent === "cpu" ? "R / 1" : "A · J",
            paper: opponent === "cpu" ? "P / 2" : "S · K",
            scissors: opponent === "cpu" ? "S / 3" : "D · L",
        };
        document.querySelectorAll("[data-key-hint]").forEach((el) => {
            el.textContent = hints[el.dataset.keyHint] || "";
        });
    }

    function renderScoreboard(animate = false) {
        const st = currentState();
        const setVal = (el, val) => {
            const prev = el.textContent;
            el.textContent = String(val);
            if (animate && prev !== String(val)) bump(el);
        };

        if (opponent === "cpu") {
            dom.labelLeft.textContent = "You";
            dom.labelRight.textContent = "CPU";
            setVal(dom.scoreLeft, st.scores.player);
            setVal(dom.scoreRight, st.scores.computer);
            setVal(dom.scoreDraws, st.scores.draws);
            renderWinPips(dom.pipsLeft, st.scores.player, st.target_wins);
            renderWinPips(dom.pipsRight, st.scores.computer, st.target_wins);
            renderMomentum(st.scores.player, st.scores.computer);

            dom.labelStat4.textContent = "Win Streak";
            setVal(dom.valueStat4, st.scores.streak);
            dom.hintStat4.textContent = st.scores.streak >= 3 ? "On Fire!" : st.scores.streak > 0 ? "Keep rolling" : "Build a run";

            dom.labelStat5.textContent = "High Streak";
            setVal(dom.valueStat5, st.scores.high_streak);
            dom.hintStat5.textContent = "All-time";
        } else {
            const n1 = p1Name();
            const n2 = p2Name();
            dom.labelLeft.textContent = n1;
            dom.labelRight.textContent = n2;
            setVal(dom.scoreLeft, st.scores.p1);
            setVal(dom.scoreRight, st.scores.p2);
            setVal(dom.scoreDraws, st.scores.draws);
            renderWinPips(dom.pipsLeft, st.scores.p1, st.target_wins);
            renderWinPips(dom.pipsRight, st.scores.p2, st.target_wins);
            renderMomentum(st.scores.p1, st.scores.p2);

            dom.labelStat4.textContent = "Rounds";
            setVal(dom.valueStat4, st.round_number);
            dom.hintStat4.textContent = st.target_wins ? `First to ${st.target_wins}` : "Endless";

            dom.labelStat5.textContent = "Leader";
            const leader = st.scores.p1 > st.scores.p2 ? n1 : st.scores.p2 > st.scores.p1 ? n2 : "Tied";
            dom.valueStat5.textContent = leader.length > 7 ? `${leader.slice(0, 6)}…` : leader;
            dom.hintStat5.textContent = leader === "Tied" ? "Dead even" : "Ahead";
        }
    }

    function renderHistory() {
        const st = currentState();
        dom.historyList.textContent = "";
        dom.historyCount.textContent = `${st.history.length} / 5`;

        if (!st.history.length) {
            const li = document.createElement("li");
            li.className = "history-empty";
            li.textContent = opponent === "cpu"
                ? "No CPU rounds yet. Make your first move!"
                : "No friend duels yet. Challenge each other!";
            dom.historyList.appendChild(li);
            return;
        }

        st.history.forEach((entry) => {
            const li = document.createElement("li");
            li.className = "history-item";

            const roundEl = document.createElement("span");
            roundEl.className = "history-round";
            roundEl.textContent = `#${entry.round}`;

            const duel = document.createElement("div");
            duel.className = "history-duel";

            const leftMove = opponent === "cpu" ? entry.player_choice : entry.p1_choice;
            const rightMove = opponent === "cpu" ? entry.computer_choice : entry.p2_choice;

            duel.appendChild(createMiniIcon(`icon-${leftMove}`));
            const vs = document.createElement("span");
            vs.className = "history-vs";
            vs.textContent = "vs";
            duel.appendChild(vs);
            duel.appendChild(createMiniIcon(`icon-${rightMove}`));

            const meta = document.createElement("span");
            meta.className = "history-meta";
            meta.textContent = `${CHOICE_LABELS[leftMove]} / ${CHOICE_LABELS[rightMove]}`;
            duel.appendChild(meta);

            const badge = document.createElement("span");
            if (opponent === "cpu") {
                badge.className = `history-badge history-badge--${entry.result}`;
                badge.textContent = entry.result;
            } else {
                badge.className = `history-badge history-badge--${entry.winner}`;
                if (entry.winner === "p1") badge.textContent = (entry.p1_name || p1Name()).slice(0, 7);
                else if (entry.winner === "p2") badge.textContent = (entry.p2_name || p2Name()).slice(0, 7);
                else badge.textContent = "draw";
            }

            li.appendChild(roundEl);
            li.appendChild(duel);
            li.appendChild(badge);
            dom.historyList.appendChild(li);
        });
    }

    function renderMatchOver() {
        const st = currentState();
        if (!st.match_over) {
            dom.matchOverCard.hidden = true;
            dom.matchOverCard.classList.remove("is-defeat");
            return;
        }

        dom.matchOverCard.hidden = false;
        dom.matchOverBadge.textContent = st.mode === "best_of_5" ? "BEST OF 5 COMPLETE" : "BEST OF 3 COMPLETE";
        dom.switchOppAfterBtn.textContent = opponent === "cpu" ? "Challenge a Friend" : "Play vs CPU";

        if (opponent === "cpu") {
            const won = st.match_winner === "player";
            dom.matchOverCard.classList.toggle("is-defeat", !won);
            dom.matchOverTitle.textContent = won ? "Champion Victory!" : "CPU Wins Match";
            dom.matchOverSub.textContent = won
                ? `You crushed the CPU ${st.scores.player}–${st.scores.computer}!`
                : `CPU edged ahead ${st.scores.computer}–${st.scores.player}. Ready for revenge?`;
        } else {
            const n1 = p1Name();
            const n2 = p2Name();
            const winnerName = st.match_winner === "p1" ? n1 : n2;
            dom.matchOverCard.classList.remove("is-defeat");
            dom.matchOverTitle.textContent = `${winnerName} Wins!`;
            dom.matchOverSub.textContent = `Final score: ${n1} ${st.scores.p1} – ${st.scores.p2} ${n2}`;
        }
    }

    function updateTurnBanner() {
        const show = opponent === "friend" && !currentState().match_over;
        dom.turnBanner.hidden = !show;
        if (!show) return;

        dom.turnBanner.classList.toggle("is-p2", Boolean(pendingP1 && !pendingP2));
        if (pendingP1 && pendingP2) {
            dom.turnText.textContent = "Both locked in — revealing clash!";
        } else if (pendingP1 && !pendingP2) {
            dom.turnText.textContent = `${p2Name()}'s turn — pick secretly! (No peeking)`;
        } else if (!pendingP1 && pendingP2) {
            dom.turnText.textContent = `${p1Name()}'s turn — pick secretly!`;
        } else {
            dom.turnText.textContent = `${p1Name()}, make your secret pick!`;
        }
    }

    function updateLockVisuals() {
        const showLeftLock = opponent === "friend" && pendingP1 !== null;
        const showRightLock = opponent === "friend" && pendingP2 !== null;

        dom.lockLeft.hidden = !showLeftLock;
        dom.lockRight.hidden = !showRightLock;
        dom.fighterLeft.classList.toggle("is-locked", showLeftLock);
        dom.fighterRight.classList.toggle("is-locked", showRightLock);

        if (showLeftLock && !isAnimating) {
            setSvg(dom.svgLeft, "icon-locked");
            dom.nameLeft.textContent = "Locked in";
        }
        if (showRightLock && !isAnimating) {
            setSvg(dom.svgRight, "icon-locked");
            dom.nameRight.textContent = "Locked in";
        }
    }

    function clearStageClasses() {
        dom.fighterLeft.classList.remove("is-winner", "is-loser", "is-draw", "is-shaking", "is-locked");
        dom.fighterRight.classList.remove("is-winner", "is-loser", "is-draw", "is-shaking", "is-locked");
        dom.resultBanner.classList.remove("is-win", "is-lose", "is-draw");
        dom.vsBadge.classList.remove("is-countdown", "is-shoot");
        dom.vsBadge.textContent = "VS";
        dom.lockLeft.hidden = true;
        dom.lockRight.hidden = true;
        dom.choiceButtons.forEach((b) => b.classList.remove("is-selected"));
    }

    function resetArenaText() {
        clearStageClasses();
        setSvg(dom.svgLeft, "icon-ready");
        setSvg(dom.svgRight, "icon-ready");
        dom.nameLeft.textContent = "Ready";
        dom.nameRight.textContent = opponent === "cpu" ? "Waiting" : "Ready";
        dom.roundStatus.textContent = opponent === "cpu" ? "Make your move" : "Secret picks ready";
        dom.resultTitle.textContent = opponent === "cpu" ? "Choose your weapon!" : "Face off with a friend!";
        dom.resultMessage.textContent = opponent === "cpu"
            ? "Pick Stone, Paper, or Scissors below — or press R, P, S."
            : "Click secretly one by one, or press A/S/D and J/K/L together.";
    }

    function setControlsDisabled(disabled) {
        const lockChoices = disabled || currentState().match_over;
        dom.choiceButtons.forEach((b) => { b.disabled = lockChoices; });
        dom.modeButtons.forEach((b) => { b.disabled = disabled; });
        dom.diffButtons.forEach((b) => { b.disabled = disabled; });
        dom.oppButtons.forEach((b) => { b.disabled = disabled; });
        dom.resetBtn.disabled = disabled;
    }

    function renderAll({ animateScores = false, resetArena = false } = {}) {
        const st = currentState();

        dom.oppButtons.forEach((b) => {
            const active = b.dataset.opponent === opponent;
            b.classList.toggle("is-active", active);
            b.setAttribute("aria-selected", String(active));
        });

        dom.cpuSettings.hidden = opponent !== "cpu";
        dom.friendSettings.hidden = opponent !== "friend";
        dom.shortcutsCpu.hidden = opponent !== "cpu";
        dom.shortcutsFriend.hidden = opponent !== "friend";
        dom.brandSub.textContent = opponent === "cpu" ? "Player vs CPU Arena" : "Local 2-Player Duel";

        dom.modeButtons.forEach((b) => {
            const active = b.dataset.mode === st.mode;
            b.classList.toggle("is-active", active);
            b.setAttribute("aria-pressed", String(active));
        });
        dom.diffButtons.forEach((b) => {
            b.classList.toggle("is-active", b.dataset.difficulty === states.cpu.difficulty);
        });
        dom.modeIndicator.textContent = MODE_LABELS[st.mode] || "Arena";

        dom.p1NameInput.value = states.friend.p1_name;
        dom.p2NameInput.value = states.friend.p2_name;
        dom.tagLeft.textContent = opponent === "cpu" ? "YOU" : p1Name();
        dom.tagRight.textContent = opponent === "cpu" ? "CPU" : p2Name();
        dom.fsP1Label.textContent = p1Name();
        dom.fsP2Label.textContent = p2Name();

        renderKeyHints();
        renderScoreboard(animateScores);
        renderHistory();
        renderMatchOver();
        updateTurnBanner();

        if (resetArena || st.history.length === 0) {
            resetArenaText();
        } else if (!pendingP1 && !pendingP2) {
            const latest = st.history[0];
            clearStageClasses();
            if (opponent === "cpu") {
                setSvg(dom.svgLeft, `icon-${latest.player_choice}`);
                setSvg(dom.svgRight, `icon-${latest.computer_choice}`);
                dom.nameLeft.textContent = CHOICE_LABELS[latest.player_choice];
                dom.nameRight.textContent = CHOICE_LABELS[latest.computer_choice];
                applyCpuOutcome(latest.result, latest.message, st.match_over);
            } else {
                setSvg(dom.svgLeft, `icon-${latest.p1_choice}`);
                setSvg(dom.svgRight, `icon-${latest.p2_choice}`);
                dom.nameLeft.textContent = CHOICE_LABELS[latest.p1_choice];
                dom.nameRight.textContent = CHOICE_LABELS[latest.p2_choice];
                applyFriendOutcome(latest.winner, latest.message, st.match_over);
            }
        }

        updateLockVisuals();
        setControlsDisabled(false);
    }

    function applyCpuOutcome(result, message, matchOver) {
        dom.resultBanner.classList.remove("is-win", "is-lose", "is-draw");
        dom.fighterLeft.classList.remove("is-winner", "is-loser", "is-draw");
        dom.fighterRight.classList.remove("is-winner", "is-loser", "is-draw");

        if (result === "win") {
            dom.fighterLeft.classList.add("is-winner");
            dom.fighterRight.classList.add("is-loser");
            dom.resultBanner.classList.add("is-win");
            dom.resultTitle.textContent = "You Win!";
        } else if (result === "lose") {
            dom.fighterLeft.classList.add("is-loser");
            dom.fighterRight.classList.add("is-winner");
            dom.resultBanner.classList.add("is-lose");
            dom.resultTitle.textContent = "CPU Wins Round!";
        } else {
            dom.fighterLeft.classList.add("is-draw");
            dom.fighterRight.classList.add("is-draw");
            dom.resultBanner.classList.add("is-draw");
            dom.resultTitle.textContent = "Deadlock Draw!";
        }
        dom.resultMessage.textContent = message;
        dom.roundStatus.textContent = matchOver ? "Match complete" : "Round complete";
    }

    function applyFriendOutcome(winner, message, matchOver) {
        dom.resultBanner.classList.remove("is-win", "is-lose", "is-draw");
        dom.fighterLeft.classList.remove("is-winner", "is-loser", "is-draw");
        dom.fighterRight.classList.remove("is-winner", "is-loser", "is-draw");

        if (winner === "p1") {
            dom.fighterLeft.classList.add("is-winner");
            dom.fighterRight.classList.add("is-loser");
            dom.resultBanner.classList.add("is-win");
            dom.resultTitle.textContent = `${p1Name()} Takes It!`;
        } else if (winner === "p2") {
            dom.fighterLeft.classList.add("is-loser");
            dom.fighterRight.classList.add("is-winner");
            dom.resultBanner.classList.add("is-win");
            dom.resultTitle.textContent = `${p2Name()} Takes It!`;
        } else {
            dom.fighterLeft.classList.add("is-draw");
            dom.fighterRight.classList.add("is-draw");
            dom.resultBanner.classList.add("is-draw");
            dom.resultTitle.textContent = "Even Clash — Draw!";
        }
        dom.resultMessage.textContent = message;
        dom.roundStatus.textContent = matchOver ? "Match complete" : "Next duel ready";
    }

    // ======================================================================
    // Shared Countdown Animation
    // ======================================================================
    async function runCountdown() {
        dom.fighterLeft.classList.remove("is-locked");
        dom.fighterRight.classList.remove("is-locked");
        dom.lockLeft.hidden = true;
        dom.lockRight.hidden = true;

        setSvg(dom.svgLeft, "icon-stone");
        setSvg(dom.svgRight, "icon-stone");
        dom.nameLeft.textContent = "...";
        dom.nameRight.textContent = "...";
        dom.roundStatus.textContent = "Clashing!";
        dom.resultTitle.textContent = "Brace yourself...";
        dom.resultMessage.textContent = "Stone... Paper... Scissors...";

        dom.fighterLeft.classList.add("is-shaking");
        dom.fighterRight.classList.add("is-shaking");
        dom.vsBadge.classList.add("is-countdown");

        const steps = ["STONE", "PAPER", "SCISSORS"];
        for (let i = 0; i < steps.length; i++) {
            dom.vsBadge.textContent = steps[i];
            sound.tick(i);
            await wait(230);
        }
    }

    // ======================================================================
    // Play vs CPU
    // ======================================================================
    async function playCpuRound(choice) {
        if (isAnimating || states.cpu.match_over) return;
        isAnimating = true;
        setControlsDisabled(true);
        clearStageClasses();
        sound.click();

        const btn = dom.choiceButtons.find((b) => b.dataset.choice === choice);
        if (btn) btn.classList.add("is-selected");

        const apiPromise = fetch("/api/play", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                choice,
                mode: states.cpu.mode,
                difficulty: states.cpu.difficulty,
            }),
        }).then(async (res) => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `Error (${res.status})`);
            return data;
        });

        await runCountdown();

        let data;
        try {
            data = await apiPromise;
        } catch (err) {
            clearStageClasses();
            resetArenaText();
            showError(err.message || "Could not reach game server.");
            isAnimating = false;
            setControlsDisabled(false);
            return;
        }

        // Reveal!
        dom.fighterLeft.classList.remove("is-shaking");
        dom.fighterRight.classList.remove("is-shaking");
        dom.vsBadge.classList.remove("is-countdown");
        dom.vsBadge.classList.add("is-shoot");
        dom.vsBadge.textContent = "SHOOT!";
        sound.shoot();

        setSvg(dom.svgLeft, `icon-${data.player_choice}`);
        setSvg(dom.svgRight, `icon-${data.computer_choice}`);
        dom.nameLeft.textContent = CHOICE_LABELS[data.player_choice];
        dom.nameRight.textContent = CHOICE_LABELS[data.computer_choice];

        states.cpu = {
            opponent: "cpu",
            scores: data.scores,
            history: data.history,
            mode: data.mode,
            difficulty: data.difficulty,
            target_wins: data.target_wins,
            round_number: data.round_number,
            match_over: data.match_over,
            match_winner: data.match_winner,
        };

        applyCpuOutcome(data.result, data.message, data.match_over);
        const callout = data.result === "win"
            ? (data.scores.streak >= 3 ? `STREAK ×${data.scores.streak}!` : "+1 WIN!")
            : (data.result === "draw" ? "TIE!" : "OUCH!");
        triggerImpactFX(callout);
        renderScoreboard(true);
        renderHistory();
        renderMatchOver();

        if (data.match_over) {
            if (data.match_winner === "player") {
                sound.victory();
                confetti.celebrate();
            } else {
                sound.defeat();
            }
        } else if (data.result === "win") {
            data.scores.streak >= 3 ? sound.streak() : sound.win();
        } else if (data.result === "lose") {
            sound.lose();
        } else {
            sound.draw();
        }

        await wait(340);
        dom.vsBadge.classList.remove("is-shoot");
        dom.vsBadge.textContent = "VS";
        isAnimating = false;
        setControlsDisabled(false);
    }

    // ======================================================================
    // Play vs Friend (Secret Pass-and-Play + Simultaneous Hotkeys)
    // ======================================================================
    function lockFriendPick(playerKey, choice) {
        if (isAnimating || states.friend.match_over) return;
        if (playerKey === "p1") {
            if (pendingP1) return;
            pendingP1 = choice;
        } else {
            if (pendingP2) return;
            pendingP2 = choice;
        }

        sound.lock();
        updateLockVisuals();
        updateTurnBanner();

        if (!pendingP1 || !pendingP2) {
            // Reset other side's revealed icon to ready while waiting for secret pick
            if (pendingP1 && !pendingP2) {
                setSvg(dom.svgRight, "icon-ready");
                dom.nameRight.textContent = "Your turn!";
                dom.resultTitle.textContent = `${p1Name()} locked in!`;
                dom.resultMessage.textContent = `Hand control to ${p2Name()} — pick secretly!`;
            } else if (!pendingP1 && pendingP2) {
                setSvg(dom.svgLeft, "icon-ready");
                dom.nameLeft.textContent = "Your turn!";
                dom.resultTitle.textContent = `${p2Name()} locked in!`;
                dom.resultMessage.textContent = `Now ${p1Name()}, pick secretly!`;
            }
            dom.resultBanner.classList.remove("is-win", "is-lose", "is-draw");
            dom.fighterLeft.classList.remove("is-winner", "is-loser", "is-draw");
            dom.fighterRight.classList.remove("is-winner", "is-loser", "is-draw");
            return;
        }

        resolveFriendRound();
    }

    async function resolveFriendRound() {
        const c1 = pendingP1;
        const c2 = pendingP2;
        pendingP1 = null;
        pendingP2 = null;

        isAnimating = true;
        setControlsDisabled(true);

        const apiPromise = fetch("/api/pvp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                p1_choice: c1,
                p2_choice: c2,
                mode: states.friend.mode,
                p1_name: p1Name(),
                p2_name: p2Name(),
            }),
        }).then(async (res) => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `Error (${res.status})`);
            return data;
        });

        await runCountdown();

        let data;
        try {
            data = await apiPromise;
        } catch (err) {
            clearStageClasses();
            resetArenaText();
            showError(err.message || "Could not resolve friend duel.");
            isAnimating = false;
            setControlsDisabled(false);
            updateTurnBanner();
            return;
        }

        dom.fighterLeft.classList.remove("is-shaking");
        dom.fighterRight.classList.remove("is-shaking");
        dom.vsBadge.classList.remove("is-countdown");
        dom.vsBadge.classList.add("is-shoot");
        dom.vsBadge.textContent = "SHOOT!";
        sound.shoot();

        setSvg(dom.svgLeft, `icon-${data.p1_choice}`);
        setSvg(dom.svgRight, `icon-${data.p2_choice}`);
        dom.nameLeft.textContent = CHOICE_LABELS[data.p1_choice];
        dom.nameRight.textContent = CHOICE_LABELS[data.p2_choice];

        states.friend = {
            opponent: "friend",
            scores: data.scores,
            p1_name: data.p1_name,
            p2_name: data.p2_name,
            history: data.history,
            mode: data.mode,
            target_wins: data.target_wins,
            round_number: data.round_number,
            match_over: data.match_over,
            match_winner: data.match_winner,
        };

        applyFriendOutcome(data.winner, data.message, data.match_over);
        const callout = data.winner === "p1"
            ? `${p1Name()} +1!`
            : (data.winner === "p2" ? `${p2Name()} +1!` : "CLASH TIE!");
        triggerImpactFX(callout);
        renderScoreboard(true);
        renderHistory();
        renderMatchOver();
        updateTurnBanner();

        if (data.match_over) {
            sound.victory();
            confetti.celebrate();
        } else if (data.winner === "draw") {
            sound.draw();
        } else {
            sound.win();
        }

        await wait(340);
        dom.vsBadge.classList.remove("is-shoot");
        dom.vsBadge.textContent = "VS";
        isAnimating = false;
        setControlsDisabled(false);
    }

    // ======================================================================
    // Reset & Switching
    // ======================================================================
    async function resetCurrent(nextMode = currentState().mode, nextDifficulty = states.cpu.difficulty) {
        if (isAnimating) return;
        isAnimating = true;
        setControlsDisabled(true);
        pendingP1 = null;
        pendingP2 = null;
        sound.click();
        confetti.clear();

        const body = opponent === "cpu"
            ? { opponent: "cpu", mode: nextMode, difficulty: nextDifficulty }
            : { opponent: "friend", mode: nextMode, p1_name: p1Name(), p2_name: p2Name() };

        try {
            const res = await fetch("/api/reset", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `Reset failed (${res.status})`);
            states[opponent] = data;
            renderAll({ animateScores: false, resetArena: true });
        } catch (err) {
            showError(err.message || "Could not reset game.");
        } finally {
            isAnimating = false;
            setControlsDisabled(false);
        }
    }

    function switchOpponent(nextOpp) {
        if (isAnimating || nextOpp === opponent) return;
        sound.click();
        confetti.clear();
        pendingP1 = null;
        pendingP2 = null;
        opponent = nextOpp;
        storage.set(OPP_KEY, opponent);
        renderAll({ animateScores: false, resetArena: currentState().history.length === 0 });
    }

    // ======================================================================
    // Event Wiring
    // ======================================================================
    dom.oppButtons.forEach((btn) => {
        btn.addEventListener("click", () => switchOpponent(btn.dataset.opponent));
    });

    dom.themeDots.forEach((dot) => {
        dot.addEventListener("click", () => {
            sound.click();
            applyTheme(dot.dataset.theme);
        });
    });

    dom.modeButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const mode = btn.dataset.mode;
            if (mode === currentState().mode && !currentState().match_over) return;
            resetCurrent(mode);
        });
    });

    dom.diffButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const diff = btn.dataset.difficulty;
            states.cpu.difficulty = diff;
            storage.set(DIFF_KEY, diff);
            sound.click();
            dom.diffButtons.forEach((b) => b.classList.toggle("is-active", b.dataset.difficulty === diff));
        });
    });

    dom.choiceButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const choice = btn.dataset.choice;
            if (opponent === "cpu") {
                playCpuRound(choice);
            } else {
                // Pass-and-play turn order: P1 picks first, then P2
                const slot = !pendingP1 ? "p1" : "p2";
                lockFriendPick(slot, choice);
            }
        });
    });

    [dom.p1NameInput, dom.p2NameInput].forEach((input) => {
        input.addEventListener("input", () => {
            states.friend.p1_name = p1Name();
            states.friend.p2_name = p2Name();
            storage.set(P1_NAME_KEY, states.friend.p1_name);
            storage.set(P2_NAME_KEY, states.friend.p2_name);
            updateFriendNamesUI();
        });
    });

    dom.resetBtn.addEventListener("click", () => resetCurrent());
    dom.playAgainBtn.addEventListener("click", () => resetCurrent());
    dom.switchOppAfterBtn.addEventListener("click", () => {
        switchOpponent(opponent === "cpu" ? "friend" : "cpu");
    });

    dom.muteBtn.addEventListener("click", () => {
        const muted = sound.toggleMute();
        updateMuteUI();
        if (!muted) sound.click();
    });

    // Keyboard Shortcuts
    document.addEventListener("keydown", (event) => {
        if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
        const tag = event.target && event.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

        const key = event.key.toLowerCase();

        if (key === "m") {
            const muted = sound.toggleMute();
            updateMuteUI();
            if (!muted) sound.click();
            return;
        }

        if ((key === "enter" || key === " ") && currentState().match_over && !isAnimating) {
            if (tag !== "BUTTON") {
                event.preventDefault();
                resetCurrent();
            }
            return;
        }

        if (isAnimating || currentState().match_over) return;

        if (opponent === "cpu") {
            const move = CPU_KEYS[key];
            if (move) {
                event.preventDefault();
                playCpuRound(move);
            }
        } else {
            if (P1_KEYS[key]) {
                event.preventDefault();
                lockFriendPick("p1", P1_KEYS[key]);
            } else if (P2_KEYS[key]) {
                event.preventDefault();
                lockFriendPick("p2", P2_KEYS[key]);
            }
        }
    });

    // Boot
    applyTheme(storage.get(THEME_KEY) || "neon");
    updateMuteUI();
    initTiltCards();
    renderAll({ animateScores: false, resetArena: currentState().history.length === 0 });
})();
