import { useState, useEffect } from "react";

// Club de golf Les Saules, Rimouski — tees Bleus (données officielles, carte de pointage)
const COURSE_NAME = "Les Saules";
const YARDAGE = [188, 450, 178, 303, 521, 420, 374, 129, 185, 280, 297, 157, 386, 201, 524, 425, 535, 436];
const PAR_DEFAULT = [3, 5, 3, 4, 5, 4, 4, 3, 3, 4, 4, 3, 4, 3, 5, 4, 5, 5];
const DEFAULT_SI = [10, 13, 14, 17, 9, 1, 3, 15, 7, 16, 11, 12, 4, 6, 8, 2, 5, 18];

function strokesReceivedOnHole(handicap, strokeIndex) {
  // Standard handicap allocation across 18 holes
  const base = Math.floor(handicap / 18);
  const remainder = handicap % 18;
  return base + (strokeIndex <= remainder ? 1 : 0);
}

// Weighted random outcome for the ghost's score on a given hole.
// Harder holes (low stroke index) => wider variance, more blow-up risk.
// Easier holes (high stroke index) => tighter distribution around net par.
function rollGhostScore(par, strokeIndex, strokesReceived) {
  const netTarget = par + strokesReceived;
  // difficulty 0 (easiest, SI 18) -> 1 (hardest, SI 1)
  const difficulty = (19 - strokeIndex) / 18;

  // Outcome buckets, probabilities shift with difficulty
  // birdie-or-better net, net par, net bogey, net double+, net triple+
  const pBirdie = 0.12 - 0.07 * difficulty;      // harder = less likely to beat target
  const pPar = 0.50 - 0.15 * difficulty;         // harder = less likely to hit target
  const pBogey = 0.28 + 0.10 * difficulty;
  const pDouble = 0.08 + 0.09 * difficulty;
  const pTriple = Math.max(0, 1 - pBirdie - pPar - pBogey - pDouble);

  const r = Math.random();
  let cum = 0;
  if (r < (cum += pBirdie)) return netTarget - 1;
  if (r < (cum += pPar)) return netTarget;
  if (r < (cum += pBogey)) return netTarget + 1;
  if (r < (cum += pDouble)) return netTarget + 2;
  return netTarget + 3;
}

