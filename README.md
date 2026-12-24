# My Personal Page

This is the source code for my personal website.

## Local preview

With Ruby and Bundler installed:

```sh
bundle install
bundle exec jekyll serve --host 127.0.0.1 --port 4000
```

Open `http://127.0.0.1:4000`. Jekyll rebuilds when source files change.

The custom domain serves the site at `/`. Keep `baseurl: ""` explicit in
`_config.yml` so GitHub Pages does not infer a repository path for assets and
links. After publishing, verify the live stylesheet and scripts load and the
terminal accepts a command; a successful build or homepage HTTP 200 alone is
not sufficient. The tests also accept a downloaded Pages build via
`SITE_BUILD_DIR`, allowing the actual deployment artifact to be checked.

The interactive portfolio uses `_layouts/terminal.html`,
`assets/css/terminal.css`, `assets/js/terminal.js`, and the virtual filesystem
in `assets/js/terminal-fs.js`. The writing homepage lists all essays, newest first, and links to the terminal.
The terminal at `/terminal/` starts with an empty prompt; visitors reveal content using `help`, `whoami`,
`research`, `research 1`, `papers`, `about`, `musings`, `talks`, `teaching`,
`news`, and `contact`. `clear` resets the screen, and `theme amber`,
`theme green`, or `theme white` changes the phosphor color. Tab completes
commands; up/down arrows navigate command history. Commands in help output
are tappable on mobile. These commands only navigate portfolio content.

The virtual filesystem supports relative/absolute paths, `cd`, `cd -`,
`pwd`, `ls -a`, `tree`, `cat`, `find . -name "*.md"`, and literal `grep`.
Try `papers --year 2022` or `papers | grep -i lipid | head 3`.
Supported pipe filters are `grep`, `head`, `sort`, and `wc -l`.
`man pipes` and `man keyboard` explain usage. Ctrl+R searches this session's
command history; Ctrl+L clears the screen; `!!` repeats the last command.
`neofetch`, `dna`, and the dotfiles add a few discoverable details.
No shell commands execute on the visitor's computer, and the virtual
filesystem never accesses their local files.

## Writing

Each essay opens with a centered drawing of a historic building in Shanxi and a Chinese caption. A smaller drawing sits beside its title in the writing list.
Choose the building in the post's front matter with `shanxi_building`, for
example `yongzuo-twin-pagodas`. Posts without a selection use the Fish Pond
Flying Bridge at Jinci Temple. To add another building, give it a Chinese
caption and a source in `_data/shanxi_buildings.yml` and place its drawing at
`_includes/shanxi/<key>.svg`. The article and terminal share the same drawing.

Essays close with the 臨／猗 paired seal by default. Set `essay_seal: cunyi`
in a post's front matter to use the 存疑 seal. Both transparent PNG originals
are kept in `assets/img/seals/` at four times their display size.

## Source layout

- `_layouts/reading.html` serves the homepage, writing archive, and posts.
  `_layouts/terminal.html` serves the interactive terminal and portfolio pages.
- `assets/css/reading.css` and `assets/css/terminal.css` style their respective layouts. The standalone slide deck
  contains its own styles and navigation, without external runtime dependencies.
- `assets/js/` contains the terminal, virtual filesystem, content catalog,
  Vim reader, and arcade games.
- `_data/`, `_posts/`, and `_includes/` hold the portfolio content.
- `assets/files/` retains the publication PDFs; `assets/img/` holds the favicon.
- `_site/` is generated output and can be rebuilt. Local editor state and
  `.claude/` worktrees are excluded from publication.

## Publications, search, and sharing

`papers` shows first/co-first-author highlights followed by other listed papers,
with each group ordered newest first. `papers --all` uses a single chronological
list, `papers --featured` selects the highlights, and `papers --year 2025`
filters by year. Sorting uses copies of the data: existing file names, citation
buttons, and source records retain their original identity.

`search lipid` searches publication metadata, talk titles and venues, full essay
text, research descriptions, and profile pages. All words must match, without
case sensitivity. Search results highlight matching text and open the selected
item. The index contains one record per item, not duplicate virtual-file copies.
It runs locally; it does not search external papers or send queries to a server.

Research, publication, essay, and search-result views offer **permalink** and
**copy link** actions. If clipboard access is unavailable, a selectable URL is
shown. Example routes:

- `/#research/gwas`
- `/#paper/10.1016/j.ajhg.2023.09.003`
- `/#writing/ai-assisted-statistical-genetics-coding`
- `/#search/lipid`

