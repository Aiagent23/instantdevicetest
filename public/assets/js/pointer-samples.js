// Longer gaps indicate separate bursts of movement.
export const movementPauseMs = 100;

export function pointerSamples(event) {
  try {
    const samples = event.getCoalescedEvents?.();
    if (samples?.length) return samples;
  } catch { /* The browser may expose the method without providing samples. */ }
  return [event];
}
