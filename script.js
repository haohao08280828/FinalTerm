/* ============================================================
   1142930_FinalTerm — 九路圍棋 3D (script.js)
   Modules: GoEngine, GoGame, GoAI, AudioEngine, FXEngine, GameController
   ============================================================ */

(function (global) {
  "use strict";

  /* ----------------------------------------------------------
     1. GoEngine — Pure 9×9 Rules & Scoring Engine
     ---------------------------------------------------------- */
  const SIZE = 9;
  const EMPTY = 0;
  const BLACK = 1;
  const WHITE = 2;
  const COL_LABELS = ["A", "B", "C", "D", "E", "F", "G", "H", "J"];
  const STAR_POINTS = [
    [2, 2], [2, 6], [4, 4], [6, 2], [6, 6]
  ];
  const HANDICAP_POINTS = {
    2: [[2, 6], [6, 2]],
    3: [[2, 6], [6, 2], [6, 6]],
    4: [[2, 2], [2, 6], [6, 2], [6, 6]],
    5: [[2, 2], [2, 6], [6, 2], [6, 6], [4, 4]],
    6: [[2, 2], [2, 6], [6, 2], [6, 6], [4, 2], [4, 6]],
    7: [[2, 2], [2, 6], [6, 2], [6, 6], [4, 2], [4, 6], [4, 4]],
    8: [[2, 2], [2, 6], [6, 2], [6, 6], [4, 2], [4, 6], [2, 4], [6, 4]],
    9: [[2, 2], [2, 6], [6, 2], [6, 6], [4, 2], [4, 6], [2, 4], [6, 4], [4, 4]]
  };

  function opponent(color) {
    return color === BLACK ? WHITE : BLACK;
  }

  function colorName(color) {
    return color === BLACK ? "黑方" : "白方";
  }

  function keyOf(r, c) {
    return r + "," + c;
  }

  function inBounds(r, c) {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  }

  function coordLabel(r, c) {
    if (!inBounds(r, c)) return "";
    return COL_LABELS[c] + String(SIZE - r);
  }

  function createEmptyBoard() {
    const board = [];
    for (let r = 0; r < SIZE; r++) {
      board.push(new Array(SIZE).fill(EMPTY));
    }
    return board;
  }

  function cloneBoard(board) {
    return board.map((row) => row.slice());
  }

  function boardHash(board) {
    let out = "";
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        out += board[r][c];
      }
    }
    return out;
  }

  function getNeighbors(r, c) {
    const res = [];
    if (r > 0) res.push([r - 1, c]);
    if (r < SIZE - 1) res.push([r + 1, c]);
    if (c > 0) res.push([r, c - 1]);
    if (c < SIZE - 1) res.push([r, c + 1]);
    return res;
  }

  function getDiagonals(r, c) {
    const res = [];
    if (r > 0 && c > 0) res.push([r - 1, c - 1]);
    if (r > 0 && c < SIZE - 1) res.push([r - 1, c + 1]);
    if (r < SIZE - 1 && c > 0) res.push([r + 1, c - 1]);
    if (r < SIZE - 1 && c < SIZE - 1) res.push([r + 1, c + 1]);
    return res;
  }

  function getGroup(board, r, c) {
    if (!inBounds(r, c)) return null;
    const color = board[r][c];
    if (color === EMPTY) return null;

    const visited = new Set([keyOf(r, c)]);
    const libertySet = new Set();
    const stones = [];
    const liberties = [];
    const stack = [[r, c]];

    while (stack.length > 0) {
      const [cr, cc] = stack.pop();
      stones.push([cr, cc]);
      const nbrs = getNeighbors(cr, cc);
      for (let i = 0; i < nbrs.length; i++) {
        const [nr, nc] = nbrs[i];
        const v = board[nr][nc];
        const k = keyOf(nr, nc);
        if (v === EMPTY) {
          if (!libertySet.has(k)) {
            libertySet.add(k);
            liberties.push([nr, nc]);
          }
        } else if (v === color && !visited.has(k)) {
          visited.add(k);
          stack.push([nr, nc]);
        }
      }
    }

    return { color, stones, liberties };
  }

  function evaluateMove(board, r, c, color, koPoint, historySet) {
    if (!inBounds(r, c)) {
      return { legal: false, reason: "bounds" };
    }
    if (board[r][c] !== EMPTY) {
      return { legal: false, reason: "occupied" };
    }
    if (koPoint && koPoint[0] === r && koPoint[1] === c) {
      return { legal: false, reason: "ko" };
    }

    const opp = opponent(color);
    const nextBoard = cloneBoard(board);
    nextBoard[r][c] = color;

    const capturedStones = [];
    const checkedOpp = new Set();
    const nbrs = getNeighbors(r, c);

    for (let i = 0; i < nbrs.length; i++) {
      const [nr, nc] = nbrs[i];
      const nk = keyOf(nr, nc);
      if (nextBoard[nr][nc] === opp && !checkedOpp.has(nk)) {
        const g = getGroup(nextBoard, nr, nc);
        for (let j = 0; j < g.stones.length; j++) {
          checkedOpp.add(keyOf(g.stones[j][0], g.stones[j][1]));
        }
        if (g.liberties.length === 0) {
          for (let j = 0; j < g.stones.length; j++) {
            const [sr, sc] = g.stones[j];
            nextBoard[sr][sc] = EMPTY;
            capturedStones.push([sr, sc]);
          }
        }
      }
    }

    const ownGroup = getGroup(nextBoard, r, c);
    if (ownGroup.liberties.length === 0) {
      return { legal: false, reason: "suicide" };
    }

    const nextHash = boardHash(nextBoard);
    if (historySet && historySet.has(nextHash)) {
      return { legal: false, reason: "ko" };
    }

    // Classic immediate Ko detection
    let nextKoPoint = null;
    if (
      capturedStones.length === 1 &&
      ownGroup.stones.length === 1 &&
      ownGroup.liberties.length === 1
    ) {
      nextKoPoint = [capturedStones[0][0], capturedStones[0][1]];
    }

    // Check which opponent groups are now in Atari
    const opponentAtariGroups = [];
    const checkedAtari = new Set();
    for (let i = 0; i < nbrs.length; i++) {
      const [nr, nc] = nbrs[i];
      const nk = keyOf(nr, nc);
      if (nextBoard[nr][nc] === opp && !checkedAtari.has(nk)) {
        const g = getGroup(nextBoard, nr, nc);
        for (let j = 0; j < g.stones.length; j++) {
          checkedAtari.add(keyOf(g.stones[j][0], g.stones[j][1]));
        }
        if (g.liberties.length === 1) {
          opponentAtariGroups.push(g);
        }
      }
    }

    return {
      legal: true,
      nextBoard,
      nextHash,
      capturedStones,
      nextKoPoint,
      ownGroup,
      opponentAtariGroups
    };
  }

  function isTrueSingleEye(board, r, c, color) {
    if (!inBounds(r, c) || board[r][c] !== EMPTY) return false;
    const nbrs = getNeighbors(r, c);
    for (let i = 0; i < nbrs.length; i++) {
      const [nr, nc] = nbrs[i];
      if (board[nr][nc] !== color) return false;
    }

    const opp = opponent(color);
    const diags = getDiagonals(r, c);
    let oppDiag = 0;
    let emptyDiagAtariRisk = 0;
    for (let i = 0; i < diags.length; i++) {
      const [dr, dc] = diags[i];
      if (board[dr][dc] === opp) {
        oppDiag++;
      } else if (board[dr][dc] === EMPTY) {
        // Count empty diagonal if adjacent to enemy stones as weak diagonal control
        const dn = getNeighbors(dr, dc);
        let touchesOpp = false;
        for (let j = 0; j < dn.length; j++) {
          if (board[dn[j][0]][dn[j][1]] === opp) {
            touchesOpp = true;
            break;
          }
        }
        if (touchesOpp) emptyDiagAtariRisk++;
      }
    }

    const isEdgeOrCorner = diags.length < 4;
    if (isEdgeOrCorner) {
      return oppDiag === 0 && emptyDiagAtariRisk <= 1;
    }
    return oppDiag <= 1 && (oppDiag + emptyDiagAtariRisk) <= 1;
  }

  function analyzeBoard(board) {
    const visited = new Set();
    const groups = [];
    const groupByCell = new Map();
    const atariGroups = [];

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (board[r][c] === EMPTY) continue;
        const k = keyOf(r, c);
        if (visited.has(k)) continue;
        const g = getGroup(board, r, c);
        g.id = groups.length;
        g.eyes = [];
        g.isAlive = false;
        g.inAtari = g.liberties.length === 1;
        groups.push(g);
        for (let i = 0; i < g.stones.length; i++) {
          const sk = keyOf(g.stones[i][0], g.stones[i][1]);
          visited.add(sk);
          groupByCell.set(sk, g);
        }
        if (g.inAtari) {
          atariGroups.push(g);
        }
      }
    }

    const trueEyes = { black: [], white: [] };
    const eyeOwnerMap = new Map();

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (board[r][c] !== EMPTY) continue;
        for (const color of [BLACK, WHITE]) {
          if (isTrueSingleEye(board, r, c, color)) {
            const label = color === BLACK ? "black" : "white";
            trueEyes[label].push([r, c]);
            eyeOwnerMap.set(keyOf(r, c), color);

            // Credit this true eye to each unique adjacent friendly group
            const adjGroupIds = new Set();
            const nbrs = getNeighbors(r, c);
            for (let i = 0; i < nbrs.length; i++) {
              const g = groupByCell.get(keyOf(nbrs[i][0], nbrs[i][1]));
              if (g && g.color === color && !adjGroupIds.has(g.id)) {
                adjGroupIds.add(g.id);
                g.eyes.push([r, c]);
              }
            }
            break;
          }
        }
      }
    }

    let aliveGroupCount = 0;
    for (let i = 0; i < groups.length; i++) {
      if (groups[i].eyes.length >= 2) {
        groups[i].isAlive = true;
        aliveGroupCount++;
      }
    }

    return {
      groups,
      groupByCell,
      atariGroups,
      trueEyes,
      eyeOwnerMap,
      aliveGroupCount
    };
  }

  function suggestDeadStones(board) {
    const analysis = analyzeBoard(board);
    const deadSet = new Set();

    // Flood-fill empty regions to detect small/weak groups enclosed by living opponents
    for (let i = 0; i < analysis.groups.length; i++) {
      const g = analysis.groups[i];
      if (g.isAlive) continue;

      const opp = opponent(g.color);
      // Case 1: Group has only 1 liberty and opponent has a bigger/alive neighboring group
      let touchesAliveOpp = false;
      const seenOpp = new Set();
      for (let j = 0; j < g.stones.length; j++) {
        const nbrs = getNeighbors(g.stones[j][0], g.stones[j][1]);
        for (let k = 0; k < nbrs.length; k++) {
          const og = analysis.groupByCell.get(keyOf(nbrs[k][0], nbrs[k][1]));
          if (og && og.color === opp && !seenOpp.has(og.id)) {
            seenOpp.add(og.id);
            if (og.isAlive || og.liberties.length >= g.liberties.length + 3) {
              touchesAliveOpp = true;
            }
          }
        }
      }

      if (g.liberties.length === 1 && touchesAliveOpp) {
        g.stones.forEach(([sr, sc]) => deadSet.add(keyOf(sr, sc)));
        continue;
      }

      // Case 2: All reachable empty intersections from this group touch only this group + opponent (no friendly alive support)
      if (g.eyes.length < 2 && g.liberties.length <= 3) {
        const visitedEmpty = new Set();
        const queue = g.liberties.slice();
        let oppBorderCount = 0;
        let friendlyOtherAlive = false;
        let emptyCount = 0;

        while (queue.length > 0 && emptyCount <= 18) {
          const [er, ec] = queue.pop();
          const ek = keyOf(er, ec);
          if (visitedEmpty.has(ek)) continue;
          visitedEmpty.add(ek);
          emptyCount++;
          const nbrs = getNeighbors(er, ec);
          for (let k = 0; k < nbrs.length; k++) {
            const [nr, nc] = nbrs[k];
            const v = board[nr][nc];
            if (v === EMPTY) {
              if (!visitedEmpty.has(keyOf(nr, nc))) queue.push([nr, nc]);
            } else if (v === opp) {
              oppBorderCount++;
            } else if (v === g.color) {
              const fg = analysis.groupByCell.get(keyOf(nr, nc));
              if (fg && fg.id !== g.id && (fg.isAlive || fg.liberties.length >= 4)) {
                friendlyOtherAlive = true;
              }
            }
          }
        }

        if (!friendlyOtherAlive && oppBorderCount >= 3 && emptyCount <= 6) {
          g.stones.forEach(([sr, sc]) => deadSet.add(keyOf(sr, sc)));
        }
      }
    }

    return deadSet;
  }

  function calculateScore(board, deadSet, captures, komi, activeRule) {
    const clean = cloneBoard(board);
    let deadBlack = 0;
    let deadWhite = 0;
    let blackStones = 0;
    let whiteStones = 0;

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = clean[r][c];
        if (v === EMPTY) continue;
        if (deadSet && deadSet.has(keyOf(r, c))) {
          if (v === BLACK) deadBlack++;
          else deadWhite++;
          clean[r][c] = EMPTY;
        } else {
          if (v === BLACK) blackStones++;
          else whiteStones++;
        }
      }
    }

    const territoryMap = createEmptyBoard();
    const visited = new Set();
    const blackTerritory = [];
    const whiteTerritory = [];
    const neutral = [];

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (clean[r][c] !== EMPTY) continue;
        const startKey = keyOf(r, c);
        if (visited.has(startKey)) continue;

        const region = [];
        const stack = [[r, c]];
        visited.add(startKey);
        let touchesBlack = false;
        let touchesWhite = false;

        while (stack.length > 0) {
          const [cr, cc] = stack.pop();
          region.push([cr, cc]);
          const nbrs = getNeighbors(cr, cc);
          for (let i = 0; i < nbrs.length; i++) {
            const [nr, nc] = nbrs[i];
            const v = clean[nr][nc];
            if (v === BLACK) {
              touchesBlack = true;
            } else if (v === WHITE) {
              touchesWhite = true;
            } else {
              const nk = keyOf(nr, nc);
              if (!visited.has(nk)) {
                visited.add(nk);
                stack.push([nr, nc]);
              }
            }
          }
        }

        if (touchesBlack && !touchesWhite) {
          for (let i = 0; i < region.length; i++) {
            const [rr, rc] = region[i];
            territoryMap[rr][rc] = BLACK;
            blackTerritory.push([rr, rc]);
          }
        } else if (touchesWhite && !touchesBlack) {
          for (let i = 0; i < region.length; i++) {
            const [rr, rc] = region[i];
            territoryMap[rr][rc] = WHITE;
            whiteTerritory.push([rr, rc]);
          }
        } else {
          for (let i = 0; i < region.length; i++) {
            neutral.push(region[i]);
          }
        }
      }
    }

    const capB = captures ? captures.black : 0;
    const capW = captures ? captures.white : 0;
    const komiNum = Number(komi) || 0;

    const chineseBlack = blackStones + blackTerritory.length;
    const chineseWhite = whiteStones + whiteTerritory.length + komiNum;
    const chineseDiff = Number((chineseBlack - chineseWhite).toFixed(2));
    const chinese = {
      black: Number(chineseBlack.toFixed(2)),
      white: Number(chineseWhite.toFixed(2)),
      diff: chineseDiff,
      winner: chineseDiff > 0 ? BLACK : (chineseDiff < 0 ? WHITE : EMPTY)
    };

    const japaneseBlack = blackTerritory.length + capB + deadWhite;
    const japaneseWhite = whiteTerritory.length + capW + deadBlack + komiNum;
    const japaneseDiff = Number((japaneseBlack - japaneseWhite).toFixed(2));
    const japanese = {
      black: Number(japaneseBlack.toFixed(2)),
      white: Number(japaneseWhite.toFixed(2)),
      diff: japaneseDiff,
      winner: japaneseDiff > 0 ? BLACK : (japaneseDiff < 0 ? WHITE : EMPTY)
    };

    const rule = activeRule === "japanese" ? "japanese" : "chinese";
    const active = rule === "japanese" ? japanese : chinese;

    return {
      activeRule: rule,
      winner: active.winner,
      diff: Math.abs(active.diff),
      chinese,
      japanese,
      blackStones,
      whiteStones,
      blackTerritory: blackTerritory.length,
      whiteTerritory: whiteTerritory.length,
      dameCount: neutral.length,
      deadBlack,
      deadWhite,
      capturesBlack: capB,
      capturesWhite: capW,
      komi: komiNum,
      territoryMap
    };
  }

  const GoEngine = {
    SIZE,
    EMPTY,
    BLACK,
    WHITE,
    COL_LABELS,
    STAR_POINTS,
    HANDICAP_POINTS,
    opponent,
    colorName,
    keyOf,
    inBounds,
    coordLabel,
    createEmptyBoard,
    cloneBoard,
    boardHash,
    getNeighbors,
    getDiagonals,
    getGroup,
    evaluateMove,
    isTrueSingleEye,
    analyzeBoard,
    suggestDeadStones,
    calculateScore
  };

  /* ----------------------------------------------------------
     2. GoGame — Stateful Match Session
     ---------------------------------------------------------- */
  class GoGame {
    constructor(options) {
      this.reset(options || {});
    }

    reset(options) {
      const opts = options || {};
      this.handicap = Number(opts.handicap) || 0;
      if (this.handicap < 2 || this.handicap > 9) this.handicap = 0;

      this.scoringRule = opts.scoringRule === "japanese" ? "japanese" : "chinese";
      if (opts.komi !== undefined && opts.komi !== null && opts.komi !== "") {
        this.komi = Number(opts.komi);
      } else {
        this.komi = this.handicap > 0 ? 0.5 : 6.5;
      }

      this.board = createEmptyBoard();
      this.moveNumberGrid = createEmptyBoard();
      this.captures = { black: 0, white: 0 };
      this.koPoint = null;
      this.historySet = new Set();
      this.undoStack = [];
      this.moveHistory = [];
      this.passCount = 0;
      this.phase = "playing"; // "playing" | "scoring" | "finished"
      this.deadSet = new Set();
      this.winner = EMPTY;
      this.winReason = "";
      this.lastMove = null;
      this.lastScore = null;
      this.handicapStones = [];

      if (this.handicap >= 2) {
        const pts = HANDICAP_POINTS[this.handicap];
        for (let i = 0; i < pts.length; i++) {
          const [r, c] = pts[i];
          this.board[r][c] = BLACK;
          this.handicapStones.push([r, c]);
        }
        this.turn = WHITE; // White plays first in handicap games
      } else {
        this.turn = BLACK;
      }

      this.historySet.add(boardHash(this.board));
    }

    _snapshot() {
      return {
        board: cloneBoard(this.board),
        moveNumberGrid: cloneBoard(this.moveNumberGrid),
        turn: this.turn,
        captures: { black: this.captures.black, white: this.captures.white },
        koPoint: this.koPoint ? [this.koPoint[0], this.koPoint[1]] : null,
        historySet: new Set(this.historySet),
        moveHistory: this.moveHistory.slice(),
        passCount: this.passCount,
        phase: this.phase,
        deadSet: new Set(this.deadSet),
        winner: this.winner,
        winReason: this.winReason,
        lastMove: this.lastMove ? { ...this.lastMove } : null,
        lastScore: this.lastScore
      };
    }

    _restore(snap) {
      this.board = snap.board;
      this.moveNumberGrid = snap.moveNumberGrid;
      this.turn = snap.turn;
      this.captures = snap.captures;
      this.koPoint = snap.koPoint;
      this.historySet = snap.historySet;
      this.moveHistory = snap.moveHistory;
      this.passCount = snap.passCount;
      this.phase = snap.phase;
      this.deadSet = snap.deadSet;
      this.winner = snap.winner;
      this.winReason = snap.winReason;
      this.lastMove = snap.lastMove;
      this.lastScore = snap.lastScore;
    }

    playMove(r, c) {
      if (this.phase !== "playing") {
        return { ok: false, reason: "phase" };
      }

      const color = this.turn;
      const evalRes = evaluateMove(this.board, r, c, color, this.koPoint, this.historySet);
      if (!evalRes.legal) {
        return { ok: false, reason: evalRes.reason };
      }

      this.undoStack.push(this._snapshot());

      this.board = evalRes.nextBoard;
      this.historySet.add(evalRes.nextHash);
      this.koPoint = evalRes.nextKoPoint;
      this.passCount = 0;

      const capCount = evalRes.capturedStones.length;
      if (capCount > 0) {
        if (color === BLACK) this.captures.black += capCount;
        else this.captures.white += capCount;

        // Clear move number label on captured intersections
        for (let i = 0; i < evalRes.capturedStones.length; i++) {
          const [cr, cc] = evalRes.capturedStones[i];
          this.moveNumberGrid[cr][cc] = 0;
        }
      }

      const moveNum = this.moveHistory.length + 1;
      this.moveNumberGrid[r][c] = moveNum;

      const entry = {
        number: moveNum,
        color,
        type: "move",
        r,
        c,
        coord: coordLabel(r, c),
        captured: capCount,
        koCreated: Boolean(evalRes.nextKoPoint),
        atariCount: evalRes.opponentAtariGroups.length
      };
      this.moveHistory.push(entry);
      this.lastMove = { r, c, color, number: moveNum };
      this.turn = opponent(color);

      return {
        ok: true,
        color,
        r,
        c,
        moveNumber: moveNum,
        capturedStones: evalRes.capturedStones,
        koPoint: evalRes.nextKoPoint,
        opponentAtariGroups: evalRes.opponentAtariGroups,
        ownGroup: evalRes.ownGroup
      };
    }

    pass() {
      if (this.phase !== "playing") {
        return { ok: false, reason: "phase" };
      }

      this.undoStack.push(this._snapshot());

      const color = this.turn;
      this.passCount += 1;
      this.koPoint = null;

      const moveNum = this.moveHistory.length + 1;
      this.moveHistory.push({
        number: moveNum,
        color,
        type: "pass",
        coord: "虛著"
      });
      this.lastMove = null;
      this.turn = opponent(color);

      let enteredScoring = false;
      if (this.passCount >= 2) {
        this.phase = "scoring";
        this.deadSet = new Set();
        enteredScoring = true;
      }

      return {
        ok: true,
        color,
        passCount: this.passCount,
        enteredScoring
      };
    }

    undo() {
      if (this.undoStack.length === 0) return false;
      const snap = this.undoStack.pop();
      this._restore(snap);
      return true;
    }

    resign(color) {
      if (this.phase === "finished") return false;
      const loser = color === BLACK || color === WHITE ? color : this.turn;
      this.undoStack.push(this._snapshot());
      this.phase = "finished";
      this.winner = opponent(loser);
      this.winReason = colorName(loser) + "中盤認輸";
      this.lastScore = calculateScore(
        this.board,
        this.deadSet,
        this.captures,
        this.komi,
        this.scoringRule
      );
      return true;
    }

    toggleDeadGroup(r, c) {
      if (this.phase !== "scoring") return false;
      if (!inBounds(r, c) || this.board[r][c] === EMPTY) return false;
      const group = getGroup(this.board, r, c);
      if (!group) return false;

      const firstKey = keyOf(group.stones[0][0], group.stones[0][1]);
      const markDead = !this.deadSet.has(firstKey);
      for (let i = 0; i < group.stones.length; i++) {
        const k = keyOf(group.stones[i][0], group.stones[i][1]);
        if (markDead) this.deadSet.add(k);
        else this.deadSet.delete(k);
      }
      return true;
    }

    autoMarkDead() {
      if (this.phase !== "scoring") return 0;
      this.deadSet = suggestDeadStones(this.board);
      return this.deadSet.size;
    }

    resumeFromScoring() {
      if (this.phase !== "scoring") return false;
      this.phase = "playing";
      this.passCount = 0;
      this.deadSet = new Set();
      return true;
    }

    previewScore() {
      return calculateScore(
        this.board,
        this.deadSet,
        this.captures,
        this.komi,
        this.scoringRule
      );
    }

    finalizeScore() {
      const score = calculateScore(
        this.board,
        this.deadSet,
        this.captures,
        this.komi,
        this.scoringRule
      );
      this.phase = "finished";
      this.winner = score.winner;
      this.lastScore = score;
      const ruleText = this.scoringRule === "japanese" ? "比目法" : "數子法";
      if (score.winner === EMPTY) {
        this.winReason = ruleText + "和棋";
      } else {
        this.winReason =
          ruleText + "勝 " + score.diff + (this.scoringRule === "japanese" ? " 目" : " 子");
      }
      return score;
    }

    getHoverInfo(r, c) {
      if (!inBounds(r, c)) return null;
      const coord = coordLabel(r, c);
      const val = this.board[r][c];
      if (val !== EMPTY) {
        const analysis = analyzeBoard(this.board);
        const g = analysis.groupByCell.get(keyOf(r, c));
        return {
          occupied: true,
          coord,
          color: val,
          groupSize: g ? g.stones.length : 1,
          liberties: g ? g.liberties.length : 0,
          eyes: g ? g.eyes.length : 0,
          isAlive: g ? g.isAlive : false,
          inAtari: g ? g.inAtari : false,
          isDeadMarked: this.deadSet.has(keyOf(r, c))
        };
      }

      const evalRes = evaluateMove(this.board, r, c, this.turn, this.koPoint, this.historySet);
      const isEyeB = isTrueSingleEye(this.board, r, c, BLACK);
      const isEyeW = isTrueSingleEye(this.board, r, c, WHITE);
      return {
        occupied: false,
        coord,
        legal: evalRes.legal,
        reason: evalRes.reason || "",
        captures: evalRes.legal ? evalRes.capturedStones.length : 0,
        libertiesAfter: evalRes.legal ? evalRes.ownGroup.liberties.length : 0,
        isEyeFor: isEyeB ? BLACK : (isEyeW ? WHITE : EMPTY)
      };
    }
  }

  /* ----------------------------------------------------------
     3. GoAI — Smart Heuristic 9×9 AI Player
     ---------------------------------------------------------- */
  const GoAI = {
    chooseMove(game) {
      if (game.phase !== "playing") return { type: "pass" };

      const color = game.turn;
      const opp = opponent(color);
      const board = game.board;
      const analysis = analyzeBoard(board);
      const moves = [];

      // Locate own groups currently in Atari and their sole liberty
      const savePoints = new Map();
      for (let i = 0; i < analysis.atariGroups.length; i++) {
        const g = analysis.atariGroups[i];
        if (g.color === color && g.liberties.length === 1) {
          const [lr, lc] = g.liberties[0];
          const k = keyOf(lr, lc);
          savePoints.set(k, (savePoints.get(k) || 0) + g.stones.length);
        }
      }

      const lastMove = game.lastMove;
      const stoneCount = game.moveHistory.length;

      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (board[r][c] !== EMPTY) continue;
          const ev = evaluateMove(board, r, c, color, game.koPoint, game.historySet);
          if (!ev.legal) continue;

          let score = 0;
          const k = keyOf(r, c);
          const ownLibs = ev.ownGroup.liberties.length;
          const capCount = ev.capturedStones.length;

          // Never fill own true eye unless capturing opponent stones
          if (isTrueSingleEye(board, r, c, color) && capCount === 0) {
            score -= 520;
          }

          // Capture bonus
          if (capCount > 0) {
            score += 125 * capCount;
            if (savePoints.has(k)) score += 90;
          }

          // Saving own group in Atari
          if (savePoints.has(k)) {
            const groupSize = savePoints.get(k);
            if (ownLibs >= 2) {
              score += 78 + groupSize * 22;
            } else {
              score -= 35; // still in Atari after extending
            }
          }

          // Putting opponent in Atari
          for (let i = 0; i < ev.opponentAtariGroups.length; i++) {
            const og = ev.opponentAtariGroups[i];
            score += 48 + Math.min(og.stones.length, 5) * 14;
          }

          // Self-atari penalty
          if (ownLibs === 1 && capCount === 0) {
            score -= 95;
          } else if (ownLibs === 2 && capCount === 0) {
            score -= 10;
          } else if (ownLibs >= 3) {
            score += 8;
          }

          // Opening positional weights tailored for 9×9
          const distCenter = Math.abs(r - 4) + Math.abs(c - 4);
          if (stoneCount < 14) {
            if (r === 4 && c === 4) score += 26;
            if ((r === 2 || r === 6) && (c === 2 || c === 6)) score += 24;
            if (r >= 2 && r <= 6 && c >= 2 && c <= 6) score += 12;
            score += Math.max(0, 8 - distCenter) * 1.4;
          } else {
            // Avoid playing on first line unless capturing/saving
            if (r === 0 || r === 8 || c === 0 || c === 8) score -= 9;
          }

          // Shape & local engagement
          const nbrs = getNeighbors(r, c);
          let adjOwn = 0;
          let adjOpp = 0;
          let adjEmpty = 0;
          for (let i = 0; i < nbrs.length; i++) {
            const v = board[nbrs[i][0]][nbrs[i][1]];
            if (v === color) adjOwn++;
            else if (v === opp) adjOpp++;
            else adjEmpty++;
          }

          if (adjOpp >= 1 && adjOwn >= 1) score += 14; // fighting contact / cutting
          if (adjOwn === 4) score -= 60; // solid clump fill
          if (adjOpp === 0 && adjOwn === 0 && adjEmpty === 4 && stoneCount > 18) score -= 8;

          // Subtle response near opponent's last move
          if (lastMove) {
            const dLast = Math.abs(r - lastMove.r) + Math.abs(c - lastMove.c);
            if (dLast === 1) score += 11;
            else if (dLast === 2) score += 9;
            else if (dLast === 3) score += 4;
          }

          // Avoid invading completely settled dead enemy eye
          if (isTrueSingleEye(board, r, c, opp) && capCount === 0 && ev.opponentAtariGroups.length === 0) {
            score -= 140;
          }

          // Slight variety
          score += Math.random() * 5.5;
          moves.push({ r, c, score });
        }
      }

      if (moves.length === 0) return { type: "pass" };

      moves.sort((a, b) => b.score - a.score);
      const best = moves[0];

      if (best.score < -18) return { type: "pass" };
      if (game.passCount === 1 && best.score < 16) return { type: "pass" };

      return { type: "move", r: best.r, c: best.c };
    }
  };

  /* ----------------------------------------------------------
     4. AudioEngine — Web Audio API Pentatonic BGM & SFX
     ---------------------------------------------------------- */
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.bgmGain = null;
      this.sfxGain = null;
      this.bgmEnabled = true;
      this.sfxEnabled = true;
      this.bgmVolume = 0.42;
      this.sfxVolume = 0.8;
      this.bgmTimer = null;
      this.stepIndex = 0;
      this.unlocked = false;

      // D major pentatonic melody evoking Guzheng / tea-room ambience
      this.melody = [
        293.66, 369.99, 440.0, 587.33, 493.88, 440.0, 369.99, 329.63,
        293.66, 0,      440.0, 587.33, 659.25, 587.33, 493.88, 440.0,
        369.99, 440.0,  493.88, 369.99, 329.63, 293.66, 0, 293.66
      ];
      this.bass = [146.83, 0, 0, 0, 220.0, 0, 0, 0];
    }

    ensureContext() {
      if (typeof window === "undefined") return false;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.9;
        this.masterGain.connect(this.ctx.destination);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.bgmEnabled ? this.bgmVolume : 0;
        this.bgmGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0;
        this.sfxGain.connect(this.masterGain);

        // Soft echo feedback for Guzheng strings
        this.delay = this.ctx.createDelay(0.6);
        this.delay.delayTime.value = 0.34;
        this.delayFeedback = this.ctx.createGain();
        this.delayFeedback.gain.value = 0.28;
        this.delayFilter = this.ctx.createBiquadFilter();
        this.delayFilter.type = "lowpass";
        this.delayFilter.frequency.value = 1400;
        this.delay.connect(this.delayFilter);
        this.delayFilter.connect(this.delayFeedback);
        this.delayFeedback.connect(this.delay);
        this.delayFilter.connect(this.bgmGain);
      }

      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
      this.updateBgmLoop();
      return true;
    }

    setBgmEnabled(enabled) {
      this.bgmEnabled = Boolean(enabled);
      if (this.bgmGain && this.ctx) {
        this.bgmGain.gain.setTargetAtTime(this.bgmEnabled ? this.bgmVolume : 0, this.ctx.currentTime, 0.12);
      }
      this.updateBgmLoop();
    }

    setBgmVolume(vol) {
      this.bgmVolume = Math.max(0, Math.min(1, Number(vol)));
      if (this.bgmGain && this.ctx) {
        this.bgmGain.gain.setTargetAtTime(this.bgmEnabled ? this.bgmVolume : 0, this.ctx.currentTime, 0.08);
      }
    }

    setSfxEnabled(enabled) {
      this.sfxEnabled = Boolean(enabled);
      if (this.sfxGain && this.ctx) {
        this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, this.ctx.currentTime, 0.05);
      }
    }

    setSfxVolume(vol) {
      this.sfxVolume = Math.max(0, Math.min(1, Number(vol)));
      if (this.sfxGain && this.ctx) {
        this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, this.ctx.currentTime, 0.05);
      }
    }

    updateBgmLoop() {
      if (this.bgmEnabled && this.unlocked && !this.bgmTimer) {
        this.bgmTimer = window.setInterval(() => this._playBgmStep(), 880);
      } else if ((!this.bgmEnabled || !this.unlocked) && this.bgmTimer) {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }

    _playBgmStep() {
      if (!this.ctx || this.ctx.state !== "running" || !this.bgmEnabled) return;
      const now = this.ctx.currentTime;
      const freq = this.melody[this.stepIndex % this.melody.length];
      const bassFreq = this.bass[this.stepIndex % this.bass.length];
      this.stepIndex++;

      if (freq > 0) {
        this._pluckNote(freq, now, 1.55, 0.16, "triangle");
      }
      if (bassFreq > 0) {
        this._pluckNote(bassFreq, now, 3.2, 0.12, "sine");
      }
    }

    _pluckNote(freq, time, duration, peak, wave) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      osc.type = wave || "triangle";
      osc.frequency.setValueAtTime(freq, time);
      // Slight vibrato shimmer
      osc.frequency.exponentialRampToValueAtTime(freq * 1.003, time + duration * 0.45);
      osc.frequency.exponentialRampToValueAtTime(freq, time + duration);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(freq * 4.2, time);
      filter.frequency.exponentialRampToValueAtTime(freq * 1.1, time + duration);

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, time + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.bgmGain);
      if (this.delay) env.connect(this.delay);

      osc.start(time);
      osc.stop(time + duration + 0.04);
    }

    _noiseBurst(time, duration, centerFreq, q, gainLevel) {
      const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.25));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(centerFreq, time);
      filter.Q.setValueAtTime(q, time);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(gainLevel, time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      src.connect(filter);
      filter.connect(env);
      env.connect(this.sfxGain);
      src.start(time);
    }

    playStone(color, style) {
      if (!this.sfxEnabled || !this.ensureContext()) return;
      const now = this.ctx.currentTime;

      // Crisp stone-on-Kaya-wood click
      const clickFreq = color === BLACK ? 1950 : 2450;
      this._noiseBurst(now, 0.045, clickFreq, 2.2, 0.48);

      // Warm resonant wood body thump
      const body = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      body.type = "sine";
      const startF = color === BLACK ? 215 : 265;
      const endF = color === BLACK ? 92 : 118;
      body.frequency.setValueAtTime(startF, now);
      body.frequency.exponentialRampToValueAtTime(endF, now + 0.09);

      env.gain.setValueAtTime(0.34, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      body.connect(env);
      env.connect(this.sfxGain);
      body.start(now);
      body.stop(now + 0.16);

      // Cinematic sub-bass impact punch
      const sub = this.ctx.createOscillator();
      const sEnv = this.ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(112, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.18);
      sEnv.gain.setValueAtTime(0.24, now);
      sEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      sub.connect(sEnv);
      sEnv.connect(this.sfxGain);
      sub.start(now);
      sub.stop(now + 0.24);

      // Material-specific subtle overtone
      if (style === "jade" || style === "celestial") {
        const chime = this.ctx.createOscillator();
        const cEnv = this.ctx.createGain();
        chime.type = "sine";
        const cf = style === "jade" ? (color === BLACK ? 880 : 1174) : (color === BLACK ? 740 : 1318);
        chime.frequency.setValueAtTime(cf, now);
        cEnv.gain.setValueAtTime(0.11, now);
        cEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
        chime.connect(cEnv);
        cEnv.connect(this.sfxGain);
        chime.start(now);
        chime.stop(now + 0.34);
      }
    }

    playCapture(count) {
      if (!this.sfxEnabled || !this.ensureContext()) return;
      const now = this.ctx.currentTime;

      // Dramatic low-mid gong / energy swell chord
      [146.83, 220.0, 293.66].forEach((freq, idx) => {
        const gong = this.ctx.createOscillator();
        const gEnv = this.ctx.createGain();
        gong.type = idx === 0 ? "triangle" : "sine";
        gong.frequency.setValueAtTime(freq * 1.02, now);
        gong.frequency.exponentialRampToValueAtTime(freq * 0.98, now + 0.55);
        gEnv.gain.setValueAtTime(0.0001, now);
        gEnv.gain.linearRampToValueAtTime(idx === 0 ? 0.2 : 0.1, now + 0.02);
        gEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
        gong.connect(gEnv);
        gEnv.connect(this.sfxGain);
        gong.start(now);
        gong.stop(now + 0.66);
      });

      const clicks = Math.min(Math.max(count, 1), 6);
      for (let i = 0; i < clicks; i++) {
        const t = now + i * 0.055;
        this._noiseBurst(t, 0.04, 2800 + i * 260, 3.2, 0.36);
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(520 + i * 110, t);
        osc.frequency.exponentialRampToValueAtTime(880 + i * 140, t + 0.14);
        env.gain.setValueAtTime(0.18, t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        osc.connect(env);
        env.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.28);
      }

      // High pentatonic sparkle cascade
      [587.33, 739.99, 880, 1174.66].forEach((freq, i) => {
        const t = now + 0.06 + i * 0.045;
        const sp = this.ctx.createOscillator();
        const spEnv = this.ctx.createGain();
        sp.type = "sine";
        sp.frequency.setValueAtTime(freq, t);
        spEnv.gain.setValueAtTime(0.08, t);
        spEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        sp.connect(spEnv);
        spEnv.connect(this.sfxGain);
        sp.start(t);
        sp.stop(t + 0.38);
      });
    }

    playAtari() {
      if (!this.sfxEnabled || !this.ensureContext()) return;
      const now = this.ctx.currentTime;
      [0, 0.12].forEach((offset, idx) => {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(idx === 0 ? 460 : 540, now + offset);
        env.gain.setValueAtTime(0.14, now + offset);
        env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
        osc.connect(env);
        env.connect(this.sfxGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.18);
      });
    }

    playForbidden() {
      if (!this.sfxEnabled || !this.ensureContext()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(78, now + 0.11);
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 380;
      env.gain.setValueAtTime(0.18, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      osc.connect(filter);
      filter.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playPass() {
      if (!this.sfxEnabled || !this.ensureContext()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.22);
      env.gain.setValueAtTime(0.16, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    playUndo() {
      if (!this.sfxEnabled || !this.ensureContext()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
      env.gain.setValueAtTime(0.16, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playVictory() {
      if (!this.sfxEnabled || !this.ensureContext()) return;
      const now = this.ctx.currentTime;
      const notes = [293.66, 369.99, 440, 587.33, 739.99, 880];
      notes.forEach((f, idx) => {
        const t = now + idx * 0.09;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, t);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.18, t + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
        osc.connect(env);
        env.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 1.2);
      });
    }
  }

  /* ----------------------------------------------------------
     5. FXEngine — Board Ripples/Particles & Ambient Atmosphere
     ---------------------------------------------------------- */
  class FXEngine {
    constructor(boardCanvas, ambientCanvas) {
      this.boardCanvas = boardCanvas;
      this.bCtx = boardCanvas ? boardCanvas.getContext("2d") : null;
      this.ambientCanvas = ambientCanvas;
      this.aCtx = ambientCanvas ? ambientCanvas.getContext("2d") : null;
      this.enabled = true;
      this.theme = "kaya";
      this.ripples = [];
      this.seals = [];
      this.flashes = [];
      this.gridPulses = [];
      this.arcs = [];
      this.particles = [];
      this.soulOrbs = [];
      this.floatTexts = [];
      this.ambientMotes = [];
      this.ambientSparks = [];
      this.confetti = [];
      this.rafId = null;

      this._resizeBoard = this._resizeBoard.bind(this);
      this._resizeAmbient = this._resizeAmbient.bind(this);
      this._tick = this._tick.bind(this);

      if (typeof window !== "undefined") {
        this._initAmbient();
        this._resizeBoard();
        this._resizeAmbient();
        window.addEventListener("resize", this._resizeAmbient);
        if (typeof ResizeObserver !== "undefined" && this.boardCanvas && this.boardCanvas.parentElement) {
          this.ro = new ResizeObserver(this._resizeBoard);
          this.ro.observe(this.boardCanvas.parentElement);
        }
        this.rafId = window.requestAnimationFrame(this._tick);
      }
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (!this.enabled) {
        this.ripples.length = 0;
        this.seals.length = 0;
        this.flashes.length = 0;
        this.gridPulses.length = 0;
        this.arcs.length = 0;
        this.particles.length = 0;
        this.soulOrbs.length = 0;
        this.floatTexts.length = 0;
        this.ambientSparks.length = 0;
        if (this.bCtx) {
          this.bCtx.clearRect(0, 0, this.boardCanvas.width, this.boardCanvas.height);
        }
      }
    }

    setTheme(theme) {
      this.theme = theme || "kaya";
    }

    _resizeBoard() {
      if (!this.boardCanvas || !this.boardCanvas.parentElement) return;
      const rect = this.boardCanvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (this.boardCanvas.width !== w || this.boardCanvas.height !== h) {
        this.boardCanvas.width = w;
        this.boardCanvas.height = h;
      }
    }

    _resizeAmbient() {
      if (!this.ambientCanvas) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (this.ambientCanvas.width !== w || this.ambientCanvas.height !== h) {
        this.ambientCanvas.width = w;
        this.ambientCanvas.height = h;
      }
    }

    _initAmbient() {
      this.ambientMotes = [];
      for (let i = 0; i < 36; i++) {
        this.ambientMotes.push({
          x: Math.random() * window.innerWidth,
          y: Math.random() * window.innerHeight,
          r: 1.2 + Math.random() * 2.8,
          vx: (Math.random() - 0.5) * 0.25,
          vy: -0.18 - Math.random() * 0.3,
          alpha: 0.2 + Math.random() * 0.45,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    _pointToPx(r, c) {
      const w = this.boardCanvas.width;
      const h = this.boardCanvas.height;
      return {
        x: ((c + 0.5) / SIZE) * w,
        y: ((r + 0.5) / SIZE) * h,
        cell: w / SIZE
      };
    }

    _palette(color, style) {
      if (style === "jade") {
        return color === BLACK ? ["#47f0c2", "#169c79", "#c8fff0"] : ["#ffe89c", "#e4a234", "#fff9e6"];
      }
      if (style === "celestial") {
        return color === BLACK ? ["#6ef0ff", "#386dff", "#dffcff"] : ["#ff9ec8", "#ff5aa2", "#fff0f6"];
      }
      if (style === "ink") {
        return color === BLACK ? ["#d7b261", "#2b2826", "#f4df9e"] : ["#f5efe2", "#9e9688", "#ffffff"];
      }
      return color === BLACK ? ["#e9be6b", "#5c5750", "#fff0cc"] : ["#fff7e6", "#d8c7a6", "#ffffff"];
    }

    _spawnAmbientBurst(count, palette) {
      if (!this.enabled || !this.ambientCanvas) return;
      const w = this.ambientCanvas.width;
      const h = this.ambientCanvas.height;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const speed = 1.6 + Math.random() * 5.2;
        this.ambientSparks.push({
          x: w * 0.5 + (Math.random() - 0.5) * w * 0.22,
          y: h * 0.46 + (Math.random() - 0.5) * h * 0.16,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 0.8,
          r: 1.8 + Math.random() * 3.2,
          color: palette[i % palette.length],
          life: 1,
          decay: 0.018 + Math.random() * 0.014
        });
      }
    }

    _makeArcPoints(x1, y1, x2, y2, segments, jitter) {
      const pts = [{ x: x1, y: y1 }];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (let i = 1; i < segments; i++) {
        const t = i / segments;
        const off = (Math.random() - 0.5) * 2 * jitter * Math.sin(t * Math.PI);
        pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
      }
      pts.push({ x: x2, y: y2 });
      return pts;
    }

    spawnPlacement(r, c, color, style, connectedNeighbors) {
      if (!this.enabled || !this.bCtx) return;
      const p = this._pointToPx(r, c);
      const colors = this._palette(color, style);
      const w = this.boardCanvas.width;
      const h = this.boardCanvas.height;

      // 1. Impact Flash + 4-point cross-star flare + vertical light beam
      this.flashes.push({
        x: p.x,
        y: p.y,
        r: p.cell * 0.45,
        maxR: p.cell * 2.15,
        color: colors[0],
        core: "#ffffff",
        beamHeight: p.cell * 3.8,
        life: 1,
        decay: 0.042
      });

      // 2. Triple Concentric Shockwave Ripples
      this.ripples.push({
        x: p.x, y: p.y, r: p.cell * 0.16, maxR: p.cell * 1.1,
        color: "#ffffff", alpha: 0.95, lineWidth: Math.max(3, p.cell * 0.08),
        dashed: false, decay: 0.042
      });
      this.ripples.push({
        x: p.x, y: p.y, r: p.cell * 0.24, maxR: p.cell * 1.85,
        color: colors[0], alpha: 0.9, lineWidth: Math.max(2.5, p.cell * 0.06),
        dashed: false, decay: 0.028
      });
      this.ripples.push({
        x: p.x, y: p.y, r: p.cell * 0.36, maxR: p.cell * 2.55,
        color: colors[2] || colors[0], alpha: 0.72, lineWidth: Math.max(2, p.cell * 0.045),
        dashed: true, decay: 0.02
      });

      // 3. Rotating Geometric Seal tailored to stone style
      this.seals.push({
        x: p.x,
        y: p.y,
        r: p.cell * 0.55,
        maxR: p.cell * 1.48,
        color: colors[0],
        accent: colors[2] || "#ffffff",
        style: style || "classic",
        rot: Math.random() * Math.PI * 2,
        vrot: color === BLACK ? 0.055 : -0.055,
        life: 1,
        decay: 0.022
      });

      // 4. 4-Way Grid Line Qi Pulses racing to board edges
      const dirs = [
        { vx: 1, vy: 0, limit: w },
        { vx: -1, vy: 0, limit: 0 },
        { vx: 0, vy: 1, limit: h },
        { vx: 0, vy: -1, limit: 0 }
      ];
      dirs.forEach((d) => {
        this.gridPulses.push({
          x: p.x,
          y: p.y,
          vx: d.vx * p.cell * 0.36,
          vy: d.vy * p.cell * 0.36,
          tail: p.cell * 1.25,
          color: colors[0],
          width: Math.max(2.5, p.cell * 0.065),
          life: 1,
          decay: 0.032
        });
      });

      // 5. 36 Rich Multi-Shape Particles
      const shapes = style === "jade" ? ["diamond", "star", "spark"]
        : style === "celestial" ? ["star", "spark", "diamond"]
        : style === "ink" ? ["ink", "spark", "star"]
        : ["spark", "star", "diamond"];
      const count = 36;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.42;
        const speed = p.cell * (0.06 + Math.random() * 0.14);
        const shape = shapes[i % shapes.length];
        this.particles.push({
          x: p.x,
          y: p.y,
          px: p.x,
          py: p.y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - p.cell * 0.012,
          r: Math.max(2.4, p.cell * (0.045 + Math.random() * 0.055)),
          rot: ang,
          vrot: (Math.random() - 0.5) * 0.25,
          shape,
          color: i % 5 === 0 ? "#ffffff" : colors[i % colors.length],
          life: 1,
          decay: 0.02 + Math.random() * 0.016,
          gravity: shape === "ink" ? p.cell * 0.001 : p.cell * 0.0022
        });
      }

      // 6. Connected friendly stone energy arcs
      if (connectedNeighbors && connectedNeighbors.length > 0) {
        connectedNeighbors.forEach(([nr, nc]) => {
          const np = this._pointToPx(nr, nc);
          this.arcs.push({
            pts: this._makeArcPoints(p.x, p.y, np.x, np.y, 6, p.cell * 0.14),
            color: colors[0],
            width: Math.max(2.5, p.cell * 0.055),
            life: 1,
            decay: 0.045
          });
        });
      }

      this._spawnAmbientBurst(14, colors);
    }

    spawnCapture(stones, capturedColor, style, captorPos) {
      if (!this.enabled || !this.bCtx || !stones || stones.length === 0) return;
      const colors = this._palette(capturedColor, style);
      const captorColor = opponent(capturedColor);
      const targetX = captorColor === BLACK ? -this.boardCanvas.width * 0.08 : this.boardCanvas.width * 1.08;
      const targetY = this.boardCanvas.height * 0.48;
      const cp = captorPos ? this._pointToPx(captorPos[0], captorPos[1]) : null;

      stones.forEach(([r, c]) => {
        const p = this._pointToPx(r, c);

        // Jagged lightning / qi strike arc from capturing stone
        if (cp) {
          this.arcs.push({
            pts: this._makeArcPoints(cp.x, cp.y, p.x, p.y, 9, p.cell * 0.24),
            color: "#ffbe55",
            width: Math.max(3.5, p.cell * 0.085),
            life: 1,
            decay: 0.028
          });
        }

        // Intense flash core + fiery shockwaves + shatter seal
        this.flashes.push({
          x: p.x,
          y: p.y,
          r: p.cell * 0.5,
          maxR: p.cell * 2.6,
          color: "#ff6b35",
          core: "#fff5d2",
          beamHeight: p.cell * 4.4,
          life: 1,
          decay: 0.032
        });

        this.ripples.push({
          x: p.x, y: p.y, r: p.cell * 0.14, maxR: p.cell * 1.9,
          color: "#ffae42", alpha: 0.98, lineWidth: Math.max(3.5, p.cell * 0.1),
          dashed: false, decay: 0.028
        });
        this.ripples.push({
          x: p.x, y: p.y, r: p.cell * 0.22, maxR: p.cell * 2.8,
          color: "#ff4f33", alpha: 0.85, lineWidth: Math.max(2.5, p.cell * 0.07),
          dashed: true, decay: 0.02
        });

        this.seals.push({
          x: p.x, y: p.y, r: p.cell * 0.42, maxR: p.cell * 1.95,
          color: "#ff9b45", accent: "#fff4d2", style: "capture",
          rot: Math.random() * Math.PI * 2, vrot: 0.11,
          life: 1, decay: 0.02
        });

        // 36 explosive sparks/stars/shards per captured stone
        const shapes = ["spark", "star", "diamond"];
        for (let i = 0; i < 36; i++) {
          const ang = Math.random() * Math.PI * 2;
          const speed = p.cell * (0.07 + Math.random() * 0.2);
          this.particles.push({
            x: p.x,
            y: p.y,
            px: p.x,
            py: p.y,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed - p.cell * 0.04,
            r: Math.max(2.6, p.cell * (0.05 + Math.random() * 0.065)),
            rot: ang,
            vrot: (Math.random() - 0.5) * 0.32,
            shape: shapes[i % shapes.length],
            color: i % 3 === 0 ? "#ff9e42" : (i % 4 === 0 ? "#fff4cc" : colors[i % colors.length]),
            life: 1,
            decay: 0.017 + Math.random() * 0.014,
            gravity: p.cell * 0.0028
          });
        }

        // Soul Orb flying toward the captor's Go bowl side
        this.soulOrbs.push({
          t: 0,
          speed: 0.018 + Math.random() * 0.006,
          sx: p.x,
          sy: p.y,
          cx: (p.x + targetX) * 0.5,
          cy: Math.min(p.y, targetY) - p.cell * (1.5 + Math.random() * 1.4),
          tx: targetX,
          ty: targetY + (Math.random() - 0.5) * p.cell * 1.6,
          r: Math.max(5, p.cell * 0.14),
          color: colors[0],
          trail: []
        });
      });

      const first = this._pointToPx(stones[0][0], stones[0][1]);
      const callout = stones.length >= 3
        ? "連環殲滅 +" + stones.length + "！"
        : (stones.length === 2 ? "雙殺提子 +2" : "提子 +1");
      this.floatTexts.push({
        x: first.x,
        y: first.y - first.cell * 0.3,
        text: callout,
        size: Math.max(22, first.cell * 0.56),
        color: "#ffd97d",
        life: 1,
        vy: -first.cell * 0.048,
        age: 0
      });

      this._spawnAmbientBurst(28, ["#ffb347", "#ff6238", "#fff0c2", colors[0]]);
    }

    spawnAtari(atariGroups) {
      if (!this.enabled || !this.bCtx || !atariGroups || atariGroups.length === 0) return;
      atariGroups.forEach((g) => {
        g.stones.forEach(([r, c]) => {
          const p = this._pointToPx(r, c);
          this.ripples.push({
            x: p.x, y: p.y, r: p.cell * 0.32, maxR: p.cell * 1.55,
            color: "#ff4d3d", alpha: 0.96, lineWidth: Math.max(3, p.cell * 0.085),
            dashed: false, decay: 0.032
          });
          this.ripples.push({
            x: p.x, y: p.y, r: p.cell * 0.42, maxR: p.cell * 2.1,
            color: "#ff9d42", alpha: 0.8, lineWidth: Math.max(2, p.cell * 0.05),
            dashed: true, decay: 0.025
          });
          for (let i = 0; i < 12; i++) {
            const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.2;
            const speed = p.cell * (0.05 + Math.random() * 0.09);
            this.particles.push({
              x: p.x, y: p.y, px: p.x, py: p.y,
              vx: Math.cos(ang) * speed,
              vy: Math.sin(ang) * speed,
              r: Math.max(2.2, p.cell * 0.048),
              rot: ang, vrot: 0.2, shape: i % 2 === 0 ? "spark" : "star",
              color: i % 2 === 0 ? "#ff5240" : "#ffca66",
              life: 1, decay: 0.03, gravity: 0
            });
          }
        });
      });
    }

    spawnForbidden(r, c) {
      if (!this.enabled || !this.bCtx) return;
      const p = this._pointToPx(r, c);
      this.ripples.push({
        x: p.x, y: p.y, r: p.cell * 0.18, maxR: p.cell * 1.25,
        color: "#ff3f33", alpha: 0.95, lineWidth: Math.max(3.5, p.cell * 0.09),
        dashed: false, decay: 0.05
      });
      this.floatTexts.push({
        x: p.x, y: p.y - p.cell * 0.1,
        text: "✕", size: Math.max(28, p.cell * 0.72),
        color: "#ff5a4a", life: 0.9, vy: -p.cell * 0.03, age: 0
      });
      for (let i = 0; i < 14; i++) {
        const ang = (Math.PI * 2 * i) / 14;
        const speed = p.cell * (0.05 + Math.random() * 0.08);
        this.particles.push({
          x: p.x, y: p.y, px: p.x, py: p.y,
          vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
          r: Math.max(2, p.cell * 0.045), rot: ang, vrot: 0.25,
          shape: "diamond", color: "#ff5442",
          life: 1, decay: 0.04, gravity: 0
        });
      }
    }

    spawnCelebration() {
      if (!this.ambientCanvas) return;
      const w = this.ambientCanvas.width;
      const h = this.ambientCanvas.height;
      const palette = ["#f5c96e", "#ff9e7a", "#6ef0c2", "#ffffff", "#ffd6a5"];
      for (let i = 0; i < 85; i++) {
        this.confetti.push({
          x: w * 0.5 + (Math.random() - 0.5) * w * 0.35,
          y: h * 0.38,
          vx: (Math.random() - 0.5) * 9,
          vy: -4 - Math.random() * 7,
          r: 3 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.22,
          color: palette[i % palette.length],
          life: 1
        });
      }
    }

    _tick() {
      this._renderBoardFX();
      this._renderAmbientFX();
      this.rafId = window.requestAnimationFrame(this._tick);
    }

    _drawFourPointStar(ctx, r) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : r * 0.32;
        const a = (Math.PI / 4) * i;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }

    _renderBoardFX() {
      if (!this.bCtx) return;
      const ctx = this.bCtx;
      const w = this.boardCanvas.width;
      const h = this.boardCanvas.height;
      ctx.clearRect(0, 0, w, h);

      // Grid line energy pulses
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = this.gridPulses.length - 1; i >= 0; i--) {
        const gp = this.gridPulses[i];
        gp.x += gp.vx;
        gp.y += gp.vy;
        gp.life -= gp.decay;
        if (gp.life <= 0 || gp.x < -gp.tail || gp.x > w + gp.tail || gp.y < -gp.tail || gp.y > h + gp.tail) {
          this.gridPulses.splice(i, 1);
          continue;
        }
        const mag = Math.hypot(gp.vx, gp.vy) || 1;
        const tx = gp.x - (gp.vx / mag) * gp.tail;
        const ty = gp.y - (gp.vy / mag) * gp.tail;
        const grad = ctx.createLinearGradient(gp.x, gp.y, tx, ty);
        grad.addColorStop(0, "rgba(255,255,255," + gp.life + ")");
        grad.addColorStop(0.35, gp.color);
        grad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = gp.life;
        ctx.strokeStyle = grad;
        ctx.lineWidth = gp.width;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(gp.x, gp.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      ctx.restore();

      // Impact flashes & vertical light pillars
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = this.flashes.length - 1; i >= 0; i--) {
        const fl = this.flashes[i];
        fl.r += (fl.maxR - fl.r) * 0.22;
        fl.life -= fl.decay;
        if (fl.life <= 0) {
          this.flashes.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = fl.life;
        const grad = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.r);
        grad.addColorStop(0, fl.core);
        grad.addColorStop(0.28, fl.color);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();

        // Cross-star lens flare
        ctx.save();
        ctx.translate(fl.x, fl.y);
        ctx.fillStyle = fl.core;
        ctx.globalAlpha = fl.life * 0.85;
        this._drawFourPointStar(ctx, fl.r * 0.72);
        ctx.restore();

        // Vertical light beam shooting upward
        if (fl.beamHeight) {
          const bw = Math.max(8, fl.r * 0.26 * fl.life);
          const bGrad = ctx.createLinearGradient(fl.x, fl.y, fl.x, fl.y - fl.beamHeight);
          bGrad.addColorStop(0, fl.color);
          bGrad.addColorStop(1, "rgba(255,255,255,0)");
          ctx.globalAlpha = fl.life * 0.55;
          ctx.fillStyle = bGrad;
          ctx.fillRect(fl.x - bw * 0.5, fl.y - fl.beamHeight, bw, fl.beamHeight);
        }
      }
      ctx.restore();

      // Rotating geometric seals
      for (let i = this.seals.length - 1; i >= 0; i--) {
        const s = this.seals[i];
        s.r += (s.maxR - s.r) * 0.14;
        s.rot += s.vrot;
        s.life -= s.decay;
        if (s.life <= 0) {
          this.seals.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.globalAlpha = s.life * 0.88;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = Math.max(2, s.r * 0.045);

        if (s.style === "ink") {
          // Brushed Enso ring
          ctx.beginPath();
          ctx.arc(0, 0, s.r, 0.2, Math.PI * 1.9);
          ctx.stroke();
        } else if (s.style === "jade" || s.style === "capture") {
          // Rotating double star/diamond seal
          const sides = s.style === "capture" ? 8 : 6;
          ctx.beginPath();
          for (let k = 0; k < sides; k++) {
            const rad = k % 2 === 0 ? s.r : s.r * 0.58;
            const a = (Math.PI * 2 * k) / sides;
            if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.stroke();
        } else if (s.style === "celestial") {
          // Cyber reticle ticks
          ctx.beginPath();
          ctx.arc(0, 0, s.r, 0, Math.PI * 2);
          ctx.stroke();
          for (let k = 0; k < 4; k++) {
            const a = (Math.PI / 2) * k;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * s.r * 0.65, Math.sin(a) * s.r * 0.65);
            ctx.lineTo(Math.cos(a) * s.r * 1.22, Math.sin(a) * s.r * 1.22);
            ctx.stroke();
          }
        } else {
          // Classic Bagua octagon
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const a = (Math.PI / 4) * k;
            if (k === 0) ctx.moveTo(Math.cos(a) * s.r, Math.sin(a) * s.r);
            else ctx.lineTo(Math.cos(a) * s.r, Math.sin(a) * s.r);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.strokeStyle = s.accent;
          ctx.globalAlpha = s.life * 0.55;
          ctx.beginPath();
          ctx.arc(0, 0, s.r * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Expanding Ripples
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += (rp.maxR - rp.r) * 0.14;
        rp.alpha -= rp.decay || 0.032;
        if (rp.alpha <= 0.02) {
          this.ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = rp.alpha;
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = rp.lineWidth;
        if (rp.dashed) ctx.setLineDash([Math.max(6, rp.r * 0.14), Math.max(5, rp.r * 0.1)]);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Jagged lightning / qi arcs
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = this.arcs.length - 1; i >= 0; i--) {
        const ar = this.arcs[i];
        ar.life -= ar.decay;
        if (ar.life <= 0) {
          this.arcs.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = ar.life;
        ctx.strokeStyle = ar.color;
        ctx.lineWidth = ar.width * ar.life + 1;
        ctx.lineJoin = "round";
        ctx.beginPath();
        ar.pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(1.2, ar.width * 0.38 * ar.life);
        ctx.stroke();
      }
      ctx.restore();

      // Multi-shape Particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.px = pt.x;
        pt.py = pt.y;
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += pt.gravity || 0;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        pt.rot += pt.vrot || 0;
        pt.life -= pt.decay;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = pt.life;
        if (pt.shape === "spark") {
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = Math.max(1.5, pt.r * pt.life);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(pt.px, pt.py);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
        } else if (pt.shape === "star") {
          ctx.globalCompositeOperation = "lighter";
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = pt.color;
          this._drawFourPointStar(ctx, pt.r * (0.65 + 0.7 * pt.life));
        } else if (pt.shape === "diamond") {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = pt.color;
          const sz = pt.r * (0.6 + 0.6 * pt.life);
          ctx.beginPath();
          ctx.moveTo(0, -sz);
          ctx.lineTo(sz * 0.58, 0);
          ctx.lineTo(0, sz);
          ctx.lineTo(-sz * 0.58, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * (0.4 + 0.6 * pt.life), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Soul orbs flying from captured stones toward Go bowl
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = this.soulOrbs.length - 1; i >= 0; i--) {
        const orb = this.soulOrbs[i];
        orb.t += orb.speed;
        if (orb.t >= 1) {
          this.soulOrbs.splice(i, 1);
          continue;
        }
        const u = 1 - orb.t;
        const ox = u * u * orb.sx + 2 * u * orb.t * orb.cx + orb.t * orb.t * orb.tx;
        const oy = u * u * orb.sy + 2 * u * orb.t * orb.cy + orb.t * orb.t * orb.ty;
        orb.trail.push({ x: ox, y: oy });
        if (orb.trail.length > 14) orb.trail.shift();

        // Draw glowing comet tail
        for (let k = 0; k < orb.trail.length; k++) {
          const tp = orb.trail[k];
          const frac = (k + 1) / orb.trail.length;
          ctx.globalAlpha = frac * 0.72 * (1 - orb.t * 0.25);
          ctx.fillStyle = orb.color;
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, orb.r * frac, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bright orb core
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ox, oy, orb.r * 0.68, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Floating callout texts with spring scale-pop
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.age = (ft.age || 0) + 1;
        ft.y += ft.vy;
        ft.life -= 0.018;
        if (ft.life <= 0) {
          this.floatTexts.splice(i, 1);
          continue;
        }
        const pop = ft.age < 8 ? 0.55 + (ft.age / 8) * 0.78 : (ft.age < 14 ? 1.33 - ((ft.age - 8) / 6) * 0.33 : 1);
        ctx.save();
        ctx.translate(ft.x, ft.y);
        ctx.scale(pop, pop);
        ctx.globalAlpha = Math.min(1, ft.life * 1.5);
        ctx.font = "900 " + ft.size + "px 'Noto Serif TC', serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(18, 10, 4, 0.94)";
        ctx.lineWidth = 6;
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = ft.color || "#ffe09a";
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }
    }

    _renderAmbientFX() {
      if (!this.aCtx) return;
      const ctx = this.aCtx;
      const w = this.ambientCanvas.width;
      const h = this.ambientCanvas.height;
      ctx.clearRect(0, 0, w, h);

      const moteColor =
        this.theme === "bamboo" ? "118, 240, 200" :
        this.theme === "scroll" ? "232, 160, 130" :
        "245, 202, 122";

      for (let i = 0; i < this.ambientMotes.length; i++) {
        const m = this.ambientMotes[i];
        m.phase += 0.015;
        m.x += m.vx + Math.sin(m.phase) * 0.16;
        m.y += m.vy;
        if (m.y < -10) {
          m.y = h + 10;
          m.x = Math.random() * w;
        }
        if (m.x < -10) m.x = w + 10;
        if (m.x > w + 10) m.x = -10;

        ctx.save();
        const alpha = m.alpha * (0.65 + 0.35 * Math.sin(m.phase));
        const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3);
        g.addColorStop(0, "rgba(" + moteColor + "," + alpha + ")");
        g.addColorStop(1, "rgba(" + moteColor + ",0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Ambient sparkle bursts on placement & captures
      for (let i = this.ambientSparks.length - 1; i >= 0; i--) {
        const sp = this.ambientSparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.95;
        sp.vy *= 0.95;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          this.ambientSparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = sp.color;
        ctx.translate(sp.x, sp.y);
        this._drawFourPointStar(ctx, sp.r * (0.6 + sp.life));
        ctx.restore();
      }

      // Celebration confetti
      for (let i = this.confetti.length - 1; i >= 0; i--) {
        const cf = this.confetti[i];
        cf.x += cf.vx;
        cf.y += cf.vy;
        cf.vy += 0.14;
        cf.vx *= 0.99;
        cf.rot += cf.vrot;
        cf.life -= 0.008;
        if (cf.life <= 0 || cf.y > h + 20) {
          this.confetti.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = cf.life;
        ctx.translate(cf.x, cf.y);
        ctx.rotate(cf.rot);
        ctx.fillStyle = cf.color;
        ctx.fillRect(-cf.r, -cf.r * 0.55, cf.r * 2, cf.r * 1.1);
        ctx.restore();
      }
    }
  }

  /* ----------------------------------------------------------
     6. GameController — DOM Wiring, 3D Camera, & Animation
     ---------------------------------------------------------- */
  class GameController {
    constructor() {
      this.mode = "ai-white"; // "pvp" | "ai-white" | "ai-black"
      this.stoneStyle = "classic";
      this.boardTheme = "kaya";
      this.showNumbers = false;
      this.showAssist = true;
      this.camTilt = 36;
      this.camYaw = 0;
      this.parallaxEnabled = true;
      this.aiTimeoutId = null;
      this.dropTimeoutList = [];
      this.lastDroppedKey = "";
      this.resultViewRule = "chinese";
      this.isDragging = false;
      this.dragStart = null;

      this.game = new GoGame({ handicap: 0, scoringRule: "chinese", komi: 6.5 });
      this.audio = new AudioEngine();
      this._cacheElements();
      this.fx = new FXEngine(this.el.fxCanvas, this.el.ambientCanvas);

      this._buildBoardDOM();
      this._bindEvents();
      this._applyCamera();
      this._setStatus("空盤開局，點擊線的交叉點即可落子");
      this.render();
      this._maybeScheduleAI();
    }

    _cacheElements() {
      const $ = (id) => document.getElementById(id);
      this.el = {
        ambientCanvas: $("ambient-canvas"),
        fxCanvas: $("fx-canvas"),
        btnRules: $("btn-rules"),
        btnRulesClose: $("btn-rules-close"),
        btnBgmQuick: $("btn-bgm-quick"),
        bgmQuickLabel: $("bgm-quick-label"),
        btnNewGame: $("btn-new-game"),
        btnApplySetup: $("btn-apply-setup"),
        selectMode: $("select-mode"),
        selectHandicap: $("select-handicap"),
        selectScoring: $("select-scoring"),
        selectKomi: $("select-komi"),

        cardBlack: $("card-black"),
        cardWhite: $("card-white"),
        blackRoleLabel: $("black-role-label"),
        whiteRoleLabel: $("white-role-label"),
        blackStatus: $("black-status"),
        whiteStatus: $("white-status"),
        blackCaptures: $("black-captures"),
        whiteCaptures: $("white-captures"),
        blackStonesCount: $("black-stones-count"),
        whiteStonesCount: $("white-stones-count"),
        blackPrisonerTray: $("black-prisoner-tray"),
        whitePrisonerTray: $("white-prisoner-tray"),
        bowlBlackCount: $("bowl-black-count"),
        bowlWhiteCount: $("bowl-white-count"),
        bowlBlack: document.querySelector(".go-bowl.bowl-black"),
        bowlWhite: document.querySelector(".go-bowl.bowl-white"),

        turnDot: $("turn-stone-dot"),
        turnText: $("turn-text"),
        moveCount: $("move-count"),
        statusMessage: $("status-message"),
        scoringBanner: $("scoring-banner"),
        liveScorePreview: $("live-score-preview"),
        btnAutoDead: $("btn-auto-dead"),
        btnResumePlay: $("btn-resume-play"),
        btnConfirmScore: $("btn-confirm-score"),

        sceneViewport: $("scene-viewport"),
        sceneCamera: $("scene-camera"),
        goban3d: $("goban-3d"),
        boardInner: $("board-inner"),
        boardGridSvg: $("board-grid-svg"),
        territoryLayer: $("territory-layer"),
        intersectionsLayer: $("intersections-layer"),
        comboBanner: $("combo-banner"),

        btnPass: $("btn-pass"),
        btnUndo: $("btn-undo"),
        btnResign: $("btn-resign"),
        btnToggleNumbers: $("btn-toggle-numbers"),
        btnToggleAssist: $("btn-toggle-assist"),

        sliderTilt: $("slider-tilt"),
        sliderYaw: $("slider-yaw"),
        labelTilt: $("label-tilt"),
        labelYaw: $("label-yaw"),
        btnParallaxToggle: $("btn-parallax-toggle"),
        btnCamReset: $("btn-cam-reset"),

        chkFx: $("chk-fx"),
        chkBgm: $("chk-bgm"),
        volBgm: $("vol-bgm"),
        chkSfx: $("chk-sfx"),
        volSfx: $("vol-sfx"),

        statAtari: $("stat-atari"),
        statBlackEyes: $("stat-black-eyes"),
        statWhiteEyes: $("stat-white-eyes"),
        statAlive: $("stat-alive"),
        hoverInspector: $("hover-inspector"),
        moveHistory: $("move-history"),

        modalResult: $("modal-result"),
        resultTitle: $("result-title"),
        resultSubtitle: $("result-subtitle"),
        tabScoreChinese: $("tab-score-chinese"),
        tabScoreJapanese: $("tab-score-japanese"),
        scoreTableBody: $("score-table-body"),
        resultNote: $("result-note"),
        btnResultReview: $("btn-result-review"),
        btnResultNew: $("btn-result-new"),
        modalRules: $("modal-rules")
      };
    }

    _buildBoardDOM() {
      // Coordinates
      const topCoords = document.querySelector(".board-coords-top");
      const botCoords = document.querySelector(".board-coords-bottom");
      const leftCoords = document.querySelector(".board-coords-left");
      const rightCoords = document.querySelector(".board-coords-right");

      COL_LABELS.forEach((lbl) => {
        const t = document.createElement("span");
        t.textContent = lbl;
        topCoords.appendChild(t);
        const b = document.createElement("span");
        b.textContent = lbl;
        botCoords.appendChild(b);
      });

      for (let r = 0; r < SIZE; r++) {
        const num = String(SIZE - r);
        const l = document.createElement("span");
        l.textContent = num;
        leftCoords.appendChild(l);
        const ri = document.createElement("span");
        ri.textContent = num;
        rightCoords.appendChild(ri);
      }

      // Crisp SVG 9×9 Grid (aligned at 50 + i*100 inside viewBox 900x900)
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = this.el.boardGridSvg;
      svg.innerHTML = "";

      for (let i = 0; i < SIZE; i++) {
        const pos = 50 + i * 100;
        const isBorder = i === 0 || i === SIZE - 1;
        const strokeW = isBorder ? 5.2 : 2.8;

        const vLine = document.createElementNS(svgNS, "line");
        vLine.setAttribute("x1", pos);
        vLine.setAttribute("y1", 50);
        vLine.setAttribute("x2", pos);
        vLine.setAttribute("y2", 850);
        vLine.setAttribute("stroke", "rgba(38,22,10,0.88)");
        vLine.setAttribute("stroke-width", strokeW);
        svg.appendChild(vLine);

        const hLine = document.createElementNS(svgNS, "line");
        hLine.setAttribute("x1", 50);
        hLine.setAttribute("y1", pos);
        hLine.setAttribute("x2", 850);
        hLine.setAttribute("y2", pos);
        hLine.setAttribute("stroke", "rgba(38,22,10,0.88)");
        hLine.setAttribute("stroke-width", strokeW);
        svg.appendChild(hLine);
      }

      STAR_POINTS.forEach(([r, c]) => {
        const dot = document.createElementNS(svgNS, "circle");
        dot.setAttribute("cx", 50 + c * 100);
        dot.setAttribute("cy", 50 + r * 100);
        dot.setAttribute("r", r === 4 && c === 4 ? 10.5 : 8.5);
        dot.setAttribute("fill", "rgba(34,18,8,0.92)");
        svg.appendChild(dot);
      });

      // Territory cells & Intersection buttons
      this.el.territoryLayer.innerHTML = "";
      this.el.intersectionsLayer.innerHTML = "";
      this.cells = [];
      this.territoryDots = [];

      for (let r = 0; r < SIZE; r++) {
        const cellRow = [];
        const terrRow = [];
        for (let c = 0; c < SIZE; c++) {
          const tCell = document.createElement("div");
          tCell.className = "territory-cell";
          const tDot = document.createElement("div");
          tDot.className = "territory-dot";
          tCell.appendChild(tDot);
          this.el.territoryLayer.appendChild(tCell);
          terrRow.push(tDot);

          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "intersection";
          btn.dataset.r = String(r);
          btn.dataset.c = String(c);
          btn.setAttribute("role", "gridcell");
          btn.setAttribute("aria-label", coordLabel(r, c));
          this.el.intersectionsLayer.appendChild(btn);
          cellRow.push(btn);
        }
        this.cells.push(cellRow);
        this.territoryDots.push(terrRow);
      }
    }

    _bindEvents() {
      // Unlock audio on first gesture anywhere
      const unlockAudio = () => {
        this.audio.ensureContext();
        document.removeEventListener("pointerdown", unlockAudio);
        document.removeEventListener("keydown", unlockAudio);
      };
      document.addEventListener("pointerdown", unlockAudio);
      document.addEventListener("keydown", unlockAudio);

      // Intersection click & hover (delegation)
      this.el.intersectionsLayer.addEventListener("click", (e) => {
        const btn = e.target.closest(".intersection");
        if (!btn) return;
        const r = Number(btn.dataset.r);
        const c = Number(btn.dataset.c);
        this._handleIntersectionClick(r, c);
      });

      this.el.intersectionsLayer.addEventListener("pointerover", (e) => {
        const btn = e.target.closest(".intersection");
        if (!btn) return;
        this._updateHoverInspector(Number(btn.dataset.r), Number(btn.dataset.c));
      });

      this.el.intersectionsLayer.addEventListener("pointerleave", () => {
        this.el.hoverInspector.textContent = "移動滑鼠至棋盤交叉點，可即時查看氣數、眼位與禁著判定。";
      });

      // Setup smart handicap -> komi default
      this.el.selectHandicap.addEventListener("change", () => {
        const h = Number(this.el.selectHandicap.value) || 0;
        this.el.selectKomi.value = h >= 2 ? "0.5" : "6.5";
      });

      this.el.btnNewGame.addEventListener("click", () => this.startNewGame());
      this.el.btnApplySetup.addEventListener("click", () => this.startNewGame());

      // Actions
      this.el.btnPass.addEventListener("click", () => this._handlePass());
      this.el.btnUndo.addEventListener("click", () => this._handleUndo());
      this.el.btnResign.addEventListener("click", () => this._handleResign());

      this.el.btnToggleNumbers.addEventListener("click", () => {
        this.showNumbers = !this.showNumbers;
        this.el.btnToggleNumbers.setAttribute("aria-pressed", String(this.showNumbers));
        this.render();
      });

      this.el.btnToggleAssist.addEventListener("click", () => {
        this.showAssist = !this.showAssist;
        this.el.btnToggleAssist.setAttribute("aria-pressed", String(this.showAssist));
        this.render();
      });

      // Scoring Banner Actions
      this.el.btnAutoDead.addEventListener("click", () => {
        const count = this.game.autoMarkDead();
        this._setStatus(count > 0 ? "已自動標記 " + count + " 顆疑似死子，請再次點擊確認或調整" : "未偵測到明顯死子，可手動點擊棋塊標記");
        this.render();
      });

      this.el.btnResumePlay.addEventListener("click", () => {
        this.game.resumeFromScoring();
        this._setStatus("已返回對局，可繼續落子");
        this.render();
      });

      this.el.btnConfirmScore.addEventListener("click", () => {
        const score = this.game.finalizeScore();
        this.audio.playVictory();
        this.fx.spawnCelebration();
        this._showCombo(score.winner === BLACK ? "黑勝" : (score.winner === WHITE ? "白勝" : "和棋"));
        this.resultViewRule = this.game.scoringRule;
        this.render();
        this._openResultModal();
      });

      // Result Modal Tabs & Actions
      this.el.tabScoreChinese.addEventListener("click", () => {
        this.resultViewRule = "chinese";
        this._renderResultModal();
      });
      this.el.tabScoreJapanese.addEventListener("click", () => {
        this.resultViewRule = "japanese";
        this._renderResultModal();
      });
      this.el.btnResultReview.addEventListener("click", () => {
        this.el.modalResult.classList.add("hidden");
      });
      this.el.btnResultNew.addEventListener("click", () => {
        this.el.modalResult.classList.add("hidden");
        this.startNewGame();
      });

      // Rules Modal
      this.el.btnRules.addEventListener("click", () => {
        this.el.modalRules.classList.remove("hidden");
      });
      this.el.btnRulesClose.addEventListener("click", () => {
        this.el.modalRules.classList.add("hidden");
      });
      this.el.modalRules.addEventListener("click", (e) => {
        if (e.target === this.el.modalRules) this.el.modalRules.classList.add("hidden");
      });
      this.el.modalResult.addEventListener("click", (e) => {
        if (e.target === this.el.modalResult) this.el.modalResult.classList.add("hidden");
      });

      // Stone Styles
      document.querySelectorAll("[data-stone-style]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.stoneStyle = btn.dataset.stoneStyle;
          document.body.classList.remove("stones-classic", "stones-jade", "stones-ink", "stones-celestial");
          document.body.classList.add("stones-" + this.stoneStyle);
          document.querySelectorAll("[data-stone-style]").forEach((b) => b.classList.toggle("is-active", b === btn));
          this.audio.playStone(this.game.turn, this.stoneStyle);
        });
      });

      // Board Themes
      document.querySelectorAll("[data-board-theme]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.boardTheme = btn.dataset.boardTheme;
          document.body.classList.remove("theme-kaya", "theme-bamboo", "theme-scroll");
          document.body.classList.add("theme-" + this.boardTheme);
          document.querySelectorAll("[data-board-theme]").forEach((b) => b.classList.toggle("is-active", b === btn));
          this.fx.setTheme(this.boardTheme);
        });
      });

      // FX Toggle
      this.el.chkFx.addEventListener("change", () => {
        this.fx.setEnabled(this.el.chkFx.checked);
      });

      // Audio Mixer
      const syncBgmUI = () => {
        this.el.bgmQuickLabel.textContent = this.audio.bgmEnabled ? "音樂：開" : "音樂：關";
        this.el.chkBgm.checked = this.audio.bgmEnabled;
      };
      this.el.chkBgm.addEventListener("change", () => {
        this.audio.ensureContext();
        this.audio.setBgmEnabled(this.el.chkBgm.checked);
        syncBgmUI();
      });
      this.el.btnBgmQuick.addEventListener("click", () => {
        this.audio.ensureContext();
        this.audio.setBgmEnabled(!this.audio.bgmEnabled);
        syncBgmUI();
      });
      this.el.volBgm.addEventListener("input", () => {
        this.audio.setBgmVolume(Number(this.el.volBgm.value) / 100);
      });
      this.el.chkSfx.addEventListener("change", () => {
        this.audio.ensureContext();
        this.audio.setSfxEnabled(this.el.chkSfx.checked);
      });
      this.el.volSfx.addEventListener("input", () => {
        this.audio.setSfxVolume(Number(this.el.volSfx.value) / 100);
      });

      // 3D Camera Controls
      document.querySelectorAll("[data-cam]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const preset = btn.dataset.cam;
          if (preset === "classic") { this.camTilt = 36; this.camYaw = 0; }
          else if (preset === "low") { this.camTilt = 52; this.camYaw = -8; }
          else if (preset === "top") { this.camTilt = 0; this.camYaw = 0; }
          this._applyCamera();
          document.querySelectorAll("[data-cam]").forEach((b) => b.classList.toggle("is-active", b === btn));
        });
      });

      this.el.sliderTilt.addEventListener("input", () => {
        this.camTilt = Number(this.el.sliderTilt.value);
        this._clearCamPresetActive();
        this._applyCamera();
      });

      this.el.sliderYaw.addEventListener("input", () => {
        this.camYaw = Number(this.el.sliderYaw.value);
        this._clearCamPresetActive();
        this._applyCamera();
      });

      this.el.btnCamReset.addEventListener("click", () => {
        this.camTilt = 36;
        this.camYaw = 0;
        this._applyCamera();
        document.querySelectorAll("[data-cam]").forEach((b) => b.classList.toggle("is-active", b.dataset.cam === "classic"));
      });

      this.el.btnParallaxToggle.addEventListener("click", () => {
        this.parallaxEnabled = !this.parallaxEnabled;
        this.el.btnParallaxToggle.classList.toggle("is-active", this.parallaxEnabled);
        this.el.btnParallaxToggle.setAttribute("aria-pressed", String(this.parallaxEnabled));
        if (!this.parallaxEnabled) this._applyCamera();
      });

      // Drag-to-orbit on empty table area + subtle parallax hover
      this.el.sceneViewport.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".intersection")) return;
        this.isDragging = true;
        this.dragStart = { x: e.clientX, y: e.clientY, tilt: this.camTilt, yaw: this.camYaw };
        this.el.sceneViewport.classList.add("is-dragging");
        try { this.el.sceneViewport.setPointerCapture(e.pointerId); } catch (_) {}
      });

      this.el.sceneViewport.addEventListener("pointermove", (e) => {
        if (this.isDragging && this.dragStart) {
          const dx = e.clientX - this.dragStart.x;
          const dy = e.clientY - this.dragStart.y;
          this.camYaw = Math.max(-45, Math.min(45, Math.round(this.dragStart.yaw + dx * 0.22)));
          this.camTilt = Math.max(0, Math.min(58, Math.round(this.dragStart.tilt - dy * 0.2)));
          this._clearCamPresetActive();
          this._applyCamera();
          return;
        }
        if (this.parallaxEnabled && this.camTilt > 0) {
          const rect = this.el.sceneViewport.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
          this.el.sceneViewport.classList.add("is-parallax");
          document.documentElement.style.setProperty("--cam-tilt", (this.camTilt - ny * 2.8).toFixed(2) + "deg");
          document.documentElement.style.setProperty("--cam-yaw", (this.camYaw + nx * 3.8).toFixed(2) + "deg");
        }
      });

      const endDrag = () => {
        if (!this.isDragging) return;
        this.isDragging = false;
        this.dragStart = null;
        this.el.sceneViewport.classList.remove("is-dragging");
      };
      this.el.sceneViewport.addEventListener("pointerup", endDrag);
      this.el.sceneViewport.addEventListener("pointercancel", endDrag);
      this.el.sceneViewport.addEventListener("pointerleave", () => {
        this.el.sceneViewport.classList.remove("is-parallax");
        this._applyCamera();
      });
    }

    _clearCamPresetActive() {
      document.querySelectorAll("[data-cam]").forEach((b) => b.classList.remove("is-active"));
    }

    _applyCamera() {
      document.documentElement.style.setProperty("--cam-tilt", this.camTilt + "deg");
      document.documentElement.style.setProperty("--cam-yaw", this.camYaw + "deg");
      this.el.sliderTilt.value = String(this.camTilt);
      this.el.sliderYaw.value = String(this.camYaw);
      this.el.labelTilt.textContent = this.camTilt + "°";
      this.el.labelYaw.textContent = this.camYaw + "°";
    }

    _isAITurn() {
      if (this.game.phase !== "playing") return false;
      if (this.mode === "ai-white" && this.game.turn === WHITE) return true;
      if (this.mode === "ai-black" && this.game.turn === BLACK) return true;
      return false;
    }

    _cancelAI() {
      if (this.aiTimeoutId !== null) {
        window.clearTimeout(this.aiTimeoutId);
        this.aiTimeoutId = null;
      }
      this.dropTimeoutList.forEach((id) => window.clearTimeout(id));
      this.dropTimeoutList = [];
    }

    startNewGame() {
      this._cancelAI();
      this.el.modalResult.classList.add("hidden");

      this.mode = this.el.selectMode.value;
      const handicap = Number(this.el.selectHandicap.value) || 0;
      const scoringRule = this.el.selectScoring.value;
      const komi = Number(this.el.selectKomi.value);

      this.game.reset({ handicap, scoringRule, komi });
      this.lastDroppedKey = "";

      if (handicap >= 2) {
        this._setStatus("讓 " + handicap + " 子開局：黑方已佔星位，輪到白方先手（貼目 " + komi + " 目）", "good");
        this._showCombo("讓 " + handicap + " 子");
        // Subtle animated sparkle across handicap star points
        this.game.handicapStones.forEach(([r, c], idx) => {
          const tid = window.setTimeout(() => {
            this.fx.spawnPlacement(r, c, BLACK, this.stoneStyle);
            this.audio.playStone(BLACK, this.stoneStyle);
          }, idx * 80);
          this.dropTimeoutList.push(tid);
        });
      } else {
        this._setStatus("空盤開局，點擊線的交叉點即可落子");
      }

      this.render();
      this._maybeScheduleAI();
    }

    _handleIntersectionClick(r, c) {
      if (this.game.phase === "scoring") {
        if (this.game.toggleDeadGroup(r, c)) {
          this.audio.playStone(this.game.board[r][c], this.stoneStyle);
          this.render();
        }
        return;
      }

      if (this.game.phase !== "playing" || this._isAITurn()) return;
      this._executeMove(r, c);
    }

    _executeMove(r, c) {
      const res = this.game.playMove(r, c);
      if (!res.ok) {
        this.audio.playForbidden();
        this.fx.spawnForbidden(r, c);
        this._triggerBoardImpact("reject");
        if (res.reason === "suicide") {
          this._setStatus("禁著點：此處無氣且無法提子（禁止自殺）", "alert");
          this._showCombo("禁著點", "atari");
        } else if (res.reason === "ko") {
          this._setStatus("打劫規則（禁同形）：請先在別處找劫材落子", "alert");
          this._showCombo("打劫禁提", "ko");
        }
        return false;
      }

      const connectedNeighbors = getNeighbors(r, c).filter(
        ([nr, nc]) => this.game.board[nr][nc] === res.color
      );

      this.lastDroppedKey = keyOf(r, c);
      this.audio.playStone(res.color, this.stoneStyle);
      this._triggerBowlPulse(res.color);
      this.fx.spawnPlacement(r, c, res.color, this.stoneStyle, connectedNeighbors);

      if (res.capturedStones.length > 0) {
        this.audio.playCapture(res.capturedStones.length);
        this.fx.spawnCapture(res.capturedStones, opponent(res.color), this.stoneStyle, [r, c]);
        this._triggerBoardImpact("big");
        this._setStatus(
          colorName(res.color) + "落子 " + coordLabel(r, c) + "，提掉對方 " + res.capturedStones.length + " 子！",
          "good"
        );
        if (res.capturedStones.length >= 3) {
          this._showCombo("一舉殲滅！", "capture");
        } else if (res.capturedStones.length === 2) {
          this._showCombo("雙殺提子！", "capture");
        } else if (res.koPoint) {
          this._showCombo("打劫！", "ko");
        } else {
          this._showCombo("妙手提子！", "capture");
        }
      } else if (res.opponentAtariGroups.length > 0) {
        this.audio.playAtari();
        this.fx.spawnAtari(res.opponentAtariGroups);
        this._triggerBoardImpact("big");
        this._setStatus(colorName(res.color) + "落子 " + coordLabel(r, c) + " — 打吃！對方僅剩 1 口氣", "alert");
        this._showCombo("打吃！", "atari");
      } else {
        this._triggerBoardImpact("normal");
        this._setStatus(colorName(res.color) + "落子於 " + coordLabel(r, c));
      }

      this.render();
      this._maybeScheduleAI();
      return true;
    }

    _handlePass() {
      if (this.game.phase !== "playing" || this._isAITurn()) return;
      this._executePass();
    }

    _executePass() {
      const res = this.game.pass();
      if (!res.ok) return;
      this.lastDroppedKey = "";
      this.audio.playPass();

      if (res.enteredScoring) {
        this._setStatus("雙方連續虛著，進入終局「點目與確認死子」階段！", "good");
        this._showCombo("終局點目");
      } else {
        this._setStatus(colorName(res.color) + "選擇虛著（停一手），再連續一次即終局");
        this._showCombo("虛著");
      }

      this.render();
      this._maybeScheduleAI();
    }

    _handleUndo() {
      if (this.game.undoStack.length === 0) return;
      this._cancelAI();

      const wasAI = this.mode !== "pvp";
      if (wasAI && this.game.phase === "playing" && !this._isAITurn() && this.game.undoStack.length >= 2) {
        this.game.undo();
        this.game.undo();
      } else {
        this.game.undo();
      }

      this.lastDroppedKey = "";
      this.el.modalResult.classList.add("hidden");
      this.audio.playUndo();
      this._setStatus("已悔棋，回到上一手狀態");
      this.render();
    }

    _handleResign() {
      if (this.game.phase === "finished") return;
      this._cancelAI();
      const loser = this.game.turn;
      this.game.resign(loser);
      this.audio.playVictory();
      this.fx.spawnCelebration();
      this._setStatus(colorName(loser) + "認輸，" + colorName(this.game.winner) + "獲勝！", "good");
      this._showCombo(colorName(this.game.winner) + "勝");
      this.resultViewRule = this.game.scoringRule;
      this.render();
      this._openResultModal();
    }

    _maybeScheduleAI() {
      this._cancelAI();
      if (!this._isAITurn()) return;

      const thinkMs = 460 + Math.floor(Math.random() * 240);
      this.aiTimeoutId = window.setTimeout(() => {
        this.aiTimeoutId = null;
        if (!this._isAITurn()) return;
        const choice = GoAI.chooseMove(this.game);
        if (choice.type === "pass") {
          this._executePass();
        } else {
          this._executeMove(choice.r, choice.c);
        }
      }, thinkMs);
    }

    _setStatus(msg, tone) {
      this.el.statusMessage.textContent = msg;
      this.el.statusMessage.classList.remove("is-alert", "is-good");
      if (tone === "alert") this.el.statusMessage.classList.add("is-alert");
      if (tone === "good") this.el.statusMessage.classList.add("is-good");
    }

    _triggerClassAnim(el, cls, fallbackMs) {
      if (!el) return;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
      const cleanup = () => {
        el.classList.remove(cls);
        el.removeEventListener("animationend", cleanup);
      };
      el.addEventListener("animationend", cleanup);
      window.setTimeout(cleanup, fallbackMs || 700);
    }

    _triggerBoardImpact(level) {
      const goban = this.el.goban3d;
      const vp = this.el.sceneViewport;
      if (goban) {
        goban.classList.remove("is-impact", "is-big-impact", "is-reject-shake");
      }
      if (vp) {
        vp.classList.remove("is-flash-gold", "is-flash-crimson");
      }
      if (level === "big") {
        this._triggerClassAnim(goban, "is-big-impact", 620);
        this._triggerClassAnim(vp, "is-flash-crimson", 660);
      } else if (level === "reject") {
        this._triggerClassAnim(goban, "is-reject-shake", 420);
        this._triggerClassAnim(vp, "is-flash-crimson", 660);
      } else {
        this._triggerClassAnim(goban, "is-impact", 400);
        this._triggerClassAnim(vp, "is-flash-gold", 480);
      }
    }

    _triggerBowlPulse(color) {
      const bowl = color === BLACK ? this.el.bowlBlack : this.el.bowlWhite;
      this._triggerClassAnim(bowl, "is-launching", 500);
    }

    _showCombo(text, variant) {
      const el = this.el.comboBanner;
      el.textContent = text;
      el.classList.remove("is-showing", "combo-capture", "combo-atari", "combo-ko");
      if (variant) el.classList.add("combo-" + variant);
      // Trigger reflow so animation restarts reliably
      void el.offsetWidth;
      el.classList.add("is-showing");
    }

    _updateHoverInspector(r, c) {
      const info = this.game.getHoverInfo(r, c);
      if (!info) return;

      if (info.occupied) {
        const aliveStr = info.isAlive ? "雙眼活棋 ✓" : (info.inAtari ? "打吃危險！" : "未定型");
        const deadNote = info.isDeadMarked ? "（已標記死子）" : "";
        this.el.hoverInspector.innerHTML =
          "<strong>" + info.coord + " " + colorName(info.color) + "棋塊</strong>" + deadNote +
          "<br>相連子數：" + info.groupSize + " · 氣數：" + info.liberties + " · 真眼：" + info.eyes +
          "<br>狀態：" + aliveStr;
      } else {
        if (!info.legal) {
          const reasonText = info.reason === "ko"
            ? "打劫禁提（需先找劫材）"
            : "禁著點（落子自殺）";
          this.el.hoverInspector.innerHTML =
            "<strong>" + info.coord + " 空點</strong><br><span style='color:#ff8d80;'>✕ " + reasonText + "</span>";
        } else {
          const extra = info.captures > 0
            ? " · 可提子 <strong>" + info.captures + "</strong>"
            : "";
          const eyeStr = info.isEyeFor !== EMPTY ? " · " + colorName(info.isEyeFor) + "真眼" : "";
          this.el.hoverInspector.innerHTML =
            "<strong>" + info.coord + " 可落子</strong>" + eyeStr +
            "<br>落子後氣數：" + info.libertiesAfter + extra;
        }
      }
    }

    _renderPrisonerTray(container, count, capturedColorClass) {
      container.innerHTML = "";
      const shown = Math.min(count, 24);
      for (let i = 0; i < shown; i++) {
        const pip = document.createElement("span");
        pip.className = "prisoner-pip " + capturedColorClass;
        container.appendChild(pip);
      }
      if (count > 24) {
        const more = document.createElement("span");
        more.style.fontSize = "0.7rem";
        more.style.color = "var(--text-muted)";
        more.textContent = "+" + (count - 24);
        container.appendChild(more);
      }
    }

    render() {
      const g = this.game;
      const analysis = analyzeBoard(g.board);
      const isScoring = g.phase === "scoring";
      const isFinished = g.phase === "finished";

      this.el.goban3d.classList.toggle("scoring-mode", isScoring);
      this.el.scoringBanner.classList.toggle("hidden", !isScoring);

      // Score preview & territory dots when scoring or finished
      const scoreData = (isScoring || isFinished) ? g.previewScore() : null;
      if (isScoring && scoreData) {
        const active = g.scoringRule === "japanese" ? scoreData.japanese : scoreData.chinese;
        const unit = g.scoringRule === "japanese" ? "目" : "子";
        this.el.liveScorePreview.textContent =
          (g.scoringRule === "japanese" ? "比目法預估：" : "數子法預估：") +
          "黑 " + active.black + " " + unit + " — 白 " + active.white + " " + unit +
          "（含貼目 " + scoreData.komi + "）";
      }

      // Count living board stones
      let blackOnBoard = 0;
      let whiteOnBoard = 0;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (g.board[r][c] === BLACK) blackOnBoard++;
          else if (g.board[r][c] === WHITE) whiteOnBoard++;
        }
      }

      // Update Board Intersections
      const canHumanPlay = g.phase === "playing" && !this._isAITurn();
      const koKey = g.koPoint ? keyOf(g.koPoint[0], g.koPoint[1]) : "";
      const lastKey = g.lastMove ? keyOf(g.lastMove.r, g.lastMove.c) : "";

      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const btn = this.cells[r][c];
          const val = g.board[r][c];
          const k = keyOf(r, c);
          btn.innerHTML = "";
          btn.classList.toggle("is-occupied", val !== EMPTY);

          // Territory marker overlay
          const tDot = this.territoryDots[r][c];
          tDot.classList.remove("is-black", "is-white");
          if (scoreData && val === EMPTY) {
            const owner = scoreData.territoryMap[r][c];
            if (owner === BLACK) tDot.classList.add("is-black");
            else if (owner === WHITE) tDot.classList.add("is-white");
          } else if (scoreData && g.deadSet.has(k)) {
            const oppOwner = opponent(val);
            tDot.classList.add(oppOwner === BLACK ? "is-black" : "is-white");
          }

          if (val !== EMPTY) {
            const group = analysis.groupByCell.get(k);
            const stone = document.createElement("span");
            const colorCls = val === BLACK ? "black" : "white";
            stone.className = "stone " + colorCls;
            if (k === this.lastDroppedKey) stone.classList.add("is-dropping");
            if (this.showAssist && group && group.inAtari && g.phase === "playing") {
              stone.classList.add("is-atari");
            }
            if (g.deadSet.has(k)) stone.classList.add("is-dead");
            btn.appendChild(stone);

            if (g.deadSet.has(k)) {
              const xMark = document.createElement("span");
              xMark.className = "dead-cross";
              xMark.textContent = "✕";
              btn.appendChild(xMark);
            } else if (this.showNumbers && g.moveNumberGrid[r][c] > 0) {
              const num = document.createElement("span");
              num.className = "move-number " + (val === BLACK ? "on-black" : "on-white");
              num.textContent = String(g.moveNumberGrid[r][c]);
              btn.appendChild(num);
            } else if (k === lastKey) {
              const ring = document.createElement("span");
              ring.className = "last-move-ring";
              btn.appendChild(ring);
            }

            // Assist liberty badge on anchor stone of each group
            if (this.showAssist && g.phase === "playing" && group && group.stones[0][0] === r && group.stones[0][1] === c) {
              const lib = group.liberties.length;
              const badge = document.createElement("span");
              badge.className = "liberty-badge " + (
                group.isAlive ? "lib-alive" :
                lib === 1 ? "lib-danger" :
                lib === 2 ? "lib-warn" : "lib-safe"
              );
              badge.textContent = group.isAlive ? "活" : String(lib);
              btn.appendChild(badge);
            }
          } else {
            // Empty intersection
            if (k === koKey && g.phase === "playing") {
              const koEl = document.createElement("span");
              koEl.className = "ko-marker";
              koEl.textContent = "劫";
              btn.appendChild(koEl);
            }

            if (this.showAssist && g.phase === "playing") {
              const eyeColor = analysis.eyeOwnerMap.get(k);
              if (eyeColor) {
                const eyeEl = document.createElement("span");
                eyeEl.className = "eye-marker " + (eyeColor === BLACK ? "black" : "white");
                eyeEl.textContent = "眼";
                btn.appendChild(eyeEl);
              }
            }

            if (canHumanPlay) {
              const ev = evaluateMove(g.board, r, c, g.turn, g.koPoint, g.historySet);
              if (ev.legal) {
                const ghost = document.createElement("span");
                ghost.className = "ghost-stone is-visible " + (g.turn === BLACK ? "black" : "white");
                btn.appendChild(ghost);
              } else {
                const forb = document.createElement("span");
                forb.className = "forbidden-badge is-visible";
                forb.textContent = ev.reason === "ko" ? "劫" : "✕";
                btn.appendChild(forb);
              }
            }
          }
        }
      }

      // Clear one-shot drop animation flag after current render
      this.lastDroppedKey = "";

      // Update Player Cards & Bowls
      this.el.blackCaptures.textContent = String(g.captures.black);
      this.el.whiteCaptures.textContent = String(g.captures.white);
      this.el.blackStonesCount.textContent = String(blackOnBoard);
      this.el.whiteStonesCount.textContent = String(whiteOnBoard);
      this.el.bowlBlackCount.textContent = String(Math.max(0, 41 - blackOnBoard - g.captures.white));
      this.el.bowlWhiteCount.textContent = String(Math.max(0, 40 - whiteOnBoard - g.captures.black));

      this._renderPrisonerTray(this.el.blackPrisonerTray, g.captures.black, "white");
      this._renderPrisonerTray(this.el.whitePrisonerTray, g.captures.white, "black");

      this.el.blackRoleLabel.textContent = g.handicap >= 2 ? "讓 " + g.handicap + " 子" : "先手";
      this.el.whiteRoleLabel.textContent = this.mode === "ai-white"
        ? "AI · 貼目 " + g.komi
        : (g.handicap >= 2 ? "先手 · 貼目 " + g.komi : "貼目 " + g.komi);

      this.el.cardBlack.classList.toggle("is-active", g.phase === "playing" && g.turn === BLACK);
      this.el.cardWhite.classList.toggle("is-active", g.phase === "playing" && g.turn === WHITE);

      if (isFinished) {
        this.el.blackStatus.textContent = g.winner === BLACK ? "勝出 ★" : (g.winner === EMPTY ? "和棋" : "敗局");
        this.el.whiteStatus.textContent = g.winner === WHITE ? "勝出 ★" : (g.winner === EMPTY ? "和棋" : "敗局");
        this.el.turnText.textContent = g.winner === EMPTY ? "終局和棋" : (colorName(g.winner) + "獲勝（" + g.winReason + "）");
        this.el.turnDot.className = "turn-dot " + (g.winner === WHITE ? "is-white" : "is-black");
      } else if (isScoring) {
        this.el.blackStatus.textContent = "點目確認中";
        this.el.whiteStatus.textContent = "點目確認中";
        this.el.turnText.textContent = "終局點目階段";
      } else {
        const aiWait = this._isAITurn();
        this.el.blackStatus.textContent = g.turn === BLACK ? (aiWait ? "AI 思考中…" : "輪到落子") : "等待對手";
        this.el.whiteStatus.textContent = g.turn === WHITE ? (aiWait ? "AI 思考中…" : "輪到落子") : "等待對手";
        this.el.turnText.textContent = (aiWait ? "AI " : "") + "輪到" + colorName(g.turn) + "落子";
        this.el.turnDot.className = "turn-dot " + (g.turn === BLACK ? "is-black" : "is-white");
      }

      this.el.moveCount.textContent = String(g.moveHistory.length);

      // Action buttons state
      this.el.btnPass.disabled = g.phase !== "playing" || this._isAITurn();
      this.el.btnUndo.disabled = g.undoStack.length === 0;
      this.el.btnResign.disabled = g.phase === "finished";

      // Analysis stats
      this.el.statAtari.textContent = String(analysis.atariGroups.length);
      this.el.statBlackEyes.textContent = String(analysis.trueEyes.black.length);
      this.el.statWhiteEyes.textContent = String(analysis.trueEyes.white.length);
      this.el.statAlive.textContent = String(analysis.aliveGroupCount);

      // Move History
      this.el.moveHistory.innerHTML = "";
      const recent = g.moveHistory.slice(-40).reverse();
      recent.forEach((m, idx) => {
        const li = document.createElement("li");
        li.className = "history-item" + (idx === 0 ? " is-latest" : "");
        const left = document.createElement("span");
        left.textContent = "#" + m.number + " " + colorName(m.color) + " · " + m.coord;
        const right = document.createElement("span");
        right.className = "h-tag";
        if (m.captured > 0) right.textContent = "提" + m.captured;
        else if (m.koCreated) right.textContent = "劫";
        else if (m.atariCount > 0) right.textContent = "打吃";
        else if (m.type === "pass") right.textContent = "停";
        li.appendChild(left);
        li.appendChild(right);
        this.el.moveHistory.appendChild(li);
      });
    }

    _openResultModal() {
      this._renderResultModal();
      this.el.modalResult.classList.remove("hidden");
    }

    _renderResultModal() {
      const score = this.game.lastScore || this.game.previewScore();
      const rule = this.resultViewRule;
      const isJP = rule === "japanese";
      const active = isJP ? score.japanese : score.chinese;

      this.el.tabScoreChinese.classList.toggle("is-active", !isJP);
      this.el.tabScoreChinese.setAttribute("aria-selected", String(!isJP));
      this.el.tabScoreJapanese.classList.toggle("is-active", isJP);
      this.el.tabScoreJapanese.setAttribute("aria-selected", String(isJP));

      if (this.game.winReason.indexOf("認輸") !== -1) {
        this.el.resultTitle.textContent = colorName(this.game.winner) + "獲勝";
        this.el.resultSubtitle.textContent = this.game.winReason + "（以下為當前盤面參考）";
      } else {
        this.el.resultTitle.textContent = active.winner === EMPTY ? "雙方和棋" : colorName(active.winner) + "獲勝";
        this.el.resultSubtitle.textContent =
          (isJP ? "比目法（日本／韓國）" : "數子法（台灣／中國）") +
          " · 差距 " + Math.abs(active.diff) + (isJP ? " 目" : " 子");
      }

      const rows = isJP
        ? [
            ["圍住的空點（目）", score.blackTerritory, score.whiteTerritory],
            ["對局中提子", score.capturesBlack, score.capturesWhite],
            ["終局對手死子", score.deadWhite, score.deadBlack],
            ["白方貼目", "—", score.komi],
            ["總計（目數）", active.black, active.white, true]
          ]
        : [
            ["盤上活棋子數", score.blackStones, score.whiteStones],
            ["圍住的空點", score.blackTerritory, score.whiteTerritory],
            ["白方貼目", "—", score.komi],
            ["總計（子數）", active.black, active.white, true]
          ];

      this.el.scoreTableBody.innerHTML = "";
      rows.forEach((row) => {
        const tr = document.createElement("tr");
        if (row[3]) tr.className = "total-row";
        tr.innerHTML = "<td>" + row[0] + "</td><td>" + row[1] + "</td><td>" + row[2] + "</td>";
        this.el.scoreTableBody.appendChild(tr);
      });

      this.el.resultNote.textContent =
        "單官（雙方共有空點）：" + score.dameCount + " 點 ｜ 移除標記死子：黑 " +
        score.deadBlack + " 子、白 " + score.deadWhite + " 子。";
    }
  }

  /* ----------------------------------------------------------
     7. Bootstrap (Browser) & Exports (Node.js Testing)
     ---------------------------------------------------------- */
  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      global.goApp = new GameController();
    });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { GoEngine, GoGame, GoAI };
  }
})(typeof window !== "undefined" ? window : globalThis);
