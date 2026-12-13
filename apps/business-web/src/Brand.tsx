import { markPath } from "../../../packages/brand/mark";

export function Brand() {
  return <span className="brand">
    <svg className="brand-symbol" width="28" height="28" viewBox="0 0 40 40" fill="currentColor" aria-hidden="true" focusable="false"><path d={markPath}/><rect x="28" y="28" width="8" height="8" fill="var(--coral)"/></svg>
    <span className="brand-name">Sign Korean</span>
  </span>;
}
