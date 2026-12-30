/** Original drawing of fields seen from above, free of any satellite image licence. */
const fields = [
  { points: "0,0 210,0 262,196 0,236", fill: "#2f5a33", rows: "crop" },
  { points: "222,0 520,0 548,150 274,192", fill: "#8f6a4b", rows: "furrow" },
  { points: "532,0 838,0 822,212 560,150", fill: "#3b6a37", rows: "tree" },
  { points: "850,0 1130,0 1172,232 834,214", fill: "#a07a57", rows: "furrow" },
  { points: "1142,0 1440,0 1440,262 1184,234", fill: "#2a5130", rows: "tree" },
  { points: "0,248 264,208 318,436 0,482", fill: "#7c5b40", rows: "tree" },
  { points: "276,204 548,162 586,392 330,434", fill: "#3f7a3b", rows: "crop" },
  { points: "560,162 822,224 806,452 598,392", fill: "#a9835e", rows: "furrow" },
  { points: "834,226 1172,244 1204,470 818,454", fill: "#2f6335", rows: "crop" },
  { points: "1184,246 1440,274 1440,510 1216,472", fill: "#8a6647", rows: "furrow" },
  { points: "0,494 320,448 372,690 0,742", fill: "#356b38", rows: "crop" },
  { points: "332,446 588,404 640,664 384,690", fill: "#93704f", rows: "furrow" },
  { points: "600,404 806,464 792,694 652,664", fill: "#2c5631", rows: "tree" },
  { points: "818,466 1204,482 1236,722 804,696", fill: "#7f5f43", rows: "tree" },
  { points: "1216,484 1440,522 1440,760 1248,722", fill: "#3c7239", rows: "crop" },
  { points: "0,754 374,702 402,900 0,900", fill: "#9a7552", rows: "furrow" },
  { points: "386,702 640,676 676,900 414,900", fill: "#2b5530", rows: "tree" },
  { points: "652,676 792,706 804,708 1010,722 1022,900 688,900", fill: "#3d7439", rows: "crop" },
  { points: "1022,722 1236,734 1440,772 1440,900 1034,900", fill: "#8d694a", rows: "furrow" },
];

export function FieldsBackdrop({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <pattern
          id="rows-crop"
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(76)"
        >
          <path d="M0 2H9" stroke="#0f1712" strokeOpacity="0.16" strokeWidth="2" />
        </pattern>
        <pattern
          id="rows-furrow"
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-11)"
        >
          <path d="M0 4H14" stroke="#4a3322" strokeOpacity="0.28" strokeWidth="2" />
        </pattern>
        <pattern
          id="rows-tree"
          width="24"
          height="24"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-9)"
        >
          <circle cx="13.5" cy="13.5" r="6" fill="#0f1712" fillOpacity="0.35" />
          <circle cx="11.5" cy="11.5" r="5.5" fill="#1f4427" />
        </pattern>
      </defs>
      <rect width="1440" height="900" fill="#c09b76" />
      {fields.map(({ points, fill, rows }) => (
        <g key={points} strokeWidth="3" strokeLinejoin="round">
          <polygon points={points} fill={fill} stroke="#1d3a23" />
          <polygon points={points} fill={`url(#rows-${rows})`} />
        </g>
      ))}
    </svg>
  );
}
