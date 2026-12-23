# Project Overview

## Confirmed
- Repository: KaraChicken/DDTank41
- Repository description: Full Source DDTank Version 41
- Working source branch: Re-DDT
- Baseline commit: 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

## Project structure
The repository is a multi-application codebase rather than a single web application. It includes .NET Framework server/service projects, ASP.NET request/admin sites, an ActionScript Flash client, a PHP launcher API, supporting libraries, and SQL Server backup artifacts.

## Key knowledge documents
- [Architecture discovery](ARCHITECTURE.md)
- [Special findings](SPECIAL_FINDINGS.md)
- [Directory structure](DIRECTORY_STRUCTURE.md)
- [Runtime bootstrap and initial service topology](../03_MODULES/RUNTIME_BOOTSTRAP.md)
- [Server peer lifecycle](../03_MODULES/SERVER_PEER_LIFECYCLE.md)
- [Custom TCP transport](../03_MODULES/PROTOCOL_TRANSPORT.md)
- [Packet handler catalogue](../03_MODULES/PACKET_CATALOG.md)
- [Flash client login flow](../03_MODULES/CLIENT_LOGIN_FLOW.md)
- [Module index](../03_MODULES/MODULE_INDEX.md)

## Current architecture understanding
Road.Service hosts the primary Game.Server runtime. Center.Service hosts Center.Server. Fighting.Service hosts Fighting.Server. These are distinct executable processes with separate startup paths and configured listeners. Game.Server connects to Center through a custom packet connector and to Fighting through a configured battle connector. Center additionally exposes WCF endpoints. The Flash client connects to Game TCP after a separate Tank.Request pre-login flow. See the linked module documents for source evidence and caveats.

## Current gaps
- The declared Flash main application source `Source Flash.as` is missing from the scanned repository tree.
- The SQL authentication stored procedures are not available as tracked text; only database backup artifacts are present.
- The launcher/site flow that supplies Flash RSA keys and login payload fields remains untraced.
- Full packet payload schemas and database persistence flows remain incomplete.

Do not infer runtime details from project names or solution membership alone.
