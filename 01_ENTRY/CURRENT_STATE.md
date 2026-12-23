# Current State

## Status
Phase 3 — Special findings documented; initial runtime and custom TCP protocol analysis completed. Peer authentication and client login tracing are in progress.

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
- Added SPECIAL_FINDINGS.md covering distributed web surfaces, Flash/resource coupling, launcher API, database artifacts, configuration drift, exposed secrets, dynamic script compilation, and protocol/security concerns.
- Traced Road.Service, Center.Service, and Fighting.Service command-line entry points and startup actions.
- Traced GameServer, CenterServer, and FightServer startup sequences.
- Identified Game→Center and Game→Fighting connection directions from connector construction and BattleMgr setup.
- Traced Game.Base TCP listener/client/connector and packet stream processing.
- Documented the 20-byte packet header, framing/resynchronization, RSA login exchange, and packet dispatch domains in PROTOCOL_TRANSPORT.md.
- Identified receive-path checksum validation and peer login shared-key checks as high-priority review items.

## Not yet completed
- Full Center peer registration and server-state lifecycle.
- Complete Game↔Fighting registration, room mapping, reconnection, and result lifecycle.
- Repository-wide audit of Encryted/setKey/SetFsm call sites.
- Complete packet code catalogue and serialization schemas.
- Flash login/request lifecycle through Tank.Request and Center/Game services.
- Full ActionScript symbol and resource dependency inventory.
- PHP API route/controller analysis.
- Database schema extraction and backup restore/compatibility validation.
- Complete static call graph and cross-language data flow.
- Build/test execution.

## Current findings and caveats
- Documented ports are repository configuration values, not verified live deployment values.
- GameServerConfig performs a database lookup for server metadata during configuration construction.
- Script recompilation and event registration are startup dependencies.
- The inspected custom TCP receive path does not visibly verify the packet checksum.
- The inspected Center/Fighting peer login handlers do not visibly validate the shared-key/name field; surrounding controls remain to be audited.
- Checked-in configuration contains sensitive values; do not reproduce them in knowledge documents. Treat any real committed secrets as exposed and rotate them.

## Next step
Trace Center.Server ServerClient packet dispatch and server-state lifecycle, then Game.Server LoginServerConnector handlers and Fighting.Server room/game mapping. Audit all encryption-state call sites and connect the server-side login protocol to ActionScript and Tank.Request.
