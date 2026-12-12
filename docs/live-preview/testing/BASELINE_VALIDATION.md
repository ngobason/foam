# Baseline validation

Validation ran on 2026-12-10 against upstream application source at `672919d4f3a0043b76ceae94c1cb3ae7828fa06d` on `feat/live-preview`. The application source, manifests, and lockfile match that commit.

## Environment

- Windows PowerShell in `D:\DACN\foam`. Repository development pin is Node 22. The active local Node reports `v24.21.0`, which satisfies the declared `>=22` engine.
- `yarn.cmd --version` reports `1.22.22`. PowerShell's script policy blocks the `yarn.ps1` launcher. Use the CMD launcher with the existing policy.
- Git for Windows Bash 5.3.15 and its `rm.exe` and `touch.exe` are present. The WSL probe returned `Wsl/E_ACCESSDENIED`. No `nvm`, `fnm`, `volta`, or `nvs` command was discovered on PATH, so validation uses Node 24.
- Installed TypeScript is 5.9.3, the test runner reports Vitest 3.2.7, and the build reports Lerna 8.2.4. Git reports `core.autocrlf=true`. `git ls-files --eol` shows `i/lf w/crlf` for `generate-link-references.test.ts` and `update-wikilinks.spec.ts`.

## Execution record

| Command | Exit | Observation |
| --- | --- | --- |
| `yarn.cmd install --frozen-lockfile` | 1 | Yarn could not create a directory in the user-profile cache (`EPERM`). |
| `yarn.cmd install --frozen-lockfile --cache-folder .agent/yarn-cache` | 1 | The workspace-local cache resolved the write restriction. The sandbox blocked registry connections (`EACCES`). |
| Same workspace-cache install with approved network access | 0 | Installed the locked dependencies in 162.28 s after network retries. Yarn also ran the existing `husky` prepare step. |
| `yarn.cmd build` | 0 | Lerna reported success for all six projects in 19.62 s. The Nx daemon kept the command session open. After stopping the workspace daemon, the session reported exit 0. |
| `$env:NX_DAEMON = 'false'; $env:NX_SKIP_NX_CACHE = 'true'; yarn.cmd build` | 0 | A fresh build without the daemon or cache reported success for all six projects in 11.73 s, including Core portability and both host bundles. |
| `yarn.cmd workspace foam-vscode compile` | 0 | Extension TypeScript compilation completed in 20.42 s. |
| `yarn.cmd workspace @foam/core test:unit` | 1 | 1,577 passed, 24 failed, 1 skipped across 70 files. All failures came from `src/lint/generate-link-references.test.ts`. |
| `yarn.cmd workspace foam-vscode test:unit` | 0 | 401 passed, 2 skipped across 28 files. Prepended `C:\Program Files\Git\usr\bin` to the process PATH to supply `rm` and `touch`. This run did not discover the marked specs on Windows. |
| From `packages/foam-vscode`, `..\..\node_modules\.bin\vitest.cmd run --config ../../.agent/vitest-vscode-windows.mts` | 1 | Supplementary run of 39 marked upstream specs. 470 passed, 29 failed, 4 skipped, 1 todo. 32 files passed, 6 failed, 1 skipped. |

Install warnings covered unmet peer declarations for Vite, Lit, and the Agent Loop SDK dependencies, plus Yarn's private-workspace warning. Build stderr included `NO_COLOR`/`FORCE_COLOR` and Node `[DEP0180]` warnings. The marked specs emitted `[DEP0147]` and mock file-operation messages. The build produced `out/bundles/extension-node.js`, `out/bundles/extension-web.js`, and `static/dataviz/{index.html,main.js,main.css}` under `packages/foam-vscode/`. The archive and clean-profile install were outside this run.

## Failure analysis

- **Core link-reference tests.** Assertions show LF/CRLF differences and misplaced generated definitions. The test's `textForNote` joins with OS `EOL`, and the generator splits the input on its supplied EOL. This establishes EOL sensitivity on this Windows baseline. A Node 22 Linux control run is still needed to establish which failures reproduce there. Keep a real CRLF fixture for the editor's save-hook tests.
- **Extension spec discovery.** `vitest.config.mts` builds includes with Windows `path.relative()` and then prefixes `src/`. The supplementary `.agent/vitest-vscode-windows.mts` config imports the upstream config, discovers the same markers, normalizes separators to `/`, and limits the run to those specs. No upstream config or test was edited. Record the supplementary run separately from the standard script.
- **Marked extension specs.** Six Restricted Mode note-factory cases failed at symlink creation with `EPERM`. One cache case failed at `chmod` with `ENOENT`. The remaining failures were in wikilink preview navigation (12), Notes Explorer (6), link completion (2), and document navigation (2). Several assertions expose backslashes where URLs or relative paths expected `/`. The remaining assertion causes need targeted verification. Use a Node 22 Linux baseline and a Windows environment with supported symlink permissions to distinguish OS, permissions, and product defects before opening any scoped fixes.

The tests exercised upstream code before Live Preview implementation. Real editor E2E/UI, benchmarks, VSIX installation, and hosted deployment did not run. Local command transcripts are in the ignored `.agent/baseline-*.log` files. See [Upstream analysis](../UPSTREAM_ANALYSIS.md) for the static source evidence.
