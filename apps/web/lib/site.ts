export const site = {
  name: 'Edglyb',
  title: 'Edglyb — Edge AI Lab',
  description: 'Edglyb business browsing workspace and automation engine documentation. Desktop preview, local AI and research tools.',
  repo: 'https://github.com/MAINAKRUDRA/edglyb',
  /** Where the site will live, for canonical and social addresses. */
  url: process.env.NEXT_PUBLIC_SITE_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000',
  /** Every link to Context.dev: a short link that counts visits from this site. Keep rel="noopener" without noreferrer. */
  context: 'https://link.context.dev/blood',
  clone: 'https://github.com/MAINAKRUDRA/edglyb.git',
  branch: process.env.RENDER_GIT_BRANCH || 'feat/edglyb-desktop',
};

/** Runs before the first paint, so neither theme flashes. next-themes in the docs uses the same key. */
export const themeScript = `(function(d){d.classList.add('js');var t;try{t=localStorage.getItem('theme')}catch(e){}if(t==='dark'||((!t||t==='system')&&matchMedia('(prefers-color-scheme:dark)').matches))d.classList.add('dark')})(document.documentElement)`;
