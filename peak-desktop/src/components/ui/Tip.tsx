import * as Tooltip from '@radix-ui/react-tooltip';
import type { ReactNode } from 'react';

export function Tip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="bottom"
          sideOffset={6}
          collisionPadding={8}
          className="z-50 max-w-[240px] origin-(--radix-tooltip-content-transform-origin) rounded-md border border-hair bg-[#101218]/95 px-2.5 py-1.5 text-[12px] text-ink shadow-[0_8px_24px_-6px_rgb(0_0_0/0.6)] backdrop-blur-md data-[side=top]:[--tip-dy:3px] data-[state=closed]:animate-tip-out data-[state=delayed-open]:animate-tip-in data-[state=instant-open]:animate-tip-in"
        >
          {content}
          <Tooltip.Arrow className="fill-[#101218]" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
