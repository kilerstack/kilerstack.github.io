import { defineConfig } from 'vitepress'

const repo = 'https://github.com/kilerstack/kilerstack'

export default defineConfig({
  title: 'kilerstack',
  description: 'Self-host many Supabase-compatible projects on one small server. Keep your supabase-js code.',
  lang: 'en-US',
  cleanUrls: true,
  lastUpdated: true,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' }],
    ['meta', { name: 'theme-color', content: '#6d5dfc' }],
    ['meta', { property: 'og:title', content: 'kilerstack' }],
    ['meta', { property: 'og:description', content: 'Self-host many Supabase-compatible projects on one small server.' }],
  ],
  themeConfig: {
    logo: '/logo.svg',
    nav: [
      { text: 'Guide', link: '/guide/introduction', activeMatch: '/guide/' },
      { text: 'Compatibility', link: '/guide/compatibility' },
      { text: 'Contribute', link: '/contributing' },
    ],
    sidebar: {
      '/guide/': [
        {
          text: 'Start',
          items: [
            { text: 'Introduction', link: '/guide/introduction' },
            { text: 'Getting started', link: '/guide/getting-started' },
            { text: 'Connect your app', link: '/guide/connect' },
          ],
        },
        {
          text: 'Use',
          items: [
            { text: 'Web panel', link: '/guide/panel' },
            { text: 'CLI and operations', link: '/guide/operations' },
            { text: 'Move from Supabase cloud', link: '/guide/migrate' },
          ],
        },
        {
          text: 'Run',
          items: [
            { text: 'Deploy to a server', link: '/guide/deploy' },
            { text: 'Components and switches', link: '/guide/components' },
            { text: 'Compatibility and limits', link: '/guide/compatibility' },
          ],
        },
      ],
    },
    socialLinks: [{ icon: 'github', link: repo }],
    editLink: {
      pattern: 'https://github.com/kilerstack/kilerstack.github.io/edit/main/docs/:path',
      text: 'Edit this page on GitHub',
    },
    search: { provider: 'local' },
    footer: {
      message:
        'Apache 2.0. kilerstack is an independent project, not affiliated with or endorsed by Supabase, Inc. "Supabase" is a trademark of Supabase, Inc.',
      copyright: 'kiler (say KEE-ler) is Turkish for "pantry".',
    },
  },
})
