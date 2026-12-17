---
custom_edit_url: null
pagination_prev: null
pagination_next: null
title: Record Scheduling
description: Schedule events immediately, delay the first attempt with notBefore, or write a batch with scheduleMany. Learn how ordering affects delivery.
sidebar_position: 2
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Record Scheduling

## Outbox Service API

Use `outbox.schedule(payload)` for a single event. To [delay the first attempt](#delayed-processing),
pass a key and a `notBefore` time. Use [`outbox.scheduleMany(payloads)`](#batch-scheduling) for a
list of events. Passing a list to `schedule()` treats the list itself as one payload.

Every `schedule()` call and every non-empty `scheduleMany()` call requires an active Spring-managed transaction on the calling thread.
Calls without one throw `IllegalStateException` before collecting context or persisting records.
Place both the business write and scheduling call inside a proxied `@Transactional` method or a
`TransactionTemplate` callback. Calling a `@Transactional` method from another method on the same
instance does not activate Spring's transaction proxy.

With multiple transaction managers, select the one that manages the outbox's database and your
business data. The active-transaction check does not verify that both use the same resource.

<Tabs>
<TabItem value="kotlin" label="Kotlin">

```kotlin
@Service
class OrderService(
    private val outbox: Outbox,
    private val orderRepository: OrderRepository
) {
    @Transactional
    fun createOrder(command: CreateOrderCommand) {
        val order = Order.create(command)
        orderRepository.save(order)
        // Schedule record with explicit key
        outbox.schedule(
            payload = OrderCreatedRecord(order.id, order.customerId),
            key = "order-${order.id}"  // Groups records for ordered processing
        )
    }
    @Transactional
    fun updateOrder(orderId: String) {
        // Schedule record with auto-generated UUID key
        outbox.schedule(payload = OrderUpdatedRecord(orderId))
    }
}
```

</TabItem>
<TabItem value="java" label="Java">

```java
@Service
public class OrderService {
    private final Outbox outbox;
    private final OrderRepository orderRepository;

    public OrderService(Outbox outbox, OrderRepository orderRepository) {
        this.outbox = outbox;
        this.orderRepository = orderRepository;
    }

    @Transactional
    public void createOrder(CreateOrderCommand command) {
        Order order = Order.create(command);
        orderRepository.save(order);
        // Schedule record with explicit key
        outbox.schedule(
            new OrderCreatedRecord(order.getId(), order.getCustomerId()),
            "order-" + order.getId()  // Groups records for ordered processing
        );
    }
    @Transactional
    public void updateOrder(String orderId) {
        // Schedule record with auto-generated UUID key
        outbox.schedule(new OrderUpdatedRecord(orderId));
    }
}
```

</TabItem>
</Tabs>

### Delayed Processing

Since 2.1.0, `outbox.schedule(payload, key, notBefore)` lets you store a record in the current
transaction and defer its first delivery attempt. Pass a `java.time.Instant` as the earliest
time the handler may run. The delay survives a restart after commit. Rolling back the transaction
discards both the business change and the record.

Suppose a user requests a temporary preview for a pull request. The application stores the
request and schedules creation, deletion at or after `expiresAt`, and an expiry notice.
The owner should receive a notice only after deletion. All three commands use the preview ID
as their key and run in the same [processing group](processing-groups.md).

<Tabs>
<TabItem value="kotlin" label="Kotlin">

```kotlin
@Transactional
fun request(previewId: String, ownerEmail: String, expiresAt: Instant) {
    jdbc.update(
        "INSERT INTO preview_request (id, owner_email, expires_at) VALUES (?, ?, ?)",
        previewId, ownerEmail, expiresAt
    )

    outbox.schedule(CreatePreview(previewId), key = previewId)
    outbox.schedule(DeletePreview(previewId), key = previewId, notBefore = expiresAt)
    outbox.schedule(SendExpiryNotice(previewId, ownerEmail), key = previewId)
}
```

</TabItem>
<TabItem value="java" label="Java">

```java
@Transactional
public void request(String previewId, String ownerEmail, Instant expiresAt) {
    jdbc.update(
        "INSERT INTO preview_request (id, owner_email, expires_at) VALUES (?, ?, ?)",
        previewId, ownerEmail, expiresAt
    );

    outbox.schedule(new CreatePreview(previewId), previewId);
    outbox.schedule(new DeletePreview(previewId), previewId, expiresAt);
    outbox.schedule(new SendExpiryNotice(previewId, ownerEmail), previewId);
}
```

</TabItem>
</Tabs>

Only the deletion has a delay. Whether the notice waits for it depends on
`namastack.outbox.processing.stop-on-first-failure`.

| Setting | What happens before the preview expires |
|---------|-----------------------------------------|
| `true` (default) | The notice waits behind the delayed deletion even though it has no delay of its own. |
| `false` | The worker can skip the pending deletion and send the notice while the preview is still active. |

The same rules apply if you schedule the notice in a later transaction. Other preview IDs
can progress independently. Giving the deletion a separate key would also
let it run while creation is still being retried. If the preview needs a full 24 hours from
successful creation, schedule deletion when creation succeeds.

The [runnable example](https://github.com/namastack/namastack-outbox/tree/c2e4a88602a7bce1d9d2ec7dc39a4519e4d5f869/namastack-outbox-examples/namastack-outbox-example-delayed-processing)
uses H2 and two previews with different expiry times. Run it with both settings to compare
the order of the handler calls.

#### When a record becomes due

Outbox keeps `createdAt` for [ordering](guarantees.md#ordering-per-key) and stores the earliest
attempt time in the existing `nextRetryAt` field. No schema change is required.

- A future time rounds up to the first whole second at or after `notBefore`. For example,
  `10:00:00.250Z` becomes `10:00:01Z`. The rounded time must fit your database's timestamp range.
- A time at or before record creation makes the record eligible as soon as the transaction commits.
- Polling, worker availability, and earlier records can delay delivery further. Waiting consumes
  no retry attempts. After a failure, the [retry policy](retry.md) sets the next attempt time.

Both delayed overloads require an explicit key. To include [additional context](context-propagation.md#manual-context-override),
use `schedule(payload, key, additionalContext, notBefore)`. Outbox captures context when you schedule
the record. Neither `scheduleMany()` nor `@OutboxEvent` accepts `notBefore`.

### Batch Scheduling

Since 2.1.0, `scheduleMany()` lets you schedule multiple events in one transaction. For independent
events, pass just the list. Each payload gets its own generated UUID key. For ordered processing,
provide a key selector. Outbox calls it once per payload and generates a UUID for any `null` result.

The following methods show how to group order updates by order ID and schedule independent audit
events. Both methods belong to a Spring service with an injected `Outbox`.

<Tabs>
<TabItem value="kotlin" label="Kotlin">

```kotlin
@Transactional
fun scheduleUpdates(events: List<OrderUpdatedRecord>) {
    outbox.scheduleMany(events) { event -> "order-${event.orderId}" }
}

@Transactional
fun scheduleAuditEvents(events: List<AuditEvent>) {
    outbox.scheduleMany(events)
}
```

</TabItem>
<TabItem value="java" label="Java">

```java
@Transactional
public void scheduleUpdates(List<OrderUpdatedRecord> events) {
    outbox.scheduleMany(events, event -> "order-" + event.orderId());
}

@Transactional
public void scheduleAuditEvents(List<AuditEvent> events) {
    outbox.scheduleMany(events);
}
```

</TabItem>
</Tabs>

Outbox collects [global context](context-propagation.md) and resolves handlers for each payload.
Each matching handler gets a separate record. All records for one payload share its business key.
If you need to supply additional context per event, use the `schedule()` overload that accepts a context map.

JDBC and MongoDB split the records into [insert batches](configuration.md#scheduling-batch-size).
For example, 150 events with two matching handlers each produce 300 records. At the default batch
size, Outbox writes 256 records and then 44. Both writes participate in the business transaction.
Rolling it back discards both batches. An empty list returns immediately, even outside a transaction.

### Processing Groups

:::info Available since 2.0.0
Processing groups are available since version 2.0.0.
:::

Both `schedule()` and the `scheduleMany()` key selector use business keys. When
[Processing Groups](processing-groups.md) are enabled, each delivery belongs to its handler's group.
Records for the same payload share the business key (including an auto-generated one), payload,
context, and creation timestamp.

### Record Lifecycle

Records go through the following states:

- **NEW**: Freshly scheduled, waiting for processing
- **COMPLETED**: This delivery completed through its handler or a successful `COMPLETE` fallback
- **FAILED**: Processing ended permanently after retry and fallback handling; requires manual intervention

---

## OutboxEventMulticaster

The `OutboxEventMulticaster` provides seamless integration with Spring's event system. It automatically intercepts and persists events annotated with `@OutboxEvent` directly to the outbox table, allowing you to use Spring's native `ApplicationEventPublisher` while getting outbox benefits.

### How It Works

```mermaid
graph TB
    A["publishEvent(event)"] --> B["OutboxEventMulticaster"]
    B --> C{Check OutboxEvent<br/>Annotation}
    C -->|Present| D["Serialize & Store"]
    C -->|Not Present| E["Normal Event Flow"]
    D --> F["Outbox Table"]
    E --> G["Event Listeners"]
    D -->|if publish-after-save=true| G
```

### @OutboxEvent Annotation

Mark your events with `@OutboxEvent` to enable automatic outbox persistence:

<Tabs>
<TabItem value="kotlin" label="Kotlin">

```kotlin
@OutboxEvent(key = "#this.orderId")  // SpEL expression for key resolution
data class OrderCreatedEvent(
    val orderId: String,
    val customerId: String,
    val amount: BigDecimal
)
```

</TabItem>
<TabItem value="java" label="Java">

```java
@OutboxEvent(key = "#this.orderId")  // SpEL expression for key resolution
public class OrderCreatedEvent {
    private String orderId;
    private String customerId;
    private BigDecimal amount;
    // constructor, getters, setters...
}
```

</TabItem>
</Tabs>

#### SpEL Key Resolution

The `key` parameter supports Spring Expression Language (SpEL) for dynamic key extraction:

| Expression           | Description                        | Example               |
|----------------------|------------------------------------|-----------------------|
| `#root.fieldName`    | Access root object property        | `#root.orderId`       |
| `fieldName`          | Access root object property        | `customerId`          |
| `#root.getId()`      | Call method on root object         | `#root.getOrderId()`  |
| `#root.nested.field` | Access nested properties           | `#root.order.id`      |
| `#root.toString()`   | Convert to string                  | `#root.id.toString()` |

<Tabs>
<TabItem value="simple" label="Simple Property">

```kotlin
@OutboxEvent(key = "#this.orderId")
data class OrderEvent(val orderId: String)
```

</TabItem>
<TabItem value="method" label="Method Call">

```kotlin
@OutboxEvent(key = "#this.getAggregateId()")
data class DomainEvent(val id: UUID) {
    fun getAggregateId() = id.toString()
}
```

</TabItem>
<TabItem value="nested" label="Nested Property">

```kotlin
@OutboxEvent(key = "#this.order.id")
data class OrderConfirmedEvent(val order: Order)
```

</TabItem>
</Tabs>

### Configuration

The multicaster can be configured to control event publishing behavior:

```yaml
namastack:
  outbox:
    multicaster:
      enabled: true  # Enable/disable automatic interception (default: true)
      publish-after-save: true  # Also forward to other listeners in same transaction (default: true)
```

| Configuration         | Value            | Effect                                                       |
|-----------------------|------------------|--------------------------------------------------------------|
| `multicaster.enabled` | `true` (default) | @OutboxEvent annotations are intercepted and stored          |
| `multicaster.enabled` | `false`          | OutboxEventMulticaster is disabled, events flow normally     |
| `publish-after-save`  | `true` (default) | Events also published to other listeners in same transaction |
| `publish-after-save`  | `false`          | Events only stored to outbox, not published to listeners     |

### Usage Example

<Tabs>
<TabItem value="kotlin" label="Kotlin">

```kotlin
@Service
class OrderService(
    private val orderRepository: OrderRepository,
    private val eventPublisher: ApplicationEventPublisher
) {
    @Transactional
    fun createOrder(command: CreateOrderCommand) {
        val order = Order.create(command)
        orderRepository.save(order)
        // Automatically saved to outbox + published to listeners
        eventPublisher.publishEvent(
            OrderCreatedEvent(order.id, order.customerId, order.amount)
        )
    }
}
```

</TabItem>
<TabItem value="java" label="Java">

```java
@Service
public class OrderService {
    private final OrderRepository orderRepository;
    private final ApplicationEventPublisher eventPublisher;

    public OrderService(OrderRepository orderRepository, 
                       ApplicationEventPublisher eventPublisher) {
        this.orderRepository = orderRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public void createOrder(CreateOrderCommand command) {
        Order order = Order.create(command);
        orderRepository.save(order);
        // Automatically saved to outbox + published to listeners
        eventPublisher.publishEvent(
            new OrderCreatedEvent(order.getId(), order.getCustomerId(), order.getAmount())
        );
    }
}
```

</TabItem>
</Tabs>

### @OutboxEvent with Context

When using `@OutboxEvent` with `ApplicationEventPublisher`, you can define context using SpEL expressions:

<Tabs>
<TabItem value="kotlin" label="Kotlin">

```kotlin
@OutboxEvent(
    key = "#this.orderId",
    context = [
        OutboxContextEntry(key = "customerId", value = "#this.customerId"),
        OutboxContextEntry(key = "region", value = "#this.region"),
        OutboxContextEntry(key = "priority", value = "#this.priority")
    ]
)
data class OrderCreatedEvent(
    val orderId: String,
    val customerId: String,
    val region: String,
    val priority: String
)
```

</TabItem>
<TabItem value="java" label="Java">

```java
@OutboxEvent(
    key = "#this.orderId",
    context = {
        @OutboxContextEntry(key = "customerId", value = "#this.customerId"),
        @OutboxContextEntry(key = "region", value = "#this.region"),
        @OutboxContextEntry(key = "priority", value = "#this.priority")
    }
)
public class OrderCreatedEvent {
    private String orderId;
    private String customerId;
    private String region;
    private String priority;
    // constructor, getters...
}
```

</TabItem>
</Tabs>

Context from `@OutboxEvent` annotations is merged with context from registered `OutboxContextProvider` beans.
