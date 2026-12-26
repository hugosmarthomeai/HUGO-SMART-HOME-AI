interface Props {
  name: string;
  className?: string;
}

export function HugoIcon({ name, className = '' }: Props) {
  return (
    <svg className={`icon ${className}`.trim()} aria-hidden="true">
      <use href={`/ui/icons.svg#${name}`} />
    </svg>
  );
}
