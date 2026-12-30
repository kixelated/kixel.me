#!/usr/bin/env just --justfile

# List all of the available commands.
default:
	just --list

# Install the locked dependencies.
install:
	bun install --frozen-lockfile

# Run lint and type checks.
check: install _lint _types

_lint:
	bunx biome check

_types:
	bunx tsc --noEmit --runExternalCode

# Run the unit tests.
test:
	bun test

# Build the site and verify social cards and built pages.
build out="dist":
	bun astro build --outDir {{quote(out)}}
	bun scripts/check-og.ts {{quote(out)}}
	bun scripts/check-pages.ts {{quote(out)}}

# Run every check before pushing.
ci: check test build
	bun wrangler deploy --dry-run --outdir .tmp/wrangler-check

# Format and auto-fix lint issues.
fix:
	bun install
	bunx biome check --fix

# Local dev server with HMR.
dev *args: install
	bun astro dev --port 8788 {{args}}

# Preview the built site through Wrangler locally.
preview: build
	bun wrangler dev --port 8788

# Build and deploy to Cloudflare.
deploy: install build
	bun wrangler deploy

# Redraw public/avatar.gif from public/avatar.svg.
gif:
	bun run gif
