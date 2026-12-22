# Rookwise

Rookwise analyzes chess positions locally with Stockfish 19 Lite. Compare three candidate moves, explore opening lines or paste a FEN to study a position offline.

[Chromium releases](https://github.com/eternalkenopsia/rookwise/releases/tag/chromium-v1.0) · [Firefox releases](https://github.com/eternalkenopsia/rookwise/releases/tag/firefox-v1.0)

## Installation

Download and extract the ZIP for your browser. The browser packages are unsigned.

* **Chromium 111+** — Open `chrome://extensions`, enable Developer mode, select Load unpacked and choose the extracted folder.
* **Firefox 142+** — Open `about:debugging#/runtime/this-firefox`, select Load Temporary Add-on and choose the extracted manifest.json. Firefox removes temporary installations on restart.

Grant access for Chess.com and Lichess, then refresh its open tabs. Use the analysis board or bot practice. [Chess.com prohibits engine assistance during games against people](https://www.chess.com/legal/fair-play).

<img src="docs/draw-seeking.png" width="386" alt="Rookwise popup with Draw seeking enabled and a separate half-symbol draw arrow">

## Supported boards

| Site | Public page tested in Firefox |
| --- | --- |
| Chess.com | [Analysis](https://www.chess.com/analysis) |
| Lichess | [Analysis](https://lichess.org/analysis) |

Use standard chess positions. When no FEN is available, Rookwise reconstructs positions from the starting layout, observed legal moves or the visible move list. Open the board before starting a game. If a custom position or a jump in history cannot be reconstructed, use Enter FEN. Other pages and signed-in play modes may use different board layouts.

## Playing strength

**Draw seeking** adds a lavender arrow marked **½**. The numbered arrows continue to show the three highest-rated engine moves. Draw seeking favors evaluations closer to zero among the top eight full-strength candidates. It limits the allowed evaluation loss using a local estimate from up to eight observed opponent moves. The estimate uses centipawn loss, which differs from site accuracy scores. Without observations it uses a 35-centipawn limit. This mode overrides the Elo pick and cannot guarantee a draw. It is intended for analysis and permitted practice.

Target Elo defaults to 1500. Use the slider or enter a whole number from 500 to 3000 and commit the change to rerun analysis. The popup saves your choice locally. The three ranked arrows show the best moves. The separate Elo pick and red warning use your selected rating. Full strength disables the rating limit and shows unrated warnings.

From 1320 to 3000 the Elo pick uses Stockfish's native limit. From 500 to 1319 it is simulated. When a position has at least ten moves in the selected rating band, Rookwise samples legal moves according to how often those players chose them. Otherwise a short extra search evaluates the legal moves and approximates the distribution of evaluation losses in the selected band. Individual picks can vary. These levels have not been calibrated against Chess.com ratings.

## Typical mistakes

Turn on **Typical mistakes** for a red arrow marked **?!** (inaccuracy), **?** (mistake) or **??** (blunder). This setting defaults to off. The arrow marks a mistake to avoid. The popup shows the tempting idea, the opponent's reply and the estimated consequence. If the purple opening guide already needs the fourth arrow, it takes priority.

The offline sample includes 313,046 rated games from the January 2025 Lichess database. Exact move counts cover 13,551 common positions in the first seven moves. Ratings are grouped into 500–799, then 200-point bands from 800–999 through 2400–2599, and 2600+. For example, 1500 uses 1400–1599. The sample combines time controls and is not representative of every player. The counts measure moves played in matching positions, not how many people played them.

With ten or more observations in the band, Rookwise considers moves that occurred in at least 0.5% of those observations. With fewer examples, it also considers plausible captures, checks, threats, castling and development, weighted by the band's mistake types. The popup distinguishes observed moves from estimates. Higher ratings use more conservative fallback rules. The 2600+ band requires an observed example.

Rookwise checks up to four alternatives in a second 0.45-second search. Rated examples can include quiet replies and missed advantages. The minimum evaluation loss is 0.75 pawns below 1000, 0.50 at 1000–1799 and 0.40 above that. Losses under one pawn require depth 10. Recorded moves take priority, weighted by popularity and how often the rating band lost that much evaluation. Where data is sparse, estimates also consider moves that looked competitive at shallow search depths. These thresholds are heuristics. Full strength keeps the stricter tactical warnings. If no move qualifies, no warning appears.

Try this position in the FEN field. Developing the knight with Nf6 attacks the queen but permits Qxf7#.

    r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3

## Opening guide

Open **Opening** in the toolbar popup. Choose **Popular**, **Defenses** or **Gambits**, or use **All** and type a name, variation or ECO code. Each result shows an example move order. Select a result to save it across tabs and games. Use **Opening → Turn off** to clear it.

The guide follows the side to move, so you can practice both sides. A purple arrow marks the guide's move immediately. Once Stockfish finishes, a numbered purple arrow means that move is also among the three ranked moves. A purple star means the opening move falls outside the three. The book choice is independent of Elo and can involve a deliberate sacrifice.

For example, after 1.e4, choosing Sicilian Defense suggests c5, while Caro-Kann Defense suggests c6. Choose a specific line such as Sicilian Defense: Najdorf Variation for narrower guidance. The Alien Gambit needs the Caro-Kann move order. Opponents may deviate at any time.

The offline guide has 3,182 named entries across 3,877 lines. It matches positions including turn, castling and en passant rights. When a family has several continuations, the guide favors the move represented in the most matching lines. These counts describe the catalog, not real-game popularity. Outside the selected line, only Stockfish's recommendations remain. The guide resumes if the position returns to the chosen line.

## Reading the board

On a visible game, Analysis, Game Review or Play Computer board, Rookwise draws up to three numbered arrows for the side to move. Arrows clear after a position change and reappear after analysis. They follow board orientation and ignore clicks. No moves are played automatically. Open the toolbar popup to change strength or turn off Ranked arrows. Read board refreshes the popup snapshot.

The popup lists Stockfish's top three moves from third to best. Orange #3 is third, blue #2 is second and green #1 is best. A promotion badge includes the piece letter. If fewer than three moves are legal, only those moves appear. Scores are in pawns from the moving side's perspective. M2 means mate in two, while −M2 means the opponent can force mate in two. The Elo pick is Stockfish's separate choice at the configured strength and may fall outside the top three.

Stockfish searches for about 1.6 seconds. The line below the board is one possible continuation for #1. Results can vary. Standard chess only. A FEN does not encode repetition history. Board detection depends on the page structure of each site. If unavailable, paste a full FEN from the position into Enter a FEN position. Try this mate in one (Qg7#).

    7k/8/5KQ1/8/8/8/8/8 w - - 0 1

Site access allows automatic board reading on Chess.com and Lichess. The toolbar also uses activeTab and scripting for manual reads. Extension storage saves preferences. The engine runs locally. No account, telemetry or remote analysis service is used.

## Development

Run `node test.mjs` with Node.js 24. Build both browser archives with `pwsh -File package.ps1`. The output goes to `dist/`. The Firefox ID is retained for compatibility with earlier installations.

Run `node check-firefox.mjs --fixture` for a local Firefox overlay test. To reproduce the rating data, download bytes 0–100663295 of the January 2025 standard rated archive linked in extension/NOTICE.txt as rated-sample.zst, then run `node build-ratings.mjs` with Node 24. The builder keeps positions with at least 20 visits and prunes continuations observed fewer than four times. It groups loss sizes from 883,110 annotated moves starting within two pawns of equality after the first four plies. Only aggregate counts go into the extension.

Run `node build-book.mjs` to validate all opening moves with chess.js and regenerate `extension/book-data.js` from the bundled TSV files and supplementary lines. Source and license details are in `extension/NOTICE.txt`.

Run node test.mjs with Node 24 for rules and board fixture checks. An optional Firefox executable path runs a local popup smoke test. On Windows, node check-firefox.mjs tests temporary installation and the public analysis page using an isolated Firefox profile. Test profiles are created under test-profile-* in the working directory.

## License

[GPL version 3](LICENSE). See [third-party notices](extension/NOTICE.txt) for Stockfish, chess.js and dataset licenses.
