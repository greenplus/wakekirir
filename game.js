"use strict";

const CARD_TYPES = [1, 2, 3, 4];
const ROLE_COUNT = 9;
const PICK_COUNT = 3;
const QUESTION_COUNT = 10;

const els = {
    timer: document.getElementById("timer"),
    questionNumber: document.getElementById("question-number"),
    startPanel: document.getElementById("start-panel"),
    startButton: document.getElementById("start-button"),
    taskArea: document.getElementById("task-area"),
    targetCards: document.getElementById("target-cards"),
    selectedCount: document.getElementById("selected-count"),
    statusText: document.getElementById("status-text"),
    roleBoard: document.getElementById("role-board"),
    stage: document.getElementById("stage"),
    resultPanel: document.getElementById("result-panel"),
    resultTime: document.getElementById("result-time"),
    tweetLink: document.getElementById("tweet-link"),
    restartButton: document.getElementById("restart-button")
};

const state = {
    roles: [],
    questions: [],
    currentQuestion: 0,
    selectedRoleIndexes: [],
    startTime: 0,
    elapsed: 0,
    timerId: 0,
    locked: false,
    finished: false,
    started: false
};

function shuffle(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function allRolePatterns() {
    const patterns = [];
    for (let a = 0; a <= 4; a += 1) {
        for (let b = 0; b <= 4 - a; b += 1) {
            for (let c = 0; c <= 4 - a - b; c += 1) {
                patterns.push([a, b, c, 4 - a - b - c]);
            }
        }
    }
    return patterns;
}

function roleKey(counts) {
    return counts.join("");
}

function addCounts(countList) {
    return countList.reduce((sum, counts) => {
        counts.forEach((count, index) => {
            sum[index] += count;
        });
        return sum;
    }, [0, 0, 0, 0]);
}

function expandCounts(counts) {
    return counts.flatMap((count, index) => Array(count).fill(CARD_TYPES[index]));
}

function combinationTriples(size) {
    const triples = [];
    for (let a = 0; a < size - 2; a += 1) {
        for (let b = a + 1; b < size - 1; b += 1) {
            for (let c = b + 1; c < size; c += 1) {
                triples.push([a, b, c]);
            }
        }
    }
    return triples;
}

function makeQuestionPool(roles) {
    const unique = new Map();
    combinationTriples(roles.length).forEach((sourceIndexes) => {
        const target = addCounts(sourceIndexes.map((index) => roles[index]));
        const key = roleKey(target);
        if (!unique.has(key)) {
            unique.set(key, { target, sourceIndexes });
        }
    });
    return Array.from(unique.values());
}

function hasEnoughVariety(roles) {
    const typeTotals = addCounts(roles);
    const representedTypes = typeTotals.filter(Boolean).length;
    const questionPool = makeQuestionPool(roles);
    return representedTypes === CARD_TYPES.length && questionPool.length >= QUESTION_COUNT;
}

function createRoles() {
    const candidates = allRolePatterns().filter((counts) => {
        const variety = counts.filter(Boolean).length;
        return variety >= 2;
    });

    for (let attempt = 0; attempt < 200; attempt += 1) {
        const roles = shuffle(candidates).slice(0, ROLE_COUNT);
        if (hasEnoughVariety(roles)) {
            return roles;
        }
    }

    return [
        [2, 1, 0, 1],
        [1, 0, 1, 2],
        [1, 0, 2, 1],
        [0, 0, 2, 2],
        [0, 2, 2, 0],
        [1, 3, 0, 0],
        [2, 0, 2, 0],
        [3, 1, 0, 0],
        [0, 2, 0, 2]
    ];
}

function createQuestions(roles) {
    return shuffle(makeQuestionPool(roles)).slice(0, QUESTION_COUNT);
}

function formatSeconds(seconds) {
    return seconds.toFixed(2);
}

function cardElement(type, small = false, covered = false) {
    const card = document.createElement("span");
    card.className = `card type-${type}${small ? " small" : ""}${covered ? " covered" : ""}`;

    const label = document.createElement("span");
    label.textContent = String(type);
    card.appendChild(label);

    return card;
}

function selectedCounts() {
    return addCounts(state.selectedRoleIndexes.map((index) => state.roles[index]));
}

function renderCards(container, counts, small = false) {
    container.replaceChildren();
    expandCounts(counts).forEach((type) => {
        container.appendChild(cardElement(type, small));
    });
}

function renderTargetCards() {
    const question = state.questions[state.currentQuestion];
    const coveredCounts = selectedCounts();
    const usedByType = [0, 0, 0, 0];
    els.targetCards.replaceChildren();

    expandCounts(question.target).forEach((type) => {
        const typeIndex = type - 1;
        const covered = usedByType[typeIndex] < coveredCounts[typeIndex];
        usedByType[typeIndex] += 1;
        els.targetCards.appendChild(cardElement(type, false, covered));
    });
}

function sameCounts(a, b) {
    return a.length === b.length && a.every((value, index) => value === b[index]);
}

function updateTimer() {
    if (state.finished || !state.started) {
        return;
    }
    state.elapsed = (performance.now() - state.startTime) / 1000;
    els.timer.textContent = formatSeconds(state.elapsed);
    state.timerId = requestAnimationFrame(updateTimer);
}

function flash(kind) {
    els.stage.classList.remove("flash-good", "flash-bad");
    void els.stage.offsetWidth;
    els.stage.classList.add(kind === "good" ? "flash-good" : "flash-bad");
    window.setTimeout(() => {
        els.stage.classList.remove("flash-good", "flash-bad");
    }, 180);
}

function renderRoles() {
    els.roleBoard.replaceChildren();
    state.roles.forEach((role, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "role-button";
        button.dataset.index = String(index);
        button.setAttribute("aria-label", `役${index + 1}`);

        const cardWrap = document.createElement("span");
        cardWrap.className = "role-cards";
        renderCards(cardWrap, role, true);

        button.appendChild(cardWrap);
        button.addEventListener("click", () => toggleRole(index));
        els.roleBoard.appendChild(button);
    });
}

function updateSelectionView() {
    const selected = state.selectedRoleIndexes;
    els.selectedCount.textContent = String(selected.length);
    renderTargetCards();

    els.roleBoard.querySelectorAll(".role-button").forEach((button) => {
        const index = Number(button.dataset.index);
        const selectedNow = selected.includes(index);
        button.classList.toggle("selected", selectedNow);
        button.setAttribute("aria-pressed", String(selectedNow));
        button.classList.toggle("locked", state.locked);
    });
}

function renderQuestion() {
    els.questionNumber.textContent = String(state.currentQuestion + 1);
    state.selectedRoleIndexes = [];
    els.statusText.textContent = "3つ選ぶと自動判定";
    updateSelectionView();
}

function resetSelectionAfterMiss() {
    state.selectedRoleIndexes = [];
    state.locked = false;
    els.statusText.textContent = "不一致。もう一度！";
    updateSelectionView();
}

function advanceAfterHit() {
    state.currentQuestion += 1;

    if (state.currentQuestion >= QUESTION_COUNT) {
        finishGame();
        return;
    }

    state.locked = false;
    renderQuestion();
}

function judgeSelection() {
    const target = state.questions[state.currentQuestion].target;
    const picked = selectedCounts();
    state.locked = true;
    updateSelectionView();

    if (sameCounts(picked, target)) {
        els.statusText.textContent = "正解！";
        flash("good");
        window.setTimeout(advanceAfterHit, 260);
    } else {
        flash("bad");
        window.setTimeout(resetSelectionAfterMiss, 260);
    }
}

function toggleRole(index) {
    if (!state.started || state.locked || state.finished) {
        return;
    }

    const selectedAt = state.selectedRoleIndexes.indexOf(index);
    if (selectedAt >= 0) {
        state.selectedRoleIndexes.splice(selectedAt, 1);
    } else if (state.selectedRoleIndexes.length < PICK_COUNT) {
        state.selectedRoleIndexes.push(index);
    }

    updateSelectionView();

    if (state.selectedRoleIndexes.length === PICK_COUNT) {
        judgeSelection();
    } else {
        els.statusText.textContent = `${PICK_COUNT - state.selectedRoleIndexes.length}つ選んでください`;
    }
}

function tweetText() {
    const seconds = formatSeconds(state.elapsed);
    return `分けきりっ！で10問を${seconds}秒でクリアしました！ #分けきりっ`;
}

function finishGame() {
    state.finished = true;
    cancelAnimationFrame(state.timerId);
    state.elapsed = (performance.now() - state.startTime) / 1000;
    els.timer.textContent = formatSeconds(state.elapsed);
    els.resultTime.textContent = `${formatSeconds(state.elapsed)}秒`;
    els.taskArea.hidden = true;
    els.resultPanel.classList.add("show");
    els.roleBoard.querySelectorAll(".role-button").forEach((button) => {
        button.classList.add("locked");
    });

    const shareUrl = new URL("https://twitter.com/intent/tweet");
    shareUrl.searchParams.set("text", tweetText());
    shareUrl.searchParams.set("url", location.href);
    els.tweetLink.href = shareUrl.toString();
}

function startGame() {
    cancelAnimationFrame(state.timerId);
    state.roles = createRoles();
    state.questions = createQuestions(state.roles);
    state.currentQuestion = 0;
    state.selectedRoleIndexes = [];
    state.elapsed = 0;
    state.locked = false;
    state.finished = false;
    state.started = true;
    state.startTime = performance.now();

    els.startPanel.hidden = true;
    els.taskArea.hidden = false;
    els.roleBoard.classList.add("show");
    els.resultPanel.classList.remove("show");
    els.timer.textContent = "0.00";
    renderRoles();
    renderQuestion();
    updateTimer();
}

function showStartScreen() {
    cancelAnimationFrame(state.timerId);
    state.started = false;
    state.finished = false;
    state.locked = false;
    state.selectedRoleIndexes = [];
    state.elapsed = 0;

    els.timer.textContent = "0.00";
    els.questionNumber.textContent = "-";
    els.startPanel.hidden = false;
    els.taskArea.hidden = true;
    els.resultPanel.classList.remove("show");
    els.roleBoard.classList.remove("show");
    els.roleBoard.replaceChildren();
}

document.addEventListener("keydown", (event) => {
    if (!state.started && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        startGame();
        return;
    }

    if (event.key >= "1" && event.key <= "9") {
        event.preventDefault();
        toggleRole(Number(event.key) - 1);
    }

    if (event.key === "Escape" && state.started && !state.locked && !state.finished) {
        state.selectedRoleIndexes = [];
        els.statusText.textContent = "選択をリセットしました";
        updateSelectionView();
    }
});

els.startButton.addEventListener("click", startGame);
els.restartButton.addEventListener("click", startGame);

showStartScreen();
