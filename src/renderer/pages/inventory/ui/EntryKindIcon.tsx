import type { EntryKind } from '../../../../contracts/catalogue';

const artwork: Record<EntryKind, string> = {
  skill: 'M5 2.75h6l3 3V14H5z M10.5 2.75V6H14 M7.5 9h4 M7.5 11.25h3',
  mcp: 'M6 2.75v4 M10 2.75v4 M4 6.75h8v2.25a4 4 0 0 1-4 4V15.25 M4 9V6.75',
  agent:
    'M8 2.5a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2Z M3.75 13.5a4.25 4.25 0 0 1 8.5 0',
};

export function EntryKindIcon({ kind }: Readonly<{ kind: EntryKind | null }>) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind ? (
        <path d={artwork[kind]} />
      ) : (
        <>
          <circle cx="7" cy="7" r="3.9" />
          <path d="m10 10 3.5 3.5" />
        </>
      )}
    </svg>
  );
}
