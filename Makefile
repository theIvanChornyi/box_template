.DEFAULT_GOAL := run
.PHONY: run install check build

PNPM := npx --yes pnpm@11.25.0

run: install
	$(PNPM) dev

install:
	$(PNPM) install --frozen-lockfile

check: install
	$(PNPM) format:check
	$(PNPM) typecheck
	$(PNPM) test:ci

build: install
	$(PNPM) build
