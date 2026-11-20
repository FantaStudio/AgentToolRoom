import type { ComponentProps } from 'react';
import { Popover as Primitive } from 'radix-ui';
import { cn } from './classNames';

const Popover = Primitive.Root;
const PopoverTrigger = Primitive.Trigger;
const PopoverClose = Primitive.Close;
const PopoverArrow = Primitive.Arrow;

function PopoverContent({
  className,
  sideOffset = 7,
  collisionPadding = 10,
  ...props
}: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        data-slot="popover-content"
        className={cn(
          'z-70 rounded-lg border bg-popover text-popover-foreground shadow-md',
          className,
        )}
        {...props}
      />
    </Primitive.Portal>
  );
}

export { Popover, PopoverArrow, PopoverClose, PopoverContent, PopoverTrigger };
