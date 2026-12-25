# C# 7.3 compatibility verification — DDT-For-JS

## Scope and source identity

- Repository: `KaraChicken/DDTank41`
- Branch: `DDT-For-JS`
- Branch HEAD at the start of the source-syntax pass: `cee3ae703551e6e58d98c5cf796a75f88d18c90e`
- Verification date: 2026-12-25
- Scope: all tracked `.csproj` files in the DDT-For-JS recursive tree, project language-version declarations, solution membership, and available CI workflow.
- Re-DDT and main were not modified.

## Project inventory and result

The current DDT-For-JS tree contains 19 `.csproj` files. Eighteen are non-backup projects represented by the main application solutions or separate launcher solutions; one is an archived backup project.

After this pass:
- 18/18 non-backup projects explicitly declare `<LangVersion>7.3</LangVersion>`.
- `GameAdmin/Backup/AdminGunny.csproj` remains without LangVersion. It targets .NET Framework 4.0 and is not included by the active `GameAdmin/AdminGunny.sln`; it is treated as an archived backup project, not an active build target.
- Three active launcher project files were corrected in this pass:
  - `Source Launcher/Gun321.Client.csproj`: Preview → 7.3.
  - `Source Launcher/GunDaiVietLauncher/GunDaiVietLauncher.csproj`: explicit 7.3 added.
  - `Source Launcher/ZGunLauncher/ZGunLauncher.csproj`: explicit 7.3 added.
- All 19 project files were re-fetched from the branch after the changes; the language-version declarations above were verified from the returned file contents.

The active projects include legacy targets as low as .NET Framework 4.0. C# language-version compatibility and framework API availability are separate concerns: pinning C# 7.3 does not make APIs newer than the target framework available.

## Solution coverage

- `DDTank 3.0.sln`: 11 project entries.
- `Request.sln`: 5 project entries.
- Separate solutions exist for GameAdmin, Road.Flash, Tank.Flash, and the three launcher projects.
- `GameAdmin/Backup/AdminGunny.csproj` is not included in the active GameAdmin solution.

The 18 active project files therefore cannot be validated by building only `DDTank 3.0.sln`; the separate solution surfaces must also be built or otherwise accounted for.

## Source syntax scan status

A full source-level scan for constructs introduced after C# 7.3 has **not** been completed. Candidate syntax families include:
- C# 8 using declarations (`using var`)
- null-coalescing assignment (`??=`)
- switch expressions
- `is not` patterns
- nullable reference type annotations/directives
- async streams (`IAsyncEnumerable`, `await foreach`)
- init-only setters
- target-typed `new`

GitHub code-search probes in this pass returned no usable matches. Empty search results are not evidence that the syntax is absent, and the search interface used here does not provide a reliable branch-pinned whole-tree scan. No syntax-compatibility conclusion is drawn from those probes.

## Build/CI verification status

The only workflow currently present on `DDT-For-JS`, `.github/workflows/deploy-nuxt.yml`, installs Node.js 22.12 and runs `npm run generate` in `Nuxt`; it does not build any C# solution or project.

No Windows/.NET Framework build was executed in this pass. Consequently:
- C# compiler acceptance under LangVersion 7.3 is **not yet verified**.
- NuGet restore and legacy reference resolution are **not yet verified**.
- Debug/Release builds for all active solutions are **not yet verified**.
- Runtime behavior is **not tested**.

Do not describe the C# backend as build-passing or fully C# 7.3 compatible until source scanning and actual compiler builds complete.

## Required next verification steps

1. Run a branch-pinned source scan over all `.cs` files belonging to the 18 active projects; classify every post-7.3 syntax candidate and distinguish inactive/excluded source files.
2. Build on Windows with a Roslyn compiler supporting C# 7.3 and the required .NET Framework targeting packs.
3. Restore and build each active solution, including separate launcher solutions; record exact command, compiler/MSBuild versions, target framework, exit code, and diagnostics.
4. Resolve compile errors without raising LangVersion or changing TargetFramework as an unreviewed workaround.
5. Keep the archived backup project explicitly out of the active build scope unless it is intentionally reactivated.

## Change record

Three project-file-only commits were created on `DDT-For-JS`:
- `72a3399bc00613d813803ebba4f09a15eb2ee5a2`
- `a8d7eb92af7e299ea8952fad61415a86475d83fe`
- `bef9dd5be45a24887ab46c4f2cb8899afaf3f1b5`

