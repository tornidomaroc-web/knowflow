'use client';

import { useState } from 'react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui';
import { cn } from '@/lib/utils';
import { ClayQuiz } from '@/components/clay/ClayIcons';

/**
 * The card on the subject page that opens the practice test. The page shows it
 * only when a file can give questions (offersPractice, src/lib/practice/plan.ts).
 * The press shows at once: the screen behind it is read on the server first.
 */
export function PracticeEntry({ href, labels }: { href: string; labels: { name: string; entry: string; start: string } }) {
  const [opening, setOpening] = useState(false);
  return (
    <section data-kf-practice-entry="" className="kf-card rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <ClayQuiz width={40} height={40} className="shrink-0" />
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-foreground">{labels.name}</h2>
          <p className="text-sm text-muted-foreground">{labels.entry}</p>
        </div>
      </div>
      <Link
        href={href}
        prefetch={false}
        onNavigate={() => setOpening(true)}
        aria-busy={opening || undefined}
        className={cn(buttonVariants({ variant: 'primary' }), 'mt-3 w-full', opening && 'opacity-50')}
      >
        {labels.start}
      </Link>
    </section>
  );
}
