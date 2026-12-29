# Legacy account migration and identity binding

Status: migration foundation implemented; no legacy account rows have been imported or linked yet.

## Confirmed source paths

The legacy repository contains at least two distinct credential paths. They must not be collapsed into one identity namespace.

### Db_Membership / Tank.Flash membership path

- `Tank.Flash/Web.config` maps the `membershipDb` connection key to the `Db_Membership` catalog.
- `Bussiness.MemberShipBussiness` constructs `Sql_DbObject("AppConfig", "membershipDb")`.
- `Tank.Flash/checkuser.ashx.cs` instantiates `MemberShipBussiness` and checks the supplied credentials first against `SiteTitle`, then against the `GameAdmin` application name.
- The business class calls stored procedures including `Check_User`, `Mem_Users_CreateUser`, `Mem_UserInfo_SearchName`, and membership administration/point procedures.

This is evidence of a membership-provider credential path. It does not by itself establish the full membership table layout, the password hash format, or how a membership user maps to a game player ID.

### Launcher Mem_Account path

- `Source Launcher/api/login.php` validates the submitted username against `Mem_Account.Email`.
- The inspected PHP path compares `Mem_Account.Password` with uppercase MD5 of the submitted password.

This is a separate launcher credential path. It is not proof that `Mem_Account` rows are identical to `Db_Membership` membership users or to `Project_Player34` player rows.

## New-system implementation

Migration `0004_legacy_account_links` adds `legacy_account_links` with:

- a namespace plus legacy subject ID, so IDs from different databases or server scopes cannot be confused;
- a required link to an existing new-system account;
- an explicit verification method and verification timestamp;
- uniqueness preventing one legacy identity from being attached to multiple new accounts, and preventing one new account from receiving multiple identities from the same namespace;
- a restrictive account foreign key, so deleting a new account cannot silently erase its legacy identity history.

The table deliberately stores no legacy password, plaintext password, legacy password hash, or reusable credential. Username equality alone is not a verification method.

Supported verification methods are `legacy_password`, `one_time_token`, `admin_review`, and `verified_data_migration`. These values identify the verification route; they do not claim that a verifier for each route is already deployed.

## Import and cutover gates

Do not enable automatic legacy-account linking or game launch until all of the following are satisfied:

1. Obtain a verified, read-only export from the actual `Db_Membership` and launcher `Mem_Account` sources, with source database, extraction time, row counts, and checksums recorded.
2. Recover the authoritative membership procedure definitions and confirm the actual password encoding/validation semantics. Do not infer them from the procedure names or from the separate launcher MD5 path.
3. Trace the relationship between membership identity, launcher account identity, and per-server `Project_Player34` player IDs. Preserve source namespace and server scope.
4. Produce a dry-run report for duplicate usernames, duplicate emails, missing player rows, conflicting IDs, orphan characters, and ambiguous one-to-many relationships.
5. Verify ownership using a successful legacy credential check, a one-time migration token, or a documented manual review. Never bind accounts solely because usernames or emails match.
6. Migrate verified links and character data transactionally, retain an audit trail, and reconcile source/destination counts.
7. Validate password re-hash-on-login or mandatory reset behavior. Do not copy an old hash into the new `scrypt` password field unless its scheme and verification implementation are explicitly supported.

## Current classification

- Confirmed: the two credential paths above exist in the checked-in source.
- Confirmed: the new SQLite schema can store a verified, namespace-scoped legacy identity link with uniqueness and foreign-key protection.
- Unknown: the exact production contents of the legacy membership and launcher account stores, authoritative password formats, and the mapping from those identities to game-player IDs.
- Not implemented: live legacy database connection, export importer, credential verifier, conflict-resolution UI, account linking endpoint, or actual account/character import.

The game launch feature flag must remain disabled until the identity and ticket gates are completed.