export default function MatchPlaySolo() {
  const [screen, setScreen] = useState("setup"); // setup | play | summary
  const [handicap, setHandicap] = useState(13);
  const [roundType, setRoundType] = useState("18"); // "18" | "front" | "back"
  const [holes, setHoles] = useState(
    Array.from({ length: 18 }, (_, i) => ({
      hole: i + 1,
      par: PAR_DEFAULT[i],
      si: DEFAULT_SI[i],
      yardage: YARDAGE[i],
      myScore: null,
      ghostScore: null,
    }))
  );
  const [current, setCurrent] = useState(0);
  const [inputScore, setInputScore] = useState("");
  const [revealHole, setRevealHole] = useState(null); // index of hole currently showing its reveal, or null

  // Which hole indices (0-based, into `holes`) are actually part of this round
  const activeIndices =
    roundType === "front" ? [0,1,2,3,4,5,6,7,8]
    : roundType === "back" ? [9,10,11,12,13,14,15,16,17]
    : [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17];

  const totalHolesInRound = activeIndices.length;
  const posInRound = (idx) => activeIndices.indexOf(idx); // 0-based position within the round
  const isLastOfRound = (idx) => posInRound(idx) === totalHolesInRound - 1;
  const nextIndex = (idx) => {
    const p = posInRound(idx);
    return p < totalHolesInRound - 1 ? activeIndices[p + 1] : null;
  };

  const ghostTarget = (i) => holes[i].par + strokesReceivedOnHole(handicap, holes[i].si); // "objectif" affiché avant de jouer (net par), pas le score réel

  const matchStatusThrough = (uptoPos, hs = holes) => {
    let status = 0;
    for (let p = 0; p <= uptoPos; p++) {
      const i = activeIndices[p];
      if (hs[i].myScore == null || hs[i].ghostScore == null) break;
      if (hs[i].myScore < hs[i].ghostScore) status += 1;
      else if (hs[i].myScore > hs[i].ghostScore) status -= 1;
    }
    return status;
  };

  const holesPlayed = activeIndices.filter((i) => holes[i].myScore != null).length;
  const liveStatus = holesPlayed > 0 ? matchStatusThrough(holesPlayed - 1) : 0;
  const holesRemaining = totalHolesInRound - holesPlayed;

  function submitScore() {
    const val = parseInt(inputScore, 10);
    if (!val || val < 1) return;

    const strokesGot = strokesReceivedOnHole(handicap, holes[current].si);
    const ghostScore = rollGhostScore(holes[current].par, holes[current].si, strokesGot);

    const newHoles = [...holes];
    newHoles[current] = { ...newHoles[current], myScore: val, ghostScore };
    setHoles(newHoles);
    setInputScore("");
    setRevealHole(current);
  }

  function advanceAfterReveal() {
    const idx = revealHole;
    setRevealHole(null);
    const nxt = nextIndex(idx);
    if (nxt !== null && !matchDecidedAfter(holes, idx)) {
      setCurrent(nxt);
    } else {
      setScreen("summary");
    }
  }

  function matchDecidedAfter(hs, idx) {
    const pos = posInRound(idx);
    const status = matchStatusThrough(pos, hs);
    const remaining = totalHolesInRound - 1 - pos;
    return Math.abs(status) > remaining;
  }

  function reset() {
    setHoles(
      Array.from({ length: 18 }, (_, i) => ({
        hole: i + 1,
        par: PAR_DEFAULT[i],
        si: DEFAULT_SI[i],
        yardage: YARDAGE[i],
        myScore: null,
        ghostScore: null,
      }))
    );
    setCurrent(0);
    setInputScore("");
    setScreen("setup");
  }

  const ghostName = "Le Rival";

  // ---------- SETUP SCREEN ----------
  if (screen === "setup") {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.eyebrow}>MATCH PLAY SOLO · {COURSE_NAME.toUpperCase()}</div>
          <h1 style={styles.h1}>Toi contre {ghostName}</h1>
          <p style={styles.sub}>
            Calibré sur les tees Bleus des Saules (normale 71). {ghostName} joue toujours son handicap net, trou par trou. Bats-le pour gagner le match.
          </p>

          <label style={styles.label}>Format de la ronde</label>
          <div style={styles.roundRow}>
            <button
              style={{ ...styles.roundBtn, ...(roundType === "18" ? styles.roundBtnActive : {}) }}
              onClick={() => setRoundType("18")}
            >
              18 trous
            </button>
            <button
              style={{ ...styles.roundBtn, ...(roundType === "front" ? styles.roundBtnActive : {}) }}
              onClick={() => setRoundType("front")}
            >
              9 — Aller
            </button>
            <button
              style={{ ...styles.roundBtn, ...(roundType === "back" ? styles.roundBtnActive : {}) }}
              onClick={() => setRoundType("back")}
            >
              9 — Retour
            </button>
          </div>

          <label style={styles.label}>Ton index d'handicap</label>
          <div style={styles.handicapRow}>
            <button style={styles.stepBtn} onClick={() => setHandicap((h) => Math.max(0, h - 1))}>−</button>
            <div style={styles.handicapValue}>{handicap}</div>
            <button style={styles.stepBtn} onClick={() => setHandicap((h) => Math.min(36, h + 1))}>+</button>
          </div>

          <div style={styles.infoBox}>
            <div style={styles.infoRow}>
              <span>Trous à jouer</span>
              <strong>{totalHolesInRound}</strong>
            </div>
            <div style={styles.infoRow}>
              <span>Coups reçus au total</span>
              <strong>{handicap}</strong>
            </div>
            <div style={styles.infoRow}>
              <span>Répartition des index</span>
              <strong>Les Saules (Bleus)</strong>
            </div>
          </div>

          <button
            style={styles.primaryBtn}
            onClick={() => {
              setCurrent(activeIndices[0]);
              setScreen("play");
            }}
          >
            Lancer le match →
          </button>
        </div>
      </div>
    );
  }

  // ---------- SUMMARY SCREEN ----------
  if (screen === "summary") {
    const played = activeIndices
      .map((i) => holes[i])
      .filter((h) => h.myScore != null && h.ghostScore != null);
    let win = 0, loss = 0, halve = 0;
    played.forEach((h) => {
      if (h.myScore < h.ghostScore) win++;
      else if (h.myScore > h.ghostScore) loss++;
      else halve++;
    });
    const finalMargin = win - loss;
    const holesIn = played.length;
    const closedOut = holesIn < totalHolesInRound;
    const resultText =
      finalMargin > 0
        ? `Tu gagnes ${Math.abs(finalMargin)}${closedOut ? " & " + (totalHolesInRound - holesIn) : ""}`
        : finalMargin < 0
        ? `${ghostName} gagne ${Math.abs(finalMargin)}${closedOut ? " & " + (totalHolesInRound - holesIn) : ""}`
        : "Match nul";

    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.eyebrow}>RÉSULTAT FINAL</div>
          <h1 style={{ ...styles.h1, color: finalMargin > 0 ? "#2F6F4E" : finalMargin < 0 ? "#B23B2E" : "#3A3A38" }}>
            {resultText}
          </h1>

          <div style={styles.scoreGrid}>
            <div style={styles.scoreCell}>
              <div style={styles.scoreCellNum}>{win}</div>
              <div style={styles.scoreCellLabel}>Trous gagnés</div>
            </div>
            <div style={styles.scoreCell}>
              <div style={styles.scoreCellNum}>{halve}</div>
              <div style={styles.scoreCellLabel}>Trous nuls</div>
            </div>
            <div style={styles.scoreCell}>
              <div style={styles.scoreCellNum}>{loss}</div>
              <div style={styles.scoreCellLabel}>Trous perdus</div>
            </div>
          </div>

          <div style={styles.holeTable}>
            {played.map((h) => {
              const diff = h.myScore - h.ghostScore;
              return (
                <div key={h.hole} style={styles.holeRow}>
                  <span style={styles.holeNum}>{h.hole}</span>
                  <span style={styles.holePar}>Par {h.par}</span>
                  <span style={styles.holeYou}>Toi: {h.myScore}</span>
                  <span style={styles.holeGhost}>{ghostName}: {h.ghostScore}</span>
                  <span style={{
                    ...styles.holeResult,
                    color: diff < 0 ? "#2F6F4E" : diff > 0 ? "#B23B2E" : "#8A8A85"
                  }}>
                    {diff < 0 ? "GAGNÉ" : diff > 0 ? "PERDU" : "NUL"}
                  </span>
                </div>
              );
            })}
          </div>

          <button style={styles.primaryBtn} onClick={reset}>
            Nouveau match
          </button>
        </div>
      </div>
    );
  }

  // ---------- REVEAL: show ghost's actual score for the hole just played ----------
  if (revealHole !== null) {
    const h = holes[revealHole];
    const diff = h.myScore - h.ghostScore;
    const won = diff < 0, lost = diff > 0;
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.revealBanner}>
            <div style={{
              ...styles.revealResult,
              color: won ? "#2F6F4E" : lost ? "#B23B2E" : "#3A3A38"
            }}>
              {won ? "TROU GAGNÉ" : lost ? "TROU PERDU" : "TROU NUL"}
            </div>
          </div>

          <div style={styles.revealCompare}>
            <div style={styles.revealSide}>
              <div style={styles.revealLabel}>Toi</div>
              <div style={styles.revealScore}>{h.myScore}</div>
            </div>
            <div style={styles.revealVs}>vs</div>
            <div style={styles.revealSide}>
              <div style={styles.revealLabel}>{ghostName}</div>
              <div style={{ ...styles.revealScore, color: "#B23B2E" }}>{h.ghostScore}</div>
            </div>
          </div>

          <div style={styles.revealSub}>
            Trou {h.hole} · Par {h.par} · Index {h.si}
          </div>

          <button style={styles.primaryBtn} onClick={advanceAfterReveal}>
            {isLastOfRound(revealHole) || matchDecidedAfter(holes, revealHole) ? "Voir le résultat final →" : "Trou suivant →"}
          </button>
        </div>
      </div>
    );
  }

  // ---------- PLAY SCREEN ----------
  const hole = holes[current];
  const target = ghostTarget(current); // normale nette (objectif) — le score réel du Rival est révélé après ta saisie
  const strokesGot = strokesReceivedOnHole(handicap, hole.si);

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.statusBar}>
          <div style={styles.statusLabel}>STATUT DU MATCH</div>
          <div style={{
            ...styles.statusValue,
            color: liveStatus > 0 ? "#2F6F4E" : liveStatus < 0 ? "#B23B2E" : "#3A3A38"
          }}>
            {liveStatus === 0 ? "À ÉGALITÉ" : liveStatus > 0 ? `${liveStatus} EN AVANCE` : `${Math.abs(liveStatus)} EN RETARD`}
          </div>
          <div style={styles.statusSub}>{holesPlayed} trou{holesPlayed !== 1 ? "s" : ""} joué{holesPlayed !== 1 ? "s" : ""}</div>
        </div>

        <div style={styles.holeHeader}>
          <div style={styles.holeCircle}>{hole.hole}</div>
          <div>
            <div style={styles.holeParText}>Par {hole.par} · {hole.yardage} vg</div>
            <div style={styles.holeSiText}>Index {hole.si}{strokesGot > 0 ? ` · +${strokesGot} coup${strokesGot > 1 ? "s" : ""}` : ""}</div>
          </div>
        </div>

        <div style={styles.targetBox}>
          <div style={styles.targetLabel}>{ghostName} joue</div>
          <div style={styles.targetValue}>{target}</div>
          <div style={styles.targetHint}>Bats ce score pour gagner le trou</div>
        </div>

        <label style={styles.label}>Ton score sur ce trou</label>
        <input
          type="number"
          inputMode="numeric"
          value={inputScore}
          onChange={(e) => setInputScore(e.target.value)}
          placeholder={`${hole.par}`}
          style={styles.scoreInput}
        />

        <button
          style={{ ...styles.primaryBtn, opacity: inputScore ? 1 : 0.4 }}
          onClick={submitScore}
          disabled={!inputScore}
        >
          {isLastOfRound(current) ? "Terminer le match" : "Trou suivant →"}
        </button>

        <div style={styles.progressDots}>
          {activeIndices.map((i) => {
            const h = holes[i];
            return (
              <div
                key={i}
                style={{
                  ...styles.dot,
                  background: h.myScore != null
                    ? (h.ghostScore != null
                        ? (h.myScore < h.ghostScore ? "#2F6F4E" : h.myScore > h.ghostScore ? "#B23B2E" : "#C9C6BD")
                        : "#C9C6BD")
                    : i === current ? "#3A3A38" : "#E5E2D9",
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#F0EEE6",
    display: "flex",
    justifyContent: "center",
    padding: "24px 16px",
    fontFamily: "'Georgia', 'Times New Roman', serif",
  },
  card: {
    width: "100%",
    maxWidth: 420,
  },
  eyebrow: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 12,
    letterSpacing: "2px",
    fontWeight: 700,
    color: "#7A7568",
    marginBottom: 6,
  },
  h1: {
    fontSize: 30,
    margin: "0 0 8px 0",
    color: "#22221F",
    lineHeight: 1.15,
  },
  sub: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 14,
    color: "#5C594F",
    lineHeight: 1.5,
    marginBottom: 28,
  },
  label: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 12,
    letterSpacing: "1px",
    textTransform: "uppercase",
    color: "#7A7568",
    display: "block",
    marginBottom: 10,
  },
  handicapRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
    marginBottom: 24,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: "50%",
    border: "1px solid #C9C6BD",
    background: "#fff",
    fontSize: 20,
    color: "#3A3A38",
    cursor: "pointer",
  },
  handicapValue: {
    fontSize: 48,
    fontWeight: 700,
    color: "#22221F",
    minWidth: 70,
    textAlign: "center",
  },
  infoBox: {
    background: "#fff",
    border: "1px solid #E5E2D9",
    borderRadius: 4,
    padding: "14px 16px",
    marginBottom: 24,
  },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 13,
    color: "#3A3A38",
    padding: "6px 0",
  },
  primaryBtn: {
    width: "100%",
    background: "#2F6F4E",
    color: "#fff",
    border: "none",
    borderRadius: 4,
    padding: "16px",
    fontSize: 15,
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontWeight: 700,
    letterSpacing: "0.5px",
    cursor: "pointer",
  },
  statusBar: {
    textAlign: "center",
    background: "#22221F",
    borderRadius: 4,
    padding: "18px",
    marginBottom: 20,
  },
  statusLabel: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 11,
    letterSpacing: "2px",
    color: "#A5A297",
    marginBottom: 6,
  },
  statusValue: {
    fontSize: 26,
    fontWeight: 700,
  },
  statusSub: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 12,
    color: "#8A8778",
    marginTop: 4,
  },
  holeHeader: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    marginBottom: 18,
  },
  holeCircle: {
    width: 54,
    height: 54,
    borderRadius: "50%",
    background: "#fff",
    border: "2px solid #22221F",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 22,
    fontWeight: 700,
    color: "#22221F",
  },
  holeParText: {
    fontSize: 16,
    fontWeight: 700,
    color: "#22221F",
  },
  holeSiText: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 12,
    color: "#7A7568",
  },
  targetBox: {
    background: "#fff",
    border: "1px solid #E5E2D9",
    borderRadius: 4,
    padding: "18px",
    textAlign: "center",
    marginBottom: 22,
  },
  targetLabel: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 12,
    letterSpacing: "1px",
    color: "#7A7568",
    textTransform: "uppercase",
  },
  targetValue: {
    fontSize: 44,
    fontWeight: 700,
    color: "#B23B2E",
    margin: "4px 0",
  },
  targetHint: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 12,
    color: "#8A8778",
  },
  scoreInput: {
    width: "100%",
    fontSize: 32,
    textAlign: "center",
    padding: "14px",
    border: "1px solid #C9C6BD",
    borderRadius: 4,
    marginBottom: 20,
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontWeight: 700,
    color: "#22221F",
    boxSizing: "border-box",
  },
  progressDots: {
    display: "flex",
    justifyContent: "center",
    gap: 5,
    marginTop: 20,
    flexWrap: "wrap",
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: "50%",
  },
  scoreGrid: {
    display: "flex",
    gap: 10,
    marginBottom: 24,
  },
  scoreCell: {
    flex: 1,
    background: "#fff",
    border: "1px solid #E5E2D9",
    borderRadius: 4,
    padding: "14px 8px",
    textAlign: "center",
  },
  scoreCellNum: {
    fontSize: 26,
    fontWeight: 700,
    color: "#22221F",
  },
  scoreCellLabel: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 11,
    color: "#7A7568",
    marginTop: 2,
  },
  holeTable: {
    marginBottom: 24,
  },
  holeRow: {
    display: "grid",
    gridTemplateColumns: "24px 60px 1fr 1fr 60px",
    gap: 8,
    alignItems: "center",
    padding: "8px 0",
    borderBottom: "1px solid #E5E2D9",
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 12,
    color: "#3A3A38",
  },
  holeNum: { fontWeight: 700 },
  holePar: { color: "#7A7568" },
  holeYou: {},
  holeGhost: { color: "#7A7568" },
  holeResult: { fontWeight: 700, textAlign: "right" },
  roundRow: {
    display: "flex",
    gap: 8,
    marginBottom: 24,
  },
  roundBtn: {
    flex: 1,
    padding: "12px 6px",
    border: "1px solid #C9C6BD",
    background: "#fff",
    borderRadius: 4,
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 13,
    fontWeight: 700,
    color: "#5C594F",
    cursor: "pointer",
  },
  roundBtnActive: {
    background: "#22221F",
    borderColor: "#22221F",
    color: "#fff",
  },
  revealBanner: {
    textAlign: "center",
    marginBottom: 28,
    marginTop: 12,
  },
  revealResult: {
    fontSize: 28,
    fontWeight: 700,
    letterSpacing: "1px",
  },
  revealCompare: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
    marginBottom: 24,
  },
  revealSide: {
    background: "#fff",
    border: "1px solid #E5E2D9",
    borderRadius: 4,
    padding: "18px 24px",
    textAlign: "center",
    flex: 1,
  },
  revealLabel: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 12,
    letterSpacing: "1px",
    textTransform: "uppercase",
    color: "#7A7568",
    marginBottom: 4,
  },
  revealScore: {
    fontSize: 40,
    fontWeight: 700,
    color: "#22221F",
  },
  revealVs: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 13,
    color: "#A5A297",
  },
  revealSub: {
    fontFamily: "'Helvetica Neue', Arial, sans-serif",
    fontSize: 13,
    color: "#7A7568",
    textAlign: "center",
    marginBottom: 24,
  },
};
