# Current State

## Status
Phase 3 — Special findings documented; initial runtime bootstrap analysis completed. Deeper inter-service and client protocol tracing is in progress.

## Source baseline
- Repository: KaraChicken/DDTank41
- Branch: Re-DDT
- Commit: 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

## Completed
- Retrieved recursive Git Tree; tree was not truncated.
- Indexed all 15,125 tracked files and 2,301 directories.
- Counted 95 distinct file extensions.
- Generated FILE_INDEX.json and SCAN_MANIFEST.json.
- Inspected DDTank 3.0.sln and Request.sln.
- Inspected 19 .csproj files, including the backup GameAdmin project.
- Confirmed ActionScript project metadata for Source Flash.
- Confirmed Composer metadata for Source Launcher/api.
- Extracted an initial build-time ProjectReference map.
- Added SPECIAL_FINDINGS.md covering distributed web surfaces, Flash/resource coupling, launcher API, database artifacts, configuration drift, exposed secrets, and dynamic script compilation.
- Traced Road.Service, Center.Service, and Fighting.Service command-line entry points and startup actions.
- Traced GameServer, CenterServer, and FightServer startup sequences at source level.
- Identified configured listener/WCF ports and initial Game↔Center and Game↔Fighting packet connector responsibilities.

## Not yet completed
- Full runtime node registration and connection direction.
- Packet framing, encryption, RSA handshake, and protocol catalogue.
- Flash login/request lifecycle through Tank.Request and Center/Game services.
- Full ActionScript symbol and resource dependency inventory.
- PHP API route/controller analysis.
- Database schema extraction and backup restore/compatibility validation.
- Complete static call graph and cross-language data flow.
- Build/test execution.

## Current findings and caveats
- The documented ports are repository configuration values, not verified live deployment values.
- GameServerConfig performs a database lookup for server metadata during configuration construction.
- Script recompilation and event registration are startup dependencies.
- Checked-in configuration contains sensitive values; do not reproduce them in knowledge documents. Treat any real committed secrets as exposed and rotate them.

## Next step
Trace Game.Server BattleMgr/ServerMgr, Fighting.Server registration, Center.Server ServerMgr/ServerClient, and Game.Base connector/socket/packet primitives. Then connect this server-side protocol map to the Flash client and Tank.Request login flow.