Only LangVersion declarations changed. No target framework, package, reference, application logic, database, Re-DDT, or main changes were made.


## First targeted source-syntax findings — confirmed C# 8.0 blockers

### Scope and method

- Source branch: `DDT-For-JS`, pinned to HEAD `cee3ae703551e6e58d98c5cf796a75f88d18c90e` (tree `2ed1a1583e60c22b41de20acbaffc15e56809c7a`).
- Retrieved and inspected 16 branch-pinned C# files: the six largest tracked source files plus ten additional large files across Bussiness, Game.Logic, Game.Server, Tank.Data, Road.Flash, and Source Launcher.
- Used syntax-family candidate scans, then fetched surrounding source lines for each reported using declaration and switch expression. Obvious regex false positives (ordinary method bodies, comments containing “is not”, and dots in comments) were not counted.
- This is a targeted sample, not a complete scan of the 2,458 tracked `.cs` files or of evaluated MSBuild Compile items.

### Confirmed syntax incompatible with C# 7.3

The 26 inspected files contain at least 26 confirmed C# 8.0 syntax occurrences:

**Using declarations — 19 occurrences**
- `Bussiness/PlayerBussiness.cs`: lines 4679, 4761, 4799 (3).
- `Game.Server/GamePlayer.cs`: lines 1544, 2294, 2940, 3254, 3286, 4245, 4689, 4884, 4965, 5110 (10).
- `Game.Server/GameServer.cs`: lines 234, 235 (2).
- `Game.Server/GameUtils/PlayerEquipInventory.cs`: line 577 (1).
- `Game.Server/GameUtils/PlayerActives.cs`: lines 367, 584, 598 (3).

**Switch expressions — 7 occurrences**
- `Game.Server/GamePlayer.cs`: lines 2383, 2773, 3232 (3).
- `Game.Logic/PVEGame.cs`: line 1181 (1).
- `Game.Logic/BaseGame.cs`: lines 1568, 1582, 1602 (3).

These are confirmed C# 8 language constructs, not merely candidate identifiers. The corresponding project files `Bussiness/Bussiness.csproj`, `Game.Server/Game.Server.csproj`, and `Game.Logic/Game.Logic.csproj` explicitly set `LangVersion=7.3` and target `net472`. They are SDK-style projects; the inspected project files do not exclude the listed source files from compilation. Therefore these are confirmed source/project language-version conflicts and expected compiler blockers under C# 7.3.

### Files sampled with no confirmed C# 8+ hit in this scan

- `Bussiness/ProduceBussiness.cs`
- `Game.Logic/Phy/Object/Player.cs`
- `Game.Server/Packets/Packets/AbstractPacketLib.cs`
- `Tank.Data/Tank/Data/ProduceBussiness.cs`
- `Bussiness/ConsortiaBussiness.cs`
- `Tank.Data/Tank/Data/PlayerBussiness.cs`
- `Game.Logic/Living.cs`
- `Road.Flash/Road.Flash/FlashUtils.cs`
- `Source Launcher/Launcher/UserControls/HistoryTopUp.cs`
- `Game.Server/LoginServerConnector.cs`

“No confirmed hit” in this targeted scan is not a proof that the whole file or project is C# 7.3 compatible.

### Severity and remediation direction

- **Confirmed blocker:** C# 8 using declarations and switch expressions occur in projects pinned to C# 7.3.
- **Not yet established:** the complete number of blockers across all active projects; whether further C# 8/9+ constructs exist; actual compiler diagnostics; NuGet restore and framework-reference validity.
- If preserving C# 7.3 is the requirement, rewrite using declarations as traditional `using (...)` statements with equivalent scope/disposal semantics, and rewrite switch expressions as conventional switch statements or equivalent C# 7.3 expressions. Do not raise LangVersion as a workaround.
- No source code was changed in this review pass. No C# build was executed.

### Next steps

1. Continue branch-pinned scanning of the remaining active-project source files, prioritizing all files included by the 18 active projects.
2. Resolve MSBuild Compile item evaluation and conditional exclusions before treating tracked `.cs` count as compilation-unit count.
3. After source findings are catalogued, run actual C# 7.3 compilation with the matching SDK/Roslyn and .NET Framework targeting packs; preserve the compiler diagnostics.
