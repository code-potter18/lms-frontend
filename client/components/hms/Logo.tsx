import { ReactElement } from "react";

type LogoProps = {
  className?: string;
  width?: number | string;
  height?: number | string;
  /**
   * Position of the N-monogram diagnostic emblem relative to the NexaLab wordmark:
   * - "right": NexaLab wordmark on left, emblem on right (as in login page)
   * - "left": Emblem on left, NexaLab wordmark on right
   * - "none": Wordmark only (default when iconPosition is not specified)
   */
  iconPosition?: "left" | "right" | "none";
};

export const MolecularEmblemPaths = () => (
  <>
    {/* Subtle Diagnostic Orbital Arcs */}
    <path
      d="M124 440 A158 158 0 0 1 282 282"
      fill="none"
      stroke="#00baa3"
      strokeWidth="10"
      strokeLinecap="round"
      strokeDasharray="18 14"
      strokeOpacity="0.5"
    />
    <path
      d="M440 436 A158 158 0 0 1 282 594"
      fill="none"
      stroke="#082347"
      strokeWidth="10"
      strokeLinecap="round"
      strokeDasharray="18 14"
      strokeOpacity="0.22"
    />

    {/* N-Monogram Vertical Pillars (Navy) */}
    <line
      x1="168"
      y1="552"
      x2="168"
      y2="324"
      stroke="#082347"
      strokeWidth="34"
      strokeLinecap="round"
    />
    <line
      x1="396"
      y1="552"
      x2="396"
      y2="324"
      stroke="#082347"
      strokeWidth="34"
      strokeLinecap="round"
    />

    {/* Diagnostic Diagonal Bridge (Teal) */}
    <line
      x1="168"
      y1="324"
      x2="396"
      y2="552"
      stroke="#00baa3"
      strokeWidth="32"
      strokeLinecap="round"
    />

    {/* Connected Molecular / Diagnostic Nodes */}
    <circle cx="168" cy="324" r="22" fill="#082347" />
    <circle cx="168" cy="324" r="10" fill="#00baa3" />

    <circle cx="282" cy="438" r="24" fill="#00baa3" />
    <circle cx="282" cy="438" r="10" fill="#ffffff" />

    <circle cx="396" cy="552" r="22" fill="#082347" />
    <circle cx="396" cy="552" r="10" fill="#00baa3" />

    <circle cx="396" cy="324" r="10" fill="#00baa3" />
    <circle cx="168" cy="552" r="10" fill="#00baa3" />
  </>
);

/**
 * Standalone N-Monogram Molecular Diagnostic Emblem Icon component
 */
export const NexaLabEmblem: React.FC<{
  className?: string;
  size?: number | string;
}> = ({ className, size = 48 }): ReactElement => {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="35 258 494 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <MolecularEmblemPaths />
    </svg>
  );
};

/** Backward-compatible aliases */
export const NovaLabEmblem = NexaLabEmblem;
export const OncoNexaEmblem = NexaLabEmblem;

export const Logo: React.FC<LogoProps> = ({
  className,
  width,
  height,
  iconPosition = "none",
}: LogoProps): ReactElement => {
  const textStartX = iconPosition === "left" ? 250 : 35;
  const taglineStartX = iconPosition === "left" ? 255 : 40;
  const viewBoxWidth =
    iconPosition === "none" ? 800 : iconPosition === "left" ? 820 : 810;

  return (
    <svg
      className={className}
      width={width}
      height={height}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${viewBoxWidth} 220`}
    >
      <defs>
        <style>{`
          .wordmark {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            font-weight: 700;
            font-size: 108px;
          }
          .brand-navy {
            fill: #082347;
          }
          .brand-teal {
            fill: #00baa3;
          }
          .tagline {
            fill: #5b758a;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            font-weight: 700;
            font-size: 21.5px;
            letter-spacing: 0.25em;
          }
        `}</style>
      </defs>

      {/* Emblem on Left */}
      {iconPosition === "left" && (
        <g transform="translate(20, 35) scale(0.4167) translate(-35, -258)">
          <MolecularEmblemPaths />
        </g>
      )}

      {/* Main Wordmark: NexaLab */}
      <text x={textStartX} y="125" className="wordmark">
        <tspan className="brand-navy">Nexa</tspan>
        <tspan className="brand-teal">Lab</tspan>
      </text>

      {/* Subtitle Tagline: PRECISION IN EVERY RESULT. */}
      <text x={taglineStartX} y="174" className="tagline">
        PRECISION IN EVERY RESULT.
      </text>

      {/* Emblem on Right */}
      {iconPosition === "right" && (
        <g transform="translate(575, 35) scale(0.4167) translate(-35, -258)">
          <MolecularEmblemPaths />
        </g>
      )}
    </svg>
  );
};

export default Logo;