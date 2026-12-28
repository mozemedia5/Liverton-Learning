/**
 * Date Separator Component
 * Flat centered label between days in the chat (no card, no shadow).
 */

interface DateSeparatorProps {
  dateLabel: string;
}

export function DateSeparator({ dateLabel }: DateSeparatorProps) {
  return (
    <div className="flex justify-center my-3" role="separator">
      <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
        {dateLabel}
      </span>
    </div>
  );
}
