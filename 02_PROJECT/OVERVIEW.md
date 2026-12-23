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
- [Module index](../03_MODULES/MODULE_INDEX.md)

## Current architecture understanding
Road.Service hosts the primary Game.Server runtime. Center.Service hosts Center.Server. Fighting.Service hosts Fighting.Server. These are distinct executable processes with separate startup paths and configured listeners. Game.Server connects to Center through a custom packet connector; it also has a separate connector path for Fighting. Center additionally exposes WCF endpoints. See RUNTIME_BOOTSTRAP.md for source evidence and caveats.

## Pending investigation
- Full service registration and connection direction.
- Packet framing, encryption, and complete message lifecycle.
- Flash client login/request lifecycle and resource packaging.
- Launcher API routes and client contract.
- Database schema, backup provenance, and compatibility.
- Reproducible build/deployment procedure.

Do not infer runtime details from project names or solution membership alone.
