---
custom_edit_url: null
pagination_prev: null
pagination_next: null
title: Performance Tuning
sidebar_position: 6
description: Tune scheduling inserts, completion batching, polling, and consumer concurrency for your Outbox workload.
---

# Performance Tuning

Start with a workload that reflects your real transaction size, handler latency, key distribution, and retention policy. Record committed inserts/s, successful completions/s, backlog, and p99 processing latency. Change one setting at a time and compare runs of the same duration after warm-up. The [PostgreSQL benchmark](postgresql-benchmark.md) shows how these measurements fit together.

## Batch inserts when scheduling multiple events

If a business transaction produces several events, use [`scheduleMany()`](scheduling.md#batch-scheduling)
to group JDBC or MongoDB inserts. Start with the [default of 256 records per insert batch](configuration.md#scheduling-batch-size).
Measure transaction duration and memory use with representative payload sizes and handler counts.

Outbox builds all delivery records for the call in memory before the first insert. Lowering
`scheduling.batch-size` reduces the number of records sent to the database at once. To limit
the number of records built at once, pass smaller lists to `scheduleMany()`. Keep those calls
inside the same transaction when the entire operation must commit or roll back together.

## Batch completion writes when commits are the bottleneck

[Completion batching](database.md#completion-batching) is **disabled by default** in 2.0. Enable it with JDBC when many keys finish at the same time and completion commits are a bottleneck.

```yaml
namastack:
  outbox:
    completion-batching:
      enabled: true
```

The default batch collects up to 1,024 completions and waits up to 1 ms after the first one arrives. Completions from different keys can share a transaction. Each key worker waits for the commit before it advances to the next record for that key.

Compare throughput and tail latency against direct completion. A busy workload with many active keys gives the writer more chances to fill a batch. At low traffic, a completion can wait for the collection window and still be written on its own.

## Tune polling for pickup latency and key skew

- **Records wait on an idle consumer.** Shorten the [fixed polling interval](polling.md#fixed-polling) if PostgreSQL has capacity for more queries. Try [adaptive polling](polling.md#adaptive-polling) when traffic has long idle periods.
- **A poll leaves capacity idle.** Try increasing `polling.batch-size`. It controls how many keys a poll can select in batch mode. Watch poll query time and executor waits as the batch grows.
- **Slow keys hold up the next poll.** Try [continuous dispatch](polling.md#continuous-dispatch). It refills freed slots while other keys are still running. Include realistic downstream delays and retries in the test.

## Size concurrency for the database and downstream services

Test a bounded [virtual-thread executor](virtual-threads.md#configuration) for handlers that block on I/O. Raise concurrency while throughput improves and connection pool waits and downstream latency stay within budget. When adding consumer instances, count the combined database connections across replicas.

## Check a growing backlog in PostgreSQL

Track [pending volume and age](observability.md#gauge-metrics). If they keep rising after warm-up, check whether the bottleneck is handler time, key selection, or database commits. Inspect query plans at a representative backlog size and apply the [JDBC indexes shipped with 2.0](../migrations/2-0-0.md#database) when upgrading. Include checkpoints and autovacuum activity in longer tests, especially with [delete-on-complete](configuration.md).
