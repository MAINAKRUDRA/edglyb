import { examples } from '@/lib/examples';
import { highlight } from '@/lib/highlight';

/** The docs' front page opens with something to run: the command-line example that tests/samples.mjs has passed. */
export async function DocsStart() {
  const first = examples().find((e) => e.id === 'cli');
  if (!first) return null;
  return (
    <div className="docs-start not-prose">
      <figure className="shiki"><div dangerouslySetInnerHTML={{ __html: await highlight(first.code, first.lang, 'window') }} /></figure>
      <div className="drop" aria-hidden="true"><img src="/brand/edglyb-icon.png" alt="" width={160} height={160} /></div>
    </div>
  );
}
