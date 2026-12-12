# kixel.me

Luke Curley's links page pairs a hand-drawn cat that watches your cursor with links to MoQ, Kixel, side projects, and social profiles.

It's static files served by Cloudflare static assets, with no build step:

```
public/
  index.html   the whole page
  avatar.svg   the cat, traced from the GitHub avatar; also the favicon
  avatar.gif   the cat idling and blinking, for profile pictures; made by avatar-gif.py
```

The page draws the cat with `<use href="/avatar.svg#...">`, so the eyes move on their own.
Edit the art in `avatar.svg` and keep the `body`, `eye-l`, and `eye-r` ids, then run `bun run gif` to redraw `avatar.gif`.
The GIF shrinks the cat to fit the circle crop that profile pictures get, and starts at rest since some places show only the first frame.

## Develop

```bash
bun install
bun run dev      # http://localhost:8788
```

## Deploy

```bash
bun run deploy
```

`wrangler.jsonc` claims `kixel.me` as a custom domain.
