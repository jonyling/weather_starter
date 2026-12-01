import { defineConfig } from 'astro/config';
import mermaid from 'astro-mermaid';
import starlight from '@astrojs/starlight';

export default defineConfig({
  integrations: [
    mermaid(), // Must run before Starlight processes Markdown.
    starlight({
      title: 'Weather Starter',
      sidebar: [
        { label: 'Overview', slug: '' },
        { label: 'Getting started', slug: 'getting-started' },
        {
          label: 'Codebase',
          items: [
            { label: 'Architecture', slug: 'architecture' },
            { label: 'Backend', slug: 'backend' },
            { label: 'Frontend', slug: 'frontend' },
            { label: 'Weather data', slug: 'weather-data' },
            { label: 'Themes', slug: 'themes' },
          ],
        },
        { label: 'API reference', slug: 'api' },
        { label: 'Testing', slug: 'testing' },
      ],
    }),
  ],
});