Paper routes use DOIs; talk IDs live in `_data/talks.yml` and should remain stable
when editing titles. `open research/gwas` and Tab completion also open items.
Links use the current origin, so local demos stay local and deployed links use
the live site's domain. Browser back/forward restores the selected content.
Legacy homepage bookmarks for essays open their reading pages. Other terminal
routes and game or reader links still open in the terminal.

## Input and Vim reader

Tab completes a command or path. Ambiguous input opens a candidate menu:
Up/Down or Tab/Shift+Tab selects; Enter inserts without executing; Escape
closes the menu. A matching previous command appears as gray text; Right
arrow at the end accepts it. Ctrl+C cancels input, Ctrl+A/E moves to the
start/end, and Ctrl+U/K/W deletes before/after the cursor/the previous word.
Composition events protect Chinese and other IME input from accidental
submission. Commands longer than 512 characters are rejected, not truncated.

`vim papers.bib`, `vim about.txt`, or `view writing/<filename>.md` opens the
read-only reader in `assets/js/vim-reader.js`. `/?read=papers.bib` opens a
direct reader demo. File paths support the same
completion and relative/absolute navigation as `cat`.

- `j/k` or arrows move by logical line; `gg/G` goes to the first/last line.
- Ctrl+D/U and PageDown/PageUp move half/full pages.
- `/` opens literal, case-insensitive search; `n/N` cycles matches.
- `:42` jumps to a line; `:set nonumber` / `:set number` toggles the gutter.
- `:noh` clears search highlights; `?` / `:help` shows shortcuts.
- `:q` or Escape returns to the terminal and restores focus. Escape while
  typing a search or command cancels that input first. `:w` reports read-only.

DOM behavior tests require `jsdom` (test dependency only) and a Jekyll build:

```sh
# Install test dependencies outside the site source.
npm install --prefix /tmp/yw-terminal-tests jsdom
bundle exec jekyll build
NODE_PATH=/tmp/yw-terminal-tests/node_modules node --test tests/terminal-ui.test.cjs
```

For a custom build destination, set `SITE_BUILD_DIR` to that directory.
These checks exercise input, reader navigation, search, IME protection, and
focus restoration in a simulated DOM; they do not validate browser layout.

Search, navigation, and close buttons provide touch alternatives. Reader
content comes from the same portfolio files as `cat`; no local files are read.

## Terminal arcade

Select `[ all games ]` on the empty terminal, run `games`, or open
`/terminal/?play=games`. The picker lists Signal Drift, Relay, DNA Snake,
and Tank. The original `[ play tank ]` shortcut starts a round immediately.
Type `man drift` or `man relay` for controls. Escape closes any game.

- **Signal Drift** (`drift` or `/terminal/?play=drift`). Switch lanes with
  ←/→, A/D, taps or dragging. Dodge rocks and catch consecutive diamonds
  for up to 5× points. Three diamonds charge a shield that absorbs one
  hit. Press P to pause. Losing focus also pauses the game.
- **Relay** (`relay` or `/terminal/?play=relay`). Rotate wires to power every
  tile from the fixed battery. Tap a tile or use the arrows and Space.
  Choose a 4×4, 5×5 or 6×6 board. Undo reverses a turn and Hint marks a tile
  with the number of clockwise turns it needs.

The Drift high score and the number of solved Relay boards stay in the
current browser. Both games work with storage disabled. After a local build,
run the game logic and terminal integration tests with the jsdom setup above.

```sh
NODE_PATH=/tmp/yw-terminal-tests/node_modules node --test tests/arcade-*.test.cjs
```

## Tank arcade

Type `tank`, select it in `games`, or visit `/terminal/?play=tank`. Start
with three lives and defend the green beacon against 18 enemies across
three maps. Bricks break and steel blocks shots. Watch the red firing lanes
when the Warden appears in the final sector.

- Move with WASD or arrows and hold Space or J to fire. Touch controls
  support moving and shooting at the same time.
- Press E to clear enemy shots and freeze tanks for two seconds. Each kill
  takes two seconds off the 12-second EMP cooldown. Chain kills within
  four seconds for up to 5× points.
- Press 1 or 2 or tap an upgrade after each of the first two sectors.
  Pick a spread or a railgun, then faster fire or extra life and base armor.
- P pauses and Escape returns to the terminal. Switching tabs also pauses.
  The best score stays in this browser.

Simulation and rendering are separate in `assets/js/tank-engine.js` and
`assets/js/tank-game.js`. Run deterministic collision and lifecycle checks:

```sh
node --test tests/tank-engine.test.cjs
NODE_PATH=/tmp/yw-terminal-tests/node_modules node --test tests/tank-ui.test.cjs
```

