import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return { name: 'Andaaz Se', short_name: 'Andaaz Se', start_url: '/', display: 'standalone', background_color: '#0a0a0a', theme_color: '#0a0a0a', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] };
}
