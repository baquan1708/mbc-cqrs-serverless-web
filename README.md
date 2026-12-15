# MBC CQRS Serverless web packages

| Package                                                  | What it is                                                  |
| -------------------------------------------------------- | ----------------------------------------------------------- |
| [`@mbc-cqrs-serverless/ui-web`](packages/ui-web)         | Shared React UI primitives (Radix, prefixed Tailwind v4)    |
| [`@mbc-cqrs-serverless/client-web`](packages/client-web) | HTTP and AppSync realtime client, `command()`               |
| [`@mbc-cqrs-serverless/survey-web`](packages/survey-web) | Survey form, creator, template screens, backend integration |
| [`@mbc-cqrs-serverless/master-web`](packages/master-web) | Master setting and master data screens, backend integration |

All four support React 18 and 19, are ESM-only and SSR-safe, and are released together (one version).

## Develop

```bash
pnpm install
pnpm verify            # format, lint, typecheck, build, test, package checks
pnpm use-react 18      # switch the workspace to React 18 (pnpm use-react 19 to go back)
pnpm playground        # Vite gallery, survey screens, master screens (with a fake backend)
pnpm smoke             # Next 16 build importing every entry point
pnpm changeset         # describe a change for the next release
```

## Release

### Pre-releases (`next`)

`.github/workflows/release-next.yml` publishes from the `next` branch under the npm tag `next`, so apps on `latest` are not affected.

The branch is already in pre-release mode (`.changeset/pre.json`, entered with `pnpm changeset pre enter next`), and `"baseBranch"` in `.changeset/config.json` is `next`; versions become `1.0.0-next.N`.

Each change adds a changeset (`pnpm changeset`). On a push to `next` the workflow opens a "version packages" pull request; merging it runs `pnpm verify`, the Next smoke build and `changeset publish`, then pushes the tags and creates the GitHub releases. The workflow refuses to run unless `.changeset/pre.json` has the tag `next`.

npm access: the first publish needs an `NPM_TOKEN` secret (a granular token that can publish to `@mbc-cqrs-serverless`), because trusted publishing can only be set up for a package that exists. Afterwards, add a trusted publisher for each package on npmjs.com (this repository, workflow `release-next.yml`) and delete the secret.

### Stable release

```bash
pnpm changeset pre exit
pnpm run version-packages   # applies the pending changesets (the four packages share one version)
pnpm release                # verify + Next smoke build, then changeset publish
```

Each package also builds itself before `pack`/`publish` (`prepack`), so an empty package cannot be published.
