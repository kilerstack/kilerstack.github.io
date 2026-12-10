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
      { text: 'How-to', link: '/how-to/', activeMatch: '/how-to/' },
      { text: 'Clients', link: '/clients/', activeMatch: '/clients/' },
      { text: 'Compatibility', link: '/guide/compatibility' },
      { text: 'Contribute', link: '/contributing' },
    ],
    sidebar: {
      '/clients/': [
        {
          text: 'Client libraries',
          items: [
            { text: 'Overview', link: '/clients/' },
            { text: 'TypeScript', link: '/clients/typescript' },
            { text: 'Python', link: '/clients/python' },
            { text: 'Go', link: '/clients/go' },
            { text: 'Dart and Flutter', link: '/clients/dart' },
            { text: 'Swift', link: '/clients/swift' },
            { text: 'Kotlin', link: '/clients/kotlin' },
          ],
        },
      ],
      '/how-to/': [
        {
          text: 'How-to',
          items: [
            { text: 'Overview', link: '/how-to/' },
          ],
        },
        {
          text: 'Projects and access',
          items: [
            { text: 'Create a project', link: '/how-to/create-project' },
            { text: 'Keys and URLs', link: '/how-to/keys-and-urls' },
            { text: 'Start, stop, delete', link: '/how-to/start-stop-delete-project' },
            { text: 'Admin tokens', link: '/how-to/admin-tokens' },
            { text: 'Admin API', link: '/how-to/admin-api' },
            { text: 'Connect client libraries', link: '/how-to/connect-clients' },
            { text: 'MCP server for AI agents', link: '/how-to/mcp' },
          ],
        },
        {
          text: 'Database',
          items: [
            { text: 'Run SQL', link: '/how-to/run-sql' },
            { text: 'Push migrations', link: '/how-to/push-migrations' },
            { text: 'Import from Supabase', link: '/how-to/import-from-supabase' },
            { text: 'Tables, RLS, policies', link: '/how-to/tables-and-rls' },
            { text: 'Database objects', link: '/how-to/database-objects' },
            { text: 'Cron jobs', link: '/how-to/cron-jobs' },
            { text: 'Realtime', link: '/how-to/realtime' },
          ],
        },
        {
          text: 'Authentication',
          items: [
            { text: 'Providers', link: '/how-to/configure-providers' },
            { text: 'SMTP and emails', link: '/how-to/smtp-and-emails' },
            { text: 'Manage users', link: '/how-to/manage-users' },
            { text: 'Redirect URLs', link: '/how-to/redirect-urls' },
            { text: 'Security settings', link: '/how-to/security-settings' },
          ],
        },
        {
          text: 'Storage',
          items: [
            { text: 'Buckets and files', link: '/how-to/buckets-and-files' },
            { text: 'Image transforms', link: '/how-to/image-transforms' },
            { text: 'Resumable uploads', link: '/how-to/resumable-uploads' },
          ],
        },
        {
          text: 'Edge Functions',
          items: [
            { text: 'Deploy a function', link: '/how-to/deploy-functions' },
            { text: 'Function secrets', link: '/how-to/function-secrets' },
          ],
        },
        {
          text: 'Run the server',
          items: [
            { text: 'Docker Compose', link: '/how-to/docker-compose' },
            { text: 'Backups', link: '/how-to/backups' },
            { text: 'Off-site backups', link: '/how-to/offsite-backups' },
            { text: 'Logs and advisors', link: '/how-to/logs-and-advisors' },
            { text: 'Switch components', link: '/how-to/switch-components' },
            { text: 'Update and roll back', link: '/how-to/update-and-rollback' },
            { text: 'Troubleshooting', link: '/how-to/troubleshooting' },
          ],
        },
      ],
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
