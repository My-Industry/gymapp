// Loading animation: a toy-brick figure fighting through a biceps curl. Pure SVG + CSS (see "Lift loader"
// in styles.css), so there is nothing to download. All the moving parts share one 2.8s cycle.
export default function LiftLoader({ label }) {
  return (
    <div className="lift-loader" role="status">
      <svg viewBox="0 0 200 200" width="180" height="180" aria-hidden="true">
        <ellipse className="lift-shadow" cx="100" cy="188" rx="58" ry="6" />

        <g className="lift-body">
          {/* legs and hips */}
          <rect className="lift-legs" x="63" y="142" width="36" height="42" rx="3" />
          <rect className="lift-legs" x="101" y="142" width="36" height="42" rx="3" />
          <rect className="lift-hips" x="62" y="130" width="76" height="14" rx="3" />

          {/* torso */}
          <path className="lift-torso" d="M72 74h56l10 57H62z" />

          {/* head: a red flush and a squeezed face fade in while straining */}
          <rect className="lift-skin" x="89" y="22" width="22" height="10" rx="3" />
          <rect className="lift-skin" x="87" y="68" width="26" height="8" />
          <rect className="lift-skin" x="76" y="30" width="48" height="40" rx="13" />
          <rect className="lift-flush" x="76" y="30" width="48" height="40" rx="13" />
          <g className="lift-calm">
            <circle cx="90" cy="47" r="3" />
            <circle cx="110" cy="47" r="3" />
            <path className="lift-line" d="M91 58q9 6 18 0" />
          </g>
          <g className="lift-strain">
            <path className="lift-line" d="M85 43l9 4-9 4M115 43l-9 4 9 4" />
            <rect className="lift-teeth" x="89" y="56" width="22" height="8" rx="3" />
            <path className="lift-line thin" d="M89 60h22M96 56v8M104 56v8" />
          </g>

          {/* upper arms stay put; forearms swing up from the elbows */}
          <path className="lift-arm" d="M72 83L52 114M128 83l20 31" />
          <path className="lift-arm lift-forearm" d="M52 116v32M148 116v32" />
          <circle className="lift-elbow" cx="52" cy="116" r="8" />
          <circle className="lift-elbow" cx="148" cy="116" r="8" />

          {/* barbell and hands */}
          <g className="lift-bar">
            <rect className="lift-rod" x="14" y="145" width="172" height="6" rx="3" />
            <rect className="lift-plate" x="20" y="129" width="11" height="38" rx="3" />
            <rect className="lift-plate" x="33" y="135" width="7" height="26" rx="2" />
            <rect className="lift-plate" x="169" y="129" width="11" height="38" rx="3" />
            <rect className="lift-plate" x="160" y="135" width="7" height="26" rx="2" />
            <circle className="lift-skin" cx="52" cy="148" r="8" />
            <circle className="lift-skin" cx="148" cy="148" r="8" />
          </g>
        </g>

        <path className="lift-sweat" d="M68 34q-7 9 0 12q7-3 0-12z" />
        <path className="lift-sweat late" d="M133 40q-7 9 0 12q7-3 0-12z" />
      </svg>
      <p className="muted">{label}</p>
    </div>
  );
}
