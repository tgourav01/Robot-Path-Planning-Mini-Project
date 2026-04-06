const ROWS = 14;
const COLS = 24;
const DIRECTIONS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
];

const state = {
    mode: "wall",
    running: false,
    mouseDown: false,
    animationToken: 0,
    start: { row: 2, col: 3 },
    goal: { row: 11, col: 19 },
    walls: new Set(),
    visited: new Set(),
    path: new Set()
};

const elements = {
    grid: document.getElementById("grid"),
    algorithmSelect: document.getElementById("algorithmSelect"),
    speedSelect: document.getElementById("speedSelect"),
    runBtn: document.getElementById("runBtn"),
    clearPathBtn: document.getElementById("clearPathBtn"),
    randomBtn: document.getElementById("randomBtn"),
    resetBtn: document.getElementById("resetBtn"),
    modeWall: document.getElementById("modeWall"),
    modeErase: document.getElementById("modeErase"),
    modeStart: document.getElementById("modeStart"),
    modeGoal: document.getElementById("modeGoal"),
    statusTitle: document.getElementById("statusTitle"),
    statusMessage: document.getElementById("statusMessage"),
    visitedCount: document.getElementById("visitedCount"),
    pathLength: document.getElementById("pathLength"),
    timeTaken: document.getElementById("timeTaken"),
    wallCount: document.getElementById("wallCount")
};

function keyOf(row, col) {
    return `${row},${col}`;
}

function parseKey(key) {
    const [row, col] = key.split(",").map(Number);
    return { row, col };
}

function sameCell(a, b) {
    return a.row === b.row && a.col === b.col;
}

function inBounds(row, col) {
    return row >= 0 && row < ROWS && col >= 0 && col < COLS;
}

function heuristic(a, b) {
    return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function clearSearchState() {
    state.visited.clear();
    state.path.clear();
}

function setStatus(title, message) {
    elements.statusTitle.textContent = title;
    elements.statusMessage.textContent = message;
}

function updateStats(time = 0) {
    elements.visitedCount.textContent = String(state.visited.size);
    elements.pathLength.textContent = String(state.path.size > 0 ? state.path.size - 1 : 0);
    elements.timeTaken.textContent = `${time} ms`;
    elements.wallCount.textContent = String(state.walls.size);
}

function renderGrid() {
    elements.grid.style.setProperty("--cols", COLS);
    elements.grid.innerHTML = "";

    for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
            const cellKey = keyOf(row, col);
            const cell = document.createElement("button");
            cell.type = "button";
            cell.className = "cell";
            cell.dataset.row = String(row);
            cell.dataset.col = String(col);
            cell.setAttribute("aria-label", `Cell ${row}, ${col}`);

            if (state.walls.has(cellKey)) {
                cell.classList.add("wall");
            }
            if (state.visited.has(cellKey)) {
                cell.classList.add("visited");
            }
            if (state.path.has(cellKey)) {
                cell.classList.add("path");
            }
            if (sameCell({ row, col }, state.start)) {
                cell.classList.add("start");
            }
            if (sameCell({ row, col }, state.goal)) {
                cell.classList.add("goal");
            }

            cell.addEventListener("mousedown", () => {
                state.mouseDown = true;
                applyEdit(row, col);
            });

            cell.addEventListener("mouseenter", () => {
                if (state.mouseDown) {
                    applyEdit(row, col);
                }
            });

            cell.addEventListener("click", () => {
                applyEdit(row, col);
            });

            elements.grid.appendChild(cell);
        }
    }

    updateStats();
}

function setMode(mode) {
    state.mode = mode;
    [elements.modeWall, elements.modeErase, elements.modeStart, elements.modeGoal].forEach((button) => {
        button.classList.remove("active");
    });

    if (mode === "wall") elements.modeWall.classList.add("active");
    if (mode === "erase") elements.modeErase.classList.add("active");
    if (mode === "start") elements.modeStart.classList.add("active");
    if (mode === "goal") elements.modeGoal.classList.add("active");
}

function applyEdit(row, col) {
    if (state.running) {
        return;
    }

    const cellKey = keyOf(row, col);
    clearSearchState();

    if (state.mode === "wall") {
        if (!sameCell({ row, col }, state.start) && !sameCell({ row, col }, state.goal)) {
            state.walls.add(cellKey);
        }
    } else if (state.mode === "erase") {
        state.walls.delete(cellKey);
    } else if (state.mode === "start") {
        if (!sameCell({ row, col }, state.goal)) {
            state.walls.delete(cellKey);
            state.start = { row, col };
        }
    } else if (state.mode === "goal") {
        if (!sameCell({ row, col }, state.start)) {
            state.walls.delete(cellKey);
            state.goal = { row, col };
        }
    }

    setStatus("Editing Grid", "Grid updated. Press Run Search when you are ready.");
    renderGrid();
}

