export const site = {
  name: 'Jorge Avilés',
  location: 'Boston',
  url: 'https://jorgeaviles.net',
  email: 'jorge@jorgeaviles.net',
  description:
    'Business analysis, data engineering, applied research, and application development. Connecting complex information with practical decisions and useful systems.',
  headline: 'Building data platforms, AI systems and analytical applications.',
  github: 'https://github.com/jorgeaviles',
  linkedin: 'https://www.linkedin.com/in/jraviles/',
  profileSource:
    'https://github.com/jorgeaviles/jorgeaviles/blob/main/README.md',
} as const;

export const navigation = [
  { label: 'Work', href: '/#projects' },
  { label: 'Lab', href: '/lab/' },
  { label: 'MCP', href: '/mcp/' },
  { label: 'About', href: '/about/' },
  { label: 'Connect', href: '/#contact' },
] as const;
