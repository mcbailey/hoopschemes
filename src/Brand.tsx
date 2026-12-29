import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";

export function TopBar() {
  // Players and parents opening a team link only need the playbook.
  const { pathname } = useLocation();
  const viewing = pathname === "/playbook";
  return (
    <header className="topbar">
      <Link to="/" className="wordmark" aria-label="HoopSchemes home">
        <img src="/icon.svg" alt="" width={34} height={34} />
        <span>Hoop<b>Schemes</b></span>
      </Link>
      {viewing ? null : (
        <nav className="topnav" aria-label="Main">
          <Link to="/" aria-current={pathname === "/" || pathname === "/book" ? "page" : undefined}>My plays</Link>
          <NavLink to="/library">Library</NavLink>
        </nav>
      )}
    </header>
  );
}

/** Public on purpose: where coaches send feedback. */
const FEEDBACK = `mailto:hoopschemessupport@gmail.com?subject=${encodeURIComponent("HoopSchemes feedback")}`;

export function Footer() {
  return (
    <footer className="footer">
      <p>Use position numbers, not kids' names. Anyone with a playbook's link can view it.</p>
      <p className="footer-links"><a href={FEEDBACK}>Send feedback</a><Link to="/privacy">Privacy</Link></p>
    </footer>
  );
}

/** Original artwork: a city playground at dusk, with a play chalked on the blacktop. */
export function Hero({ children, note }: { children: ReactNode; note?: ReactNode }) {
  const net = [0, 1, 2, 3, 4, 5];
  return (
    <section className="hero">
      <svg className="hero-art" viewBox="0 0 1200 520" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
        <defs>
          <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#24122b" />
            <stop offset="0.42" stopColor="#8a2c35" />
            <stop offset="0.72" stopColor="#ee6f22" />
            <stop offset="0.86" stopColor="#ffb648" />
          </linearGradient>
        </defs>
        <rect width="1200" height="520" fill="url(#dusk)" />
        <circle cx="820" cy="330" r="92" fill="#ffd98a" />
        <path fill="#3d1a26" d="M0 330h70v-60h60v40h50v-95h74v60h46v-28h64v75h60v-110h20v-26h14v26h32v96h66v-50h70v66h58v-34h66v52h62v-88h58v70h54v-30h70v62h66v-46h70v240H0z" />
        <path fill="#1b1210" d="M0 412h1200v108H0z" />
        <g stroke="#1b1210" strokeWidth="3" opacity="0.55">
          {Array.from({ length: 41 }, (_, i) => <path key={i} d={`M${i * 30} 350L${i * 30 + 62} 412M${i * 30 + 62} 350L${i * 30} 412`} />)}
          <path d="M0 350H1200" strokeWidth="6" />
        </g>
        <g fill="none" stroke="#f7ead2" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity="0.75">
          <path d="M560 488q30-26 60-4t60-6 60-4C758 488 776 471 800 464" />
          <path d="M782.3 457L800 464L788.9 479.4" />
          <path d="M520 474l26 26M546 474l-26 26" />
          <circle cx="840" cy="462" r="15" />
        </g>
        <g fill="#120b0a">
          <path d="M1092 128h18v368h-18z" />
        </g>
        <g transform="translate(0 36)">
        <path fill="#120b0a" d="M1010 112h90v12h-90zM1010 160l90 66v18l-90-66zM850 62h166v124H850z" />
        <path d="M858 70h150v108H858z" fill="none" stroke="#f7ead2" strokeWidth="4" />
        <path d="M908 120h50v42h-50z" fill="none" stroke="#f7ead2" strokeWidth="4" />
        <g fill="none" stroke="#f7ead2" strokeWidth="3">
          {net.map((i) => <path key={i} d={`M${898 + i * 14} 188L${909 + i * 9.600} 250`} />)}
          <path d="M901 206H965M905 226H961" />
        </g>
        <path d="M892 186h82" stroke="#ff5a1f" strokeWidth="9" strokeLinecap="round" />
        </g>
      </svg>
      <div className="hero-copy">
        <h1>Every dream<br />needs a scheme.</h1>
        <p>Draw plays in seconds. Send your team one link.</p>
        <div className="pl-row">{children}</div>
        {note ? <p className="hero-note">{note}</p> : null}
      </div>
    </section>
  );
}