function neighborsOf(node) {
    const neighbors = [];

    for (const [dr, dc] of DIRECTIONS) {
        const nextRow = node.row + dr;
        const nextCol = node.col + dc;
        const nextKey = keyOf(nextRow, nextCol);

        if (!inBounds(nextRow, nextCol)) {
            continue;
        }
        if (state.walls.has(nextKey)) {
            continue;
        }

        neighbors.push({ row: nextRow, col: nextCol });
    }

    return neighbors;
}

function reconstructPath(cameFrom, goalKey) {
    if (!cameFrom.has(goalKey) && goalKey !== keyOf(state.start.row, state.start.col)) {
        return [];
    }

    const path = [goalKey];
    let current = goalKey;

    while (cameFrom.has(current)) {
        current = cameFrom.get(current);
        path.push(current);
    }

    return path.reverse();
}

function popLowest(frontier, scoreFn) {
    let bestIndex = 0;
    for (let index = 1; index < frontier.length; index += 1) {
        if (scoreFn(frontier[index]) < scoreFn(frontier[bestIndex])) {
            bestIndex = index;
        }
    }
    return frontier.splice(bestIndex, 1)[0];
}

function runBfs() {
    const startKey = keyOf(state.start.row, state.start.col);
    const goalKey = keyOf(state.goal.row, state.goal.col);
    const queue = [{ ...state.start }];
    const seen = new Set([startKey]);
    const cameFrom = new Map();
    const order = [];

    while (queue.length > 0) {
        const current = queue.shift();
        const currentKey = keyOf(current.row, current.col);
        order.push(currentKey);

        if (currentKey === goalKey) {
            return { order, path: reconstructPath(cameFrom, goalKey) };
        }

        for (const next of neighborsOf(current)) {
            const nextKey = keyOf(next.row, next.col);
            if (seen.has(nextKey)) {
                continue;
            }
            seen.add(nextKey);
            cameFrom.set(nextKey, currentKey);
            queue.push(next);
        }
    }

    return { order, path: [] };
}

function runDfs() {
    const startKey = keyOf(state.start.row, state.start.col);
    const goalKey = keyOf(state.goal.row, state.goal.col);
    const stack = [{ ...state.start }];
    const seen = new Set([startKey]);
    const cameFrom = new Map();
    const order = [];

    while (stack.length > 0) {
        const current = stack.pop();
        const currentKey = keyOf(current.row, current.col);
        order.push(currentKey);

        if (currentKey === goalKey) {
            return { order, path: reconstructPath(cameFrom, goalKey) };
        }

        const neighbors = neighborsOf(current).reverse();
        for (const next of neighbors) {
            const nextKey = keyOf(next.row, next.col);
            if (seen.has(nextKey)) {
                continue;
            }
            seen.add(nextKey);
            cameFrom.set(nextKey, currentKey);
            stack.push(next);
        }
    }

    return { order, path: [] };
}

function runGreedy() {
    const startKey = keyOf(state.start.row, state.start.col);
    const goalKey = keyOf(state.goal.row, state.goal.col);
    const frontier = [{ ...state.start }];
    const seen = new Set([startKey]);
    const cameFrom = new Map();
    const order = [];

    while (frontier.length > 0) {
        const current = popLowest(frontier, (node) => heuristic(node, state.goal));
        const currentKey = keyOf(current.row, current.col);
        order.push(currentKey);

        if (currentKey === goalKey) {
            return { order, path: reconstructPath(cameFrom, goalKey) };
        }

        for (const next of neighborsOf(current)) {
            const nextKey = keyOf(next.row, next.col);
            if (seen.has(nextKey)) {
                continue;
            }
            seen.add(nextKey);
            cameFrom.set(nextKey, currentKey);
            frontier.push(next);
        }
    }

    return { order, path: [] };
}

function runAStar() {
    const startKey = keyOf(state.start.row, state.start.col);
    const goalKey = keyOf(state.goal.row, state.goal.col);
    const frontier = [{ ...state.start }];
    const cameFrom = new Map();
    const gScore = new Map([[startKey, 0]]);
    const frontierSet = new Set([startKey]);
    const order = [];

    while (frontier.length > 0) {
        const current = popLowest(frontier, (node) => {
            const currentKey = keyOf(node.row, node.col);
            const g = gScore.get(currentKey) ?? Number.POSITIVE_INFINITY;
            return g + heuristic(node, state.goal);
        });

        const currentKey = keyOf(current.row, current.col);
        frontierSet.delete(currentKey);
        order.push(currentKey);

        if (currentKey === goalKey) {
            return { order, path: reconstructPath(cameFrom, goalKey) };
        }

        for (const next of neighborsOf(current)) {
            const nextKey = keyOf(next.row, next.col);
            const tentative = (gScore.get(currentKey) ?? Number.POSITIVE_INFINITY) + 1;

            if (tentative < (gScore.get(nextKey) ?? Number.POSITIVE_INFINITY)) {
                cameFrom.set(nextKey, currentKey);
                gScore.set(nextKey, tentative);

                if (!frontierSet.has(nextKey)) {
                    frontier.push(next);
                    frontierSet.add(nextKey);
                }
            }
        }
    }

    return { order, path: [] };
}

