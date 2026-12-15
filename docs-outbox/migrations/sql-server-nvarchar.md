---
title: SQL Server query performance
sidebar_label: SQL Server Unicode columns
description: Migrate existing SQL Server outbox tables to Unicode columns so queries can use their indexes efficiently.
---

# Migrate SQL Server outbox columns to NVARCHAR

New SQL Server installations use `NVARCHAR` for the indexed text columns listed below. Existing installations can upgrade Namastack Outbox with their current schema and apply this optional migration during a maintenance window.

## Why migrate?

With the default Microsoft JDBC driver setting, `sendStringParametersAsUnicode=true`, string parameters arrive as `NVARCHAR`. When a query compares one of these parameters with an indexed `VARCHAR` column, SQL Server can implicitly convert the column under SQL collations such as `SQL_Latin1_General_CP1_CI_AS`. That can turn an index seek into a scan and increase the cost of polling, loading records by key, and updating records by ID. The same type mismatch affects instance and partition lookups. [Issue #628](https://github.com/namastack/namastack-outbox/issues/628) includes measurements from a table with 700,000 records.

Keep `sendStringParametersAsUnicode=true`. With it set to `false`, the driver can lose characters when sending payload and context values as non-Unicode strings. [Microsoft JDBC connection properties](https://learn.microsoft.com/en-us/sql/connect/jdbc/setting-the-connection-properties?view=sql-server-ver17#sendstringparametersasunicode)

## Apply the migration

The migration changes these columns and preserves their nullability.

| Table | Columns |
| --- | --- |
| `outbox_record` | `id NVARCHAR(255)`, `status NVARCHAR(20)`, `record_key NVARCHAR(255)` |
| `outbox_instance` | `instance_id NVARCHAR(255)`, `status NVARCHAR(50)` |
| `outbox_partition` | `instance_id NVARCHAR(255) NULL` |

1. Review the [SQL Server migration script](https://github.com/namastack/namastack-outbox/blob/main/docs/migrations/sqlserver-outbox-nvarchar.sql). It targets the standard tables in `dbo` with the indexes shipped by Namastack. If you use custom names, schemas, collations, or dependent indexes and constraints, adapt the script to preserve them.
2. Run the script against a representative copy of your database. The script changes existing rows and rebuilds the affected indexes and primary keys in one transaction. Measure runtime and transaction log growth before choosing a maintenance window. [SQL Server ALTER TABLE](https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-table-transact-sql#locks-and-alter-table)
3. Stop all application instances and other processes that write to the outbox tables. Run the script against the application database, then restart the applications after it commits.
4. Verify that pending records still process and that payload and context values containing Unicode characters round-trip. Compare actual execution plans or logical reads for polling, loading by key, and updating by ID under representative load.
