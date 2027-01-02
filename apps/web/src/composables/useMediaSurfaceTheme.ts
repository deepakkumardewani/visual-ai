import { watchEffect } from 'vue';
import { useRoute } from 'vue-router';

const MEDIA_SURFACE_ATTRIBUTE = 'data-media-surface';

/** Marks <html> while a redesigned media screen is open so its theme tokens apply. */
export function useMediaSurfaceTheme(): void {
  const route = useRoute();
  watchEffect(() => {
    document.documentElement.toggleAttribute(
      MEDIA_SURFACE_ATTRIBUTE,
      route.meta.mediaSurface === true,
    );
  });
}
