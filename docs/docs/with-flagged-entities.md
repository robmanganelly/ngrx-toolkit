---
title: withFlaggedEntities()
---

```typescript
import { withFlaggedEntities } from '@ngrx-toolkit/core';
```

`withFlaggedEntities` is a scaffold for a future Signal Store feature. The public API has not been decided, and the current export is a no-op: composing it adds no state, props, or methods.

The problem it is reserved for is per-entity flags on an entity collection (such as enabled, changed, selected, or dirty) without each store declaring that flag state by hand. Nothing here is usable yet.

Open questions and notes on how `withEntities` is built are in `libs/ngrx-toolkit/src/lib/flagged-entities/DESIGN.md` in this repository.