function solveCurrentGrid() {
    const algorithm = elements.algorithmSelect.value;

    if (algorithm === "bfs") return runBfs();
    if (algorithm === "dfs") return runDfs();
    if (algorithm === "greedy") return runGreedy();
    return runAStar();
}

function sleep(ms) {
    return new Promise((resolve) => {
        window.setTimeout(resolve, ms);
    });
}

async function animateSearch(result, elapsedMs) {
    state.running = true;
    state.animationToken += 1;
    const token = state.animationToken;
    toggleControls(true);

    clearSearchState();

    for (const cellKey of result.order) {
        if (token !== state.animationToken) {
            return;
        }
        if (cellKey !== keyOf(state.start.row, state.start.col) && cellKey !== keyOf(state.goal.row, state.goal.col)) {
            state.visited.add(cellKey);
        }
        renderGrid();
        await sleep(Number(elements.speedSelect.value));
    }

    if (result.path.length > 0) {
        for (const cellKey of result.path) {
            if (token !== state.animationToken) {
                return;
            }
            if (cellKey !== keyOf(state.start.row, state.start.col) && cellKey !== keyOf(state.goal.row, state.goal.col)) {
                state.path.add(cellKey);
            }
            renderGrid();
            await sleep(Math.max(12, Number(elements.speedSelect.value) - 6));
        }

        setStatus(
            `${elements.algorithmSelect.options[elements.algorithmSelect.selectedIndex].text} Complete`,
            "Path found successfully. Yellow cells show the final robot route."
        );
    } else {
        setStatus(
            `${elements.algorithmSelect.options[elements.algorithmSelect.selectedIndex].text} Complete`,
            "No path found. Try removing some obstacles or repositioning the start and goal."
        );
    }

    updateStats(elapsedMs);
    state.running = false;
    toggleControls(false);
}

function toggleControls(disabled) {
    [
        elements.algorithmSelect,
        elements.speedSelect,
        elements.runBtn,
        elements.randomBtn,
        elements.resetBtn,
        elements.clearPathBtn,
        elements.modeWall,
        elements.modeErase,
        elements.modeStart,
        elements.modeGoal
    ].forEach((element) => {
        element.disabled = disabled;
    });
}

function clearPathOnly() {
    if (state.running) {
        return;
    }
    clearSearchState();
    setStatus("Path Cleared", "Path and visited cells cleared. Obstacles stayed in place.");
    renderGrid();
}

function resetGrid() {
    if (state.running) {
        return;
    }

    state.walls.clear();
    clearSearchState();
    state.start = { row: 2, col: 3 };
    state.goal = { row: 11, col: 19 };
    updateStats();
    setStatus("Ready", "Grid reset. Add obstacles and run a search.");
    renderGrid();
}

function randomObstacles() {
    if (state.running) {
        return;
    }

    state.walls.clear();
    clearSearchState();

    for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
            const cell = { row, col };
            if (sameCell(cell, state.start) || sameCell(cell, state.goal)) {
                continue;
            }
            if (Math.random() < 0.22) {
                state.walls.add(keyOf(row, col));
            }
        }
    }

    setStatus("Random Obstacles", "A new obstacle map was generated. Run a search to test the path.");
    renderGrid();
}

async function handleRun() {
    if (state.running) {
        return;
    }

    clearSearchState();
    renderGrid();
    setStatus("Searching", "The robot is exploring the grid...");

    const startTime = performance.now();
    const result = solveCurrentGrid();
    const elapsedMs = Math.round(performance.now() - startTime);

    await animateSearch(result, elapsedMs);
}

elements.modeWall.addEventListener("click", () => setMode("wall"));
elements.modeErase.addEventListener("click", () => setMode("erase"));
elements.modeStart.addEventListener("click", () => setMode("start"));
elements.modeGoal.addEventListener("click", () => setMode("goal"));
elements.runBtn.addEventListener("click", handleRun);
elements.clearPathBtn.addEventListener("click", clearPathOnly);
elements.randomBtn.addEventListener("click", randomObstacles);
elements.resetBtn.addEventListener("click", resetGrid);

document.addEventListener("mouseup", () => {
    state.mouseDown = false;
});

document.addEventListener("mouseleave", () => {
    state.mouseDown = false;
});

setStatus("Ready", "Draw some obstacles and press Run Search to visualize robot navigation.");
renderGrid();
