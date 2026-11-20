import { Check, ChevronDown } from 'lucide-react';
import { Select } from 'radix-ui';
import { useId } from 'react';
import type { Ref } from 'react';
import styles from './SelectField.module.css';

type Props = Readonly<{
  label: string;
  value: string;
  options: readonly { id: string; label: string }[];
  onValueChange: (value: string) => void;
  onOpenChange?: (open: boolean) => void;
  placeholder?: string;
  disabled?: boolean;
  triggerRef?: Ref<HTMLButtonElement>;
}>;

export function SelectField({
  label,
  value,
  options,
  onValueChange,
  onOpenChange,
  placeholder,
  disabled = false,
  triggerRef,
}: Props) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <Select.Root
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        onOpenChange={onOpenChange}
      >
        <Select.Trigger
          ref={triggerRef}
          id={id}
          className={styles.trigger}
          data-slot="select-trigger"
        >
          <span className={styles.value} data-slot="select-value">
            <Select.Value placeholder={placeholder} />
          </span>
          <Select.Icon asChild>
            <ChevronDown className={styles.chevron} aria-hidden="true" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            position="popper"
            align="start"
            sideOffset={5}
            collisionPadding={10}
            className={styles.content}
            data-slot="select-content"
            aria-label={label}
          >
            <Select.Viewport className={styles.viewport}>
              {options.map((option) => (
                <Select.Item
                  key={option.id}
                  value={option.id}
                  className={styles.option}
                >
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator asChild>
                    <Check className={styles.check} aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
