import styles from "./explore.module.css";

// Adapted from the handoff's film-club-poster.html at its original 610 × 800 proportions.
const strip = "M399 650 C262 657 214 578 99 600 C4 619 66 694 183 658 C270 640 247 544 160 524 C96 508 59 540 -38 482";
const glint = "M0 -100Q7 -7 90 0Q7 7 0 100Q-7 7-90 0Q-7 -7 0 -100Z";

export function Poster({ color }: { color: boolean }) {
  return <figure className={styles.art}>
    <div className={styles.poster} data-color={color} role="img"
      aria-label="Film Club movie night poster with a film reel. Screening 07, Friday at 7 PM.">
      <svg viewBox="0 0 610 800" fill="none" aria-hidden="true">
        <path d="M38 89H572 M38 714H572" stroke="currentColor" strokeWidth="4" />
        <g fill="currentColor">
          <path transform="translate(491 198) scale(.66)" d={glint} />
          <path transform="translate(552 145) scale(.27)" d={glint} />
          <path transform="translate(96 424) scale(.34)" d={glint} />
          <path transform="translate(157 470) scale(.17)" d={glint} />
        </g>
        <path d={strip} stroke="currentColor" strokeWidth="55" />
        <path d={strip} stroke="var(--cut)" strokeWidth="42" strokeDasharray="9 11" />
        <path d={strip} stroke="currentColor" strokeWidth="27" />
        <g transform="translate(38 59) scale(.935)">
          <circle cx="397" cy="491" r="179" fill="currentColor" />
          <circle cx="397" cy="491" r="167" stroke="var(--cut)" strokeWidth="3" />
          <g fill="var(--cut)">
            {[9, 81, 153, 225, 297].map(angle =>
              <circle key={angle} cx="397" cy="382" r="40" transform={`rotate(${angle} 397 491)`} />)}
            <circle cx="397" cy="491" r="22" />
          </g>
          <circle cx="397" cy="491" r="39" stroke="var(--cut)" strokeWidth="4" />
        </g>
      </svg>
      <div className={styles.upper}><b>Film Club</b><span>Screening 07</span></div>
      <div className={styles.type}>Movie<br />Night</div>
      <div className={styles.lower}><b>Friday</b><span>7 PM</span></div>
    </div>
    <figcaption>Film club · Example poster</figcaption>
  </figure>;
}

export function Thread() {
  return <svg className={styles.thread} viewBox="0 0 384 100" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
    <path d="M2 67C60 12 133 11 156 55C174 94 68 88 73 37C78 -7 159 6 155 49C151 88 56 69 64 39C74 0 140 39 151 71C161 99 83 77 90 31C95 -2 139 3 169 37C206 78 159 91 125 69C89 46 118 5 149 41C176 71 166 95 211 92C260 88 297 51 376 58" />
    <circle cx="377" cy="58" r="3.5" fill="currentColor" />
  </svg>;
}