Existing page URLs open their corresponding content automatically.
Publication and presentation records remain in `_data/`; posts remain in
`_posts/`. JavaScript-disabled browsers receive the page content directly.
The standalone slide deck retains its own styling. Building locally does
not publish the website.

## DNA Snake

Run `games` to choose a game, `snake` to open DNA Snake, or visit `/?play=snake`.
The terminal keeps its Tank shortcut. Snake uses arrows, WASD, HJKL,
touch arrows or swipes; P pauses and Escape exits. Focus returns to the terminal.
The A/T/C/G sequence grows with each pickup; speed increases every five pickups.
Best scores stay in browser-local storage. This is an arcade game, not a biological simulation.

The seeded simulation is independent of rendering and is tested with:

```sh
node --test tests/snake-engine.test.cjs
```

## Research workflow slides

`assets/slides/ai-workflow-slides.html` is a self-contained 20-slide presentation.
It follows the terminal phosphor preference, includes sources and speaker notes,
and supports j/k or arrows, gg/G, `/` for a searchable contents menu, `n` for
notes, and `f` for fullscreen where supported. The Print button uses a separate
print layout. Named slide links are stable; legacy Reveal-style numeric hashes
still open the corresponding index. This deck presents proposed research
practices and links to vendor documentation, without claiming institutional
approval for a specific tool.

DOM behavior checks use the same jsdom setup as the terminal tests:

```sh
NODE_PATH=/tmp/yw-terminal-tests/node_modules node --test tests/slides.test.cjs
```

## License

This project is licensed under [Creative Commons Zero v1.0 Universal](https://github.com/yaoyao-liu/minimal-light/blob/master/LICENSE).

## Acknowledgements

- Based on [minimal-light](https://github.com/yaoyao-liu/minimal-light) by [Yaoyao Liu](https://github.com/yaoyao-liu)

---

## Public guestbook

Run `guestbook`, visit `/guestbook.html`, or use `/#guestbook`.
One fixed GitHub Discussion stores all messages; the public identifiers are in
`_config.yml`. The guestbook service loads when the visitor opens it. GitHub sign-in is required to post. Moderation happens in the repository's
Discussions area. The website holds no posting token and does not store messages.

Embedded comments require the [giscus GitHub app](https://github.com/apps/giscus)
to be installed for `yxwyx/yxwyx.github.io`. The official widget loads on
opening; after installation, refresh or use Retry loading comments. It always
provides a direct GitHub link when embedding is unavailable. No fake comments or
local-only submission forms are used.

## Browser security

The terminal layout includes `_includes/security-head.html` before any resources.
Its meta Content Security Policy permits local scripts and the exact giscus
loader URL, blocks inline JavaScript, eval, and parent-page network API calls,
and restricts frames to giscus. The frame has its own resource policy.
Inline CSS remains allowed for the widget, existing article styles,
and runtime presentation. giscus remains a trusted third-party script.

The standalone slide deck has its own CSP with SHA-256 hashes for its embedded
script and stylesheet. After editing either block, update its CSP hash; the
security tests detect stale hashes. This preserves the single-file download.

`giscus.json` permits embedding only from `https://www.yuxuanwang.org`.
Other origins, including localhost previews, retain the direct GitHub discussion
link. Changing the production domain requires updating this allowlist too.
This controls embedding, not who can visit or post to the public discussion.

These meta policies do not provide `frame-ancestors`, HSTS, or other HTTP-only
headers. Those require a hosting/proxy configuration that sets response headers.
Do not add unsupported directives to the meta policy and assume they work.

After building, run all checks with jsdom installed:

```sh
SITE_BUILD_DIR=_site node --test tests/*.test.cjs
```

The DOM tests do not enforce CSP. Verify policy enforcement in a real browser
as well as checking generated files before publishing a policy change.

## Visitor statistics

Every generated HTML page, including the standalone slide deck, eagerly loads
one MapMyVisitors counter image. It reuses the existing public counter configured
in `_config.yml`, works without JavaScript, and does not change the visible home
screen. `visitors` links to the original public map/statistics page.

Only the image endpoint is added to CSP. The legacy map script requires eval and
is not loaded. The image sends the site origin as its referrer, not page paths,
query strings, or terminal commands. Geographic estimates and visit/pageview
deduplication are handled by the provider. Ad blockers, offline browsing, and
failed requests can prevent counting; historical gaps cannot be reconstructed.

A new HTML navigation/refresh requests the counter; commands and hash-only
navigation do not. Local previews also contain the image, so automated tests must
not fetch remote images or repeatedly exercise the real counter. The slide deck
duplicates the image URL to stay standalone; security tests check it against the
configured ID. Core slide content and controls still work offline.
