import {
  EmptyFeatureResult,
  SignalStoreFeature,
  signalStoreFeature,
  withState,
} from '@ngrx/signals';

/**
 * Placeholder for a Signal Store feature that would track per-entity flags
 * on a collection created by `withEntities` from `@ngrx/signals/entities`.
 *
 * TODO: The public API is not decided. This signature is not a proposal.
 * The function is a no-op scaffold: it adds no state, props, methods, or
 * flag behavior.
 *
 * @experimental
 */
export function withFlaggedEntities(): SignalStoreFeature<
  EmptyFeatureResult,
  EmptyFeatureResult
> {
  // TODO: replace this empty feature once the flag API is decided.
  return signalStoreFeature(withState({}));
}
