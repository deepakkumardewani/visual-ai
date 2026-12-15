import { onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue';
import { cachedPeaks, loadPeaks, placeholderPeaks } from '../utils/peaks';

/**
 * Peaks for one row. Starts with cached real peaks or the seeded placeholder (so first paint is
 * never blocked) and only decodes once the row's element is in view.
 */
export function usePeaks(
  url: MaybeRefOrGetter<string | null | undefined>,
  seed: MaybeRefOrGetter<string>,
  target: Ref<HTMLElement | null>,
) {
  const peaks = ref<number[]>(initialPeaks());
  const isPlaceholder = ref(!cachedPeaks(toValue(url) ?? ''));
  const inView = ref(false);
  let observer: IntersectionObserver | null = null;

  function initialPeaks(): number[] {
    const source = toValue(url);
    return (source ? cachedPeaks(source) : null) ?? placeholderPeaks(toValue(seed));
  }

  async function load() {
    const source = toValue(url);
    if (!source || !inView.value) return;
    const seedValue = toValue(seed);
    const result = await loadPeaks(source, seedValue);
    if (source !== toValue(url)) return;
    peaks.value = result;
    isPlaceholder.value = cachedPeaks(source) === null;
  }

  watch(
    target,
    (element) => {
      observer?.disconnect();
      observer = null;
      if (!element || typeof IntersectionObserver === 'undefined') return;
      observer = new IntersectionObserver((entries) => {
        inView.value = entries.some((entry) => entry.isIntersecting);
      });
      observer.observe(element);
    },
    { immediate: true, flush: 'post' },
  );

  watch(
    () => [toValue(url), toValue(seed), inView.value] as const,
    () => {
      if (!inView.value) {
        peaks.value = initialPeaks();
        isPlaceholder.value = !cachedPeaks(toValue(url) ?? '');
      }
      void load();
    },
    { immediate: true },
  );

  onScopeDispose(() => observer?.disconnect());

  return { peaks, isPlaceholder };
}
