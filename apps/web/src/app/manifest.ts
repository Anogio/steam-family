import type { MetadataRoute } from 'next';
import icon192 from './app-icons/icon-192.png';
import icon512 from './app-icons/icon-512.png';
import maskable512 from './app-icons/maskable-512.png';

/** Lets phones and computers install the site as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Steam Family Library',
    short_name: 'Steam Family',
    description: 'See every Steam game your family owns, and who plays what.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#14201f',
    theme_color: '#14201f',
    icons: [
      { src: icon192.src, sizes: '192x192', type: 'image/png' },
      { src: icon512.src, sizes: '512x512', type: 'image/png' },
      { src: maskable512.src, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    // The home page opens the user's family, which is not known here.
    shortcuts: [
      { name: 'Games', url: '/', icons: [{ src: icon192.src, sizes: '192x192' }] },
      { name: 'New', url: '/?view=new', icons: [{ src: icon192.src, sizes: '192x192' }] },
    ],
  };
}
