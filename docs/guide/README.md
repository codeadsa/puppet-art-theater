# The Puppet Art Theater guide (source)

This folder is the source of the module's in-depth guide, published with **GitHub Pages** at
`https://codeadsa.github.io/puppet-art-theater/` by `.github/workflows/pages.yml`.

- Only this folder is published. The rest of `docs/` (the requirements, stages spec and prototypes) stays private.
- Pages are plain Markdown with a small front-matter block (`title`, `nav_order`). The theme is
  [Just the Docs](https://just-the-docs.com/), loaded as a remote theme, so there's nothing to install.
- Images: `assets/media/` (the README's pictures and animations) and `assets/shots/` (screenshots and crops of the interface).
- Icons: `assets/icons/` holds the interface's icons and buttons, captured at double resolution. Each is shown inline at its **first mention on each page**, with an HTML tag so the size is kept everywhere: `<img src="assets/icons/eye.png" alt="eye icon" height="18">` (18 for round and square icons, 22 for buttons with text).
- **Plain Markdown first:** every page reads properly on GitHub and in any Markdown viewer, so there are no site-only markers (no `{: … }` lines).
- Call-outs are quotes that start with a bold label: `> **⚡ Shortcut:** …`, `> **💡 Tip:** …`, `> **ℹ️ Note:** …` or `> **⚠️ Watch out:** …`. On the site, `_includes/head_custom.html` colours them by that label (yellow, green, blue, red; styles in `_sass/custom/custom.scss`).

## Preview locally (optional)
With Ruby installed: `gem install bundler jekyll github-pages`, then `jekyll serve` in this folder and open
`http://localhost:4000/puppet-art-theater/`.

## Publishing
The workflow only runs while the repository is **public** (GitHub Pages needs a public repo on a free plan).
After making it public: Settings → Pages → Source: **GitHub Actions**, then push or run the workflow by hand.
