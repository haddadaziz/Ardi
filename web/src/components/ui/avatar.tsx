type AvatarProps = {
  /** A full name, or an e-mail while the person has no account in the team. */
  name: string;
  isPending?: boolean;
  className?: string;
};

export function Avatar({ name, isPending, className = "" }: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full text-sm font-bold ${isPending ? "border-2 border-dashed border-lime/60 text-lime" : "bg-lime text-ground"} ${className}`}
    >
      {initials(name)}
    </span>
  );
}

export function initials(name: string): string {
  const words = name.split("@")[0].split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return letters
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase();
}
